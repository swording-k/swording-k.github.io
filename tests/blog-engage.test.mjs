import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const blogEngage = require("../api/blog-engage.js");
const inscriptionApi = require("../api/inscription.js");
const visitApi = require("../api/visit.js");
const statusApi = require("../api/status.js");

const { CLAP_LUA, FINISH_LUA, COMMENT_LUA } = blogEngage._internal;

function createMockRes() {
    const headers = {};
    let statusCode = 200;
    let payload = undefined;
    let ended = false;
    return {
        headers,
        get statusCode() {
            return statusCode;
        },
        get payload() {
            return payload;
        },
        get ended() {
            return ended;
        },
        setHeader(k, v) {
            headers[k.toLowerCase()] = v;
        },
        status(code) {
            statusCode = code;
            return this;
        },
        json(obj) {
            payload = obj;
            ended = true;
            return this;
        },
        end() {
            ended = true;
            return this;
        },
    };
}

function createMockRedisFetch(initialNow = 1_700_000_000_000) {
    let nowMs = initialNow;
    const kv = new Map();
    const lists = new Map();
    const expires = new Map();
    const calls = [];
    let nextFault = null;

    function purgeExpired(key) {
        const exp = expires.get(key);
        if (exp !== undefined && nowMs >= exp) {
            kv.delete(key);
            lists.delete(key);
            expires.delete(key);
        }
    }

    function getTtl(key) {
        purgeExpired(key);
        const exp = expires.get(key);
        if (!kv.has(key) && !lists.has(key)) return -2;
        if (exp === undefined) return -1;
        return Math.max(0, Math.ceil((exp - nowMs) / 1000));
    }

    function execEval(script, keys, argv) {
        for (const k of keys) purgeExpired(k);

        if (script === CLAP_LUA) {
            assert.equal(keys.length, 2, "CLAP_LUA expects 2 keys");
            assert.equal(argv.length, 3, "CLAP_LUA expects 3 args");
            const [rlKey, clapsKey] = keys;
            const delta = Number(argv[0]);
            const limit = Number(argv[1]);
            const windowSec = Number(argv[2]);
            const used = Number(kv.get(rlKey) ?? "0");
            if (used + delta > limit) {
                return [0, Math.max(0, limit - used)];
            }
            kv.set(rlKey, String(used + delta));
            if (getTtl(rlKey) < 0) {
                expires.set(rlKey, nowMs + windowSec * 1000);
            }
            const nextClaps = Number(kv.get(clapsKey) ?? "0") + delta;
            kv.set(clapsKey, String(nextClaps));
            return [1, nextClaps];
        }

        if (script === FINISH_LUA) {
            assert.equal(keys.length, 2, "FINISH_LUA expects 2 keys");
            assert.equal(argv.length, 1, "FINISH_LUA expects 1 arg");
            const [dedupKey, readersKey] = keys;
            const dedupSec = Number(argv[0]);
            if (!kv.has(dedupKey)) {
                kv.set(dedupKey, "1");
                expires.set(dedupKey, nowMs + dedupSec * 1000);
                const nextReaders = Number(kv.get(readersKey) ?? "0") + 1;
                kv.set(readersKey, String(nextReaders));
                return [1, nextReaders];
            }
            const currentReaders = Number(kv.get(readersKey) ?? "0");
            return [0, currentReaders];
        }

        if (script === COMMENT_LUA) {
            assert.equal(keys.length, 2, "COMMENT_LUA expects 2 keys");
            assert.equal(argv.length, 3, "COMMENT_LUA expects 3 args");
            const [rlKey, listKey] = keys;
            const windowSec = Number(argv[0]);
            const serialized = String(argv[1]);
            const maxIndex = Number(argv[2]);
            if (kv.has(rlKey)) {
                let ttl = getTtl(rlKey);
                if (ttl < 1) ttl = windowSec;
                return [0, ttl];
            }
            kv.set(rlKey, "1");
            expires.set(rlKey, nowMs + windowSec * 1000);
            const list = lists.get(listKey) || [];
            list.unshift(serialized);
            lists.set(listKey, list.slice(0, maxIndex + 1));
            return [1, 0];
        }

        throw new Error(`Unsupported EVAL script in mock: ${script.slice(0, 40)}`);
    }

    const fetchMock = async (url, init) => {
        const args = JSON.parse(init.body);
        calls.push({
            url,
            method: init.method,
            headers: init.headers,
            args,
        });

        if (nextFault) {
            const fault = nextFault;
            nextFault = null;
            if (fault.type === "throw") {
                throw new Error(fault.message || "network_failure");
            }
            if (fault.type === "http") {
                return {
                    ok: false,
                    status: fault.status || 500,
                    async json() {
                        return { error: "internal_error" };
                    },
                };
            }
            if (fault.type === "kv_error") {
                return {
                    ok: true,
                    status: 200,
                    async json() {
                        return { error: fault.message || "ERR script execution failed" };
                    },
                };
            }
            if (fault.type === "malformed_eval") {
                return {
                    ok: true,
                    status: 200,
                    async json() {
                        return { result: "not-an-array" };
                    },
                };
            }
        }

        const cmd = String(args[0]).toUpperCase();
        let result = null;

        if (cmd === "EVAL") {
            const script = String(args[1]);
            const numKeys = Number(args[2]);
            assert.ok(Number.isInteger(numKeys) && numKeys >= 0, "EVAL numkeys must be a non-negative integer");
            const keys = args.slice(3, 3 + numKeys).map(String);
            const argv = args.slice(3 + numKeys).map(String);
            result = execEval(script, keys, argv);
        } else {
            const key = String(args[1] ?? "");
            purgeExpired(key);
            if (cmd === "GET") {
                result = kv.has(key) ? kv.get(key) : null;
            } else if (cmd === "LRANGE") {
                const list = lists.get(key) || [];
                const start = Number(args[2]);
                const stop = Number(args[3]);
                result = list.slice(start, stop + 1);
            } else {
                throw new Error(`Unexpected non-EVAL write command in mock: ${cmd}`);
            }
        }

        return {
            ok: true,
            status: 200,
            async json() {
                return { result };
            },
        };
    };

    return {
        fetch: fetchMock,
        advanceMs(delta) {
            nowMs += delta;
        },
        setNextFault(fault) {
            nextFault = fault;
        },
        now: () => nowMs,
        kv,
        lists,
        expires,
        calls,
    };
}

test("existing APIs allow killian.com.cn, www.killian.com.cn, and swording-k-github-io.vercel.app in CORS", async () => {
    const origins = [
        "https://killian.com.cn",
        "https://www.killian.com.cn",
        "https://swording-k-github-io.vercel.app",
        "https://baojian-personalweb.vercel.app",
        "https://swording-k.github.io",
    ];
    for (const api of [inscriptionApi, visitApi, statusApi]) {
        for (const origin of origins) {
            const res = createMockRes();
            await api({ method: "OPTIONS", headers: { origin } }, res);
            assert.equal(res.statusCode, 204);
            assert.equal(res.headers["access-control-allow-origin"], origin);
        }
        const blocked = createMockRes();
        await api({ method: "OPTIONS", headers: { origin: "https://evil.example" } }, blocked);
        assert.equal(blocked.headers["access-control-allow-origin"], undefined);
    }
});

test("blog-engage CORS whitelist covers production domains and localhost ports, rejecting untrusted origins", async () => {
    const handler = blogEngage._internal.createHandler({ env: {} });
    const allowed = [
        "https://killian.com.cn",
        "https://www.killian.com.cn",
        "https://swording-k.github.io",
        "https://swording-k-github-io.vercel.app",
        "https://baojian-personalweb.vercel.app",
        "http://127.0.0.1:4173",
        "http://localhost:3000",
    ];
    for (const origin of allowed) {
        const res = createMockRes();
        await handler({ method: "OPTIONS", headers: { origin } }, res);
        assert.equal(res.statusCode, 204);
        assert.equal(res.headers["access-control-allow-origin"], origin);
        assert.equal(res.headers["vary"], "Origin");
    }

    const rejected = [
        "https://evil.example",
        "http://localhost.evil.com:3000",
        "http://127.0.0.1:99999",
        "https://127.0.0.1:3000",
    ];
    for (const origin of rejected) {
        const res = createMockRes();
        await handler({ method: "OPTIONS", headers: { origin } }, res);
        assert.equal(res.headers["access-control-allow-origin"], undefined);
    }
});

test("blog-engage rejects invalid slugs on both GET and POST", async () => {
    const handler = blogEngage._internal.createHandler({ env: {} });
    const badSlugs = ["", "../etc", "BadSlug", "foo_bar", "foo:bar", "a".repeat(81)];
    for (const slug of badSlugs) {
        const getRes = createMockRes();
        await handler({ method: "GET", headers: {}, query: { slug } }, getRes);
        assert.equal(getRes.statusCode, 400);
        assert.equal(getRes.payload.error, "invalid_slug");

        const postRes = createMockRes();
        await handler({ method: "POST", headers: {}, body: { slug, action: "clap", delta: 1 } }, postRes);
        assert.equal(postRes.statusCode, 400);
        assert.equal(postRes.payload.error, "invalid_slug");
    }
});

test("blog-engage degrades gracefully when KV environment variables are not configured", async () => {
    const handler = blogEngage._internal.createHandler({ env: {} });

    const getRes = createMockRes();
    await handler({ method: "GET", headers: {}, url: "/api/blog-engage?slug=generalist-product-talk" }, getRes);
    assert.equal(getRes.statusCode, 200);
    assert.deepEqual(getRes.payload, {
        ok: true,
        slug: "generalist-product-talk",
        claps: 0,
        readers: 0,
        comments: [],
        persisted: false,
    });

    const postRes = createMockRes();
    await handler(
        { method: "POST", headers: {}, body: { slug: "generalist-product-talk", action: "clap", delta: 1 } },
        postRes
    );
    assert.equal(postRes.statusCode, 503);
    assert.deepEqual(postRes.payload, {
        ok: false,
        error: "storage_unavailable",
        persisted: false,
    });
});

test("blog-engage supports UPSTASH_REDIS_REST_* env vars and sends valid single Upstash REST EVAL request", async () => {
    const redis = createMockRedisFetch();
    const upstashHandler = blogEngage._internal.createHandler({
        env: {
            UPSTASH_REDIS_REST_URL: "https://mock.upstash.io/",
            UPSTASH_REDIS_REST_TOKEN: "secret-token",
        },
        fetch: redis.fetch,
        now: redis.now,
    });

    const res = createMockRes();
    await upstashHandler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "1.2.3.4" },
            body: { slug: "generalist-product-talk", action: "clap", delta: 3 },
        },
        res
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.payload, { ok: true, claps: 3, persisted: true });

    // Assert exact Upstash REST EVAL protocol format & single round-trip
    assert.equal(redis.calls.length, 1);
    const call = redis.calls[0];
    assert.equal(call.url, "https://mock.upstash.io");
    assert.equal(call.method, "POST");
    assert.equal(call.headers.Authorization, "Bearer secret-token");
    assert.equal(call.headers["Content-Type"], "application/json");
    assert.equal(call.args[0], "EVAL");
    assert.equal(call.args[1], CLAP_LUA);
    assert.equal(call.args[2], "2");
    assert.equal(call.args[4], "blog:claps:generalist-product-talk");
    assert.deepEqual(call.args.slice(5), ["3", "20", "3600"]);
});

test("blog-engage clap validates delta, uses single atomic EVAL, heals missing TTL, and enforces hourly rate limit under concurrency", async () => {
    const redis = createMockRedisFetch();
    const handler = blogEngage._internal.createHandler({
        env: { KV_REST_API_URL: "https://kv.mock", KV_REST_API_TOKEN: "tok" },
        fetch: redis.fetch,
        now: redis.now,
    });

    for (const badDelta of [0, -1, 11, 1.5, "2", null]) {
        const res = createMockRes();
        await handler(
            {
                method: "POST",
                headers: { "x-forwarded-for": "10.0.0.1" },
                body: { slug: "generalist-product-talk", action: "clap", delta: badDelta },
            },
            res
        );
        assert.equal(res.statusCode, 400);
        assert.equal(res.payload.error, "invalid_delta");
    }
    assert.equal(redis.calls.length, 0, "invalid delta must not hit KV");

    // Pre-seed a legacy no-TTL rate-limit key to verify Lua TTL < 0 self-healing
    const ipHash = blogEngage._internal.hashIp("10.0.0.9");
    const legacyKey = `blog:rl:clap:generalist-product-talk:${ipHash}`;
    redis.kv.set(legacyKey, "2");
    assert.equal(redis.expires.has(legacyKey), false);

    const healRes = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "10.0.0.9" },
            body: { slug: "generalist-product-talk", action: "clap", delta: 3 },
        },
        healRes
    );
    assert.equal(healRes.statusCode, 200);
    assert.equal(healRes.payload.claps, 3);
    assert.equal(redis.expires.has(legacyKey), true, "CLAP_LUA must repair missing TTL");

    // Concurrent burst: 3 parallel batches of 10 from the same IP; limit is 20/hr
    const callsBefore = redis.calls.length;
    const burst = await Promise.all(
        [0, 1, 2].map(async () => {
            const res = createMockRes();
            await handler(
                {
                    method: "POST",
                    headers: { "x-forwarded-for": "10.0.0.1" },
                    body: { slug: "generalist-product-talk", action: "clap", delta: 10 },
                },
                res
            );
            return res;
        })
    );
    assert.equal(redis.calls.length - callsBefore, 3, "each clap POST must issue exactly 1 atomic EVAL");
    const okCount = burst.filter((r) => r.statusCode === 200).length;
    const rlCount = burst.filter((r) => r.statusCode === 429).length;
    assert.equal(okCount, 2);
    assert.equal(rlCount, 1);
    assert.equal(redis.kv.get("blog:claps:generalist-product-talk"), "23");

    // Extra clap from rate-limited IP returns 429 without incrementing claps
    const rBlocked = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "10.0.0.1" },
            body: { slug: "generalist-product-talk", action: "clap", delta: 1 },
        },
        rBlocked
    );
    assert.equal(rBlocked.statusCode, 429);
    assert.equal(rBlocked.payload.error, "rate_limited");
    assert.equal(rBlocked.payload.remaining, 0);
    assert.equal(redis.kv.get("blog:claps:generalist-product-talk"), "23");

    // Different IP still succeeds
    const rOther = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "10.0.0.2" },
            body: { slug: "generalist-product-talk", action: "clap", delta: 2 },
        },
        rOther
    );
    assert.equal(rOther.statusCode, 200);
    assert.equal(rOther.payload.claps, 25);
});

test("blog-engage finish uses single atomic EVAL and deduplicates per IP per article for 24h", async () => {
    const redis = createMockRedisFetch();
    const handler = blogEngage._internal.createHandler({
        env: { KV_REST_API_URL: "https://kv.mock", KV_REST_API_TOKEN: "tok" },
        fetch: redis.fetch,
        now: redis.now,
    });

    const f1 = createMockRes();
    await handler(
        { method: "POST", headers: { "x-forwarded-for": "20.0.0.1" }, body: { slug: "workisland", action: "finish" } },
        f1
    );
    assert.equal(f1.statusCode, 200);
    assert.deepEqual(f1.payload, { ok: true, readers: 1, counted: true, persisted: true });
    assert.equal(redis.calls.length, 1);
    assert.equal(redis.calls[0].args[0], "EVAL");
    assert.equal(redis.calls[0].args[1], FINISH_LUA);

    // Same IP within 24h is deduplicated and does not increment
    const f2 = createMockRes();
    await handler(
        { method: "POST", headers: { "x-forwarded-for": "20.0.0.1" }, body: { slug: "workisland", action: "finish" } },
        f2
    );
    assert.equal(f2.statusCode, 200);
    assert.deepEqual(f2.payload, { ok: true, readers: 1, counted: false, persisted: true });
    assert.equal(redis.calls.length, 2);

    // Different IP increments
    const f3 = createMockRes();
    await handler(
        { method: "POST", headers: { "x-forwarded-for": "20.0.0.2" }, body: { slug: "workisland", action: "finish" } },
        f3
    );
    assert.equal(f3.statusCode, 200);
    assert.deepEqual(f3.payload, { ok: true, readers: 2, counted: true, persisted: true });

    // After 24h same IP counts again
    redis.advanceMs(86400 * 1000 + 1000);
    const f4 = createMockRes();
    await handler(
        { method: "POST", headers: { "x-forwarded-for": "20.0.0.1" }, body: { slug: "workisland", action: "finish" } },
        f4
    );
    assert.equal(f4.statusCode, 200);
    assert.deepEqual(f4.payload, { ok: true, readers: 3, counted: true, persisted: true });
});

test("blog-engage comment uses single atomic EVAL, enforces rate limit with remaining wait, and trims stored list to 100", async () => {
    const redis = createMockRedisFetch();
    const handler = blogEngage._internal.createHandler({
        env: { KV_REST_API_URL: "https://kv.mock", KV_REST_API_TOKEN: "tok" },
        fetch: redis.fetch,
        now: redis.now,
    });

    // Empty text
    const emptyRes = createMockRes();
    await handler(
        { method: "POST", headers: { "x-forwarded-for": "30.0.0.1" }, body: { slug: "workisland", action: "comment", text: "   " } },
        emptyRes
    );
    assert.equal(emptyRes.statusCode, 400);
    assert.equal(emptyRes.payload.error, "empty_text");

    // Too long text (>280)
    const longRes = createMockRes();
    await handler(
        { method: "POST", headers: { "x-forwarded-for": "30.0.0.1" }, body: { slug: "workisland", action: "comment", text: "字".repeat(281) } },
        longRes
    );
    assert.equal(longRes.statusCode, 400);
    assert.equal(longRes.payload.error, "too_long");

    // Invalid tag
    const badTagRes = createMockRes();
    await handler(
        { method: "POST", headers: { "x-forwarded-for": "30.0.0.1" }, body: { slug: "workisland", action: "comment", text: "你好", tag: "广告推广" } },
        badTagRes
    );
    assert.equal(badTagRes.statusCode, 400);
    assert.equal(badTagRes.payload.error, "invalid_tag");
    assert.equal(redis.calls.length, 0, "validation failures must not hit KV");

    // Valid comment with long name and XSS string stored untouched as plain text in 1 EVAL
    const xssPayload = `<img src=x onerror=alert(1)> 很棒的分享`;
    const okRes = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "30.0.0.1" },
            body: {
                slug: "workisland",
                action: "comment",
                name: "这是一个超过二十四个字符的读者名字用来测试自动裁剪功能",
                text: xssPayload,
                tag: "有启发",
            },
        },
        okRes
    );
    assert.equal(okRes.statusCode, 201);
    assert.equal(okRes.payload.ok, true);
    assert.equal(okRes.payload.persisted, true);
    assert.equal(Array.from(okRes.payload.item.name).length, 24);
    assert.equal(okRes.payload.item.text, xssPayload);
    assert.equal(okRes.payload.item.tag, "有启发");
    assert.equal(redis.calls.length, 1);
    assert.equal(redis.calls[0].args[0], "EVAL");
    assert.equal(redis.calls[0].args[1], COMMENT_LUA);

    // Retry after 15s returns 429 with exact remaining wait (45s) and does not push to list
    redis.advanceMs(15_000);
    const rlRes = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "30.0.0.1" },
            body: { slug: "workisland", action: "comment", text: "再来一条" },
        },
        rlRes
    );
    assert.equal(rlRes.statusCode, 429);
    assert.equal(rlRes.payload.error, "rate_limited");
    assert.equal(rlRes.payload.wait, 45);
    assert.equal(redis.lists.get("blog:comments:workisland").length, 1);

    // Default name when omitted after 60s window expires
    redis.advanceMs(46_000);
    const defaultNameRes = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "30.0.0.1" },
            body: { slug: "workisland", action: "comment", name: "  ", text: "路过看看", tag: "路过打招呼" },
        },
        defaultNameRes
    );
    assert.equal(defaultNameRes.statusCode, 201);
    assert.equal(defaultNameRes.payload.item.name, "过客");
    assert.equal(defaultNameRes.payload.item.tag, "路过打招呼");

    // Push 103 more comments from distinct IPs and assert strict LTRIM cap at 100
    for (let i = 1; i <= 103; i++) {
        const res = createMockRes();
        await handler(
            {
                method: "POST",
                headers: { "x-forwarded-for": `31.0.0.${i}` },
                body: { slug: "workisland", action: "comment", text: `第 ${i} 条留言` },
            },
            res
        );
        assert.equal(res.statusCode, 201);
    }
    const stored = redis.lists.get("blog:comments:workisland");
    assert.equal(stored.length, 100, "stored comment list must be strictly trimmed to 100 items");
    assert.equal(JSON.parse(stored[0]).text, "第 103 条留言");

    // GET returns the latest 50 items
    const getRes = createMockRes();
    await handler({ method: "GET", headers: {}, query: { slug: "workisland" } }, getRes);
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.payload.persisted, true);
    assert.equal(getRes.payload.comments.length, 50);
    assert.equal(getRes.payload.comments[0].text, "第 103 条留言");
});

test("blog-engage returns 500 storage_error on EVAL failure with zero partial writes or permanent no-TTL keys", async () => {
    const faults = [
        { type: "throw", message: "ECONNRESET" },
        { type: "kv_error", message: "ERR script timeout" },
        { type: "http", status: 500 },
        { type: "malformed_eval" },
    ];

    const actions = [
        { action: "clap", delta: 4 },
        { action: "finish" },
        { action: "comment", text: "故障回归测试" },
    ];

    for (const fault of faults) {
        for (const payload of actions) {
            const redis = createMockRedisFetch();
            const handler = blogEngage._internal.createHandler({
                env: { KV_REST_API_URL: "https://kv.mock", KV_REST_API_TOKEN: "tok" },
                fetch: redis.fetch,
                now: redis.now,
            });

            redis.setNextFault(fault);
            const res = createMockRes();
            await handler(
                {
                    method: "POST",
                    headers: { "x-forwarded-for": "40.0.0.1" },
                    body: { slug: "generalist-product-talk", ...payload },
                },
                res
            );

            assert.equal(res.statusCode, 500, `${payload.action} with ${fault.type} must return 500`);
            assert.deepEqual(res.payload, { ok: false, error: "storage_error" });
            assert.equal(redis.calls.length, 1, "must stop after the single failed EVAL call");
            assert.equal(redis.kv.size, 0, "failed EVAL must leave zero partial KV keys");
            assert.equal(redis.lists.size, 0, "failed EVAL must leave zero partial list writes");
            assert.equal(redis.expires.size, 0, "failed EVAL must leave zero orphan TTL records");
        }
    }
});

test("built blog articles all include blog-engage mount, progress bar, and script reference cleanly", async () => {
    const articleDir = path.join(rootDir, "blog", "article");
    const slugs = readdirSync(articleDir).filter((name) =>
        existsSync(path.join(articleDir, name, "index.html"))
    );
    assert.ok(slugs.length >= 12, `expected built articles, got ${slugs.length}`);

    for (const slug of slugs) {
        const html = await readFile(path.join(articleDir, slug, "index.html"), "utf8");
        assert.match(html, /<script src="\/blog\/assets\/blog-engage\.js(?:\?[^"]*)?" defer><\/script>/, `missing script in ${slug}`);
        assert.match(html, new RegExp(`id="blog-engage"[^>]*data-slug="${slug}"`), `missing engage mount in ${slug}`);
        assert.match(html, /class="blog-progress"/, `missing progress bar in ${slug}`);
    }

    // Security check: frontend script never uses innerHTML
    const engageJs = await readFile(path.join(rootDir, "blog", "assets", "blog-engage.js"), "utf8");
    assert.doesNotMatch(engageJs, /\.innerHTML\b/, "blog-engage.js must never assign innerHTML");
    assert.doesNotMatch(engageJs, /insertAdjacentHTML\b/, "blog-engage.js must never call insertAdjacentHTML");
});
