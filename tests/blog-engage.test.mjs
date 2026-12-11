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

    function purgeExpired(key) {
        const exp = expires.get(key);
        if (exp !== undefined && nowMs >= exp) {
            kv.delete(key);
            lists.delete(key);
            expires.delete(key);
        }
    }

    const fetchMock = async (url, init) => {
        const args = JSON.parse(init.body);
        const cmd = String(args[0]).toUpperCase();
        const key = String(args[1] ?? "");
        purgeExpired(key);

        let result = null;
        if (cmd === "GET") {
            result = kv.has(key) ? kv.get(key) : null;
        } else if (cmd === "INCR") {
            const next = (Number(kv.get(key)) || 0) + 1;
            kv.set(key, String(next));
            result = next;
        } else if (cmd === "INCRBY") {
            const delta = Number(args[2]);
            const next = (Number(kv.get(key)) || 0) + delta;
            kv.set(key, String(next));
            result = next;
        } else if (cmd === "DECRBY") {
            const delta = Number(args[2]);
            const next = (Number(kv.get(key)) || 0) - delta;
            kv.set(key, String(next));
            result = next;
        } else if (cmd === "EXPIRE") {
            const sec = Number(args[2]);
            if (kv.has(key) || lists.has(key)) {
                expires.set(key, nowMs + sec * 1000);
                result = 1;
            } else {
                result = 0;
            }
        } else if (cmd === "TTL") {
            const exp = expires.get(key);
            if (!kv.has(key) && !lists.has(key)) result = -2;
            else if (exp === undefined) result = -1;
            else result = Math.max(0, Math.ceil((exp - nowMs) / 1000));
        } else if (cmd === "SET") {
            const val = String(args[2]);
            const rest = args.slice(3).map((x) => String(x).toUpperCase());
            const hasNx = rest.includes("NX");
            const exIdx = rest.indexOf("EX");
            if (hasNx && kv.has(key)) {
                result = null;
            } else {
                kv.set(key, val);
                if (exIdx >= 0) {
                    const sec = Number(args[3 + exIdx + 1]);
                    expires.set(key, nowMs + sec * 1000);
                }
                result = "OK";
            }
        } else if (cmd === "LPUSH") {
            const list = lists.get(key) || [];
            list.unshift(String(args[2]));
            lists.set(key, list);
            result = list.length;
        } else if (cmd === "LTRIM") {
            const list = lists.get(key) || [];
            const start = Number(args[2]);
            const stop = Number(args[3]);
            lists.set(key, list.slice(start, stop + 1));
            result = "OK";
        } else if (cmd === "LRANGE") {
            const list = lists.get(key) || [];
            const start = Number(args[2]);
            const stop = Number(args[3]);
            result = list.slice(start, stop + 1);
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
        now: () => nowMs,
        kv,
        lists,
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

test("blog-engage supports both KV_REST_API_* and UPSTASH_REDIS_REST_* env vars", async () => {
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
});

test("blog-engage clap validates delta bounds and enforces hourly per-IP per-slug rate limit", async () => {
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

    // Two batches of 10 hit the 20/hr limit
    const r1 = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "10.0.0.1" },
            body: { slug: "generalist-product-talk", action: "clap", delta: 10 },
        },
        r1
    );
    assert.equal(r1.statusCode, 200);
    assert.equal(r1.payload.claps, 10);

    const r2 = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "10.0.0.1" },
            body: { slug: "generalist-product-talk", action: "clap", delta: 10 },
        },
        r2
    );
    assert.equal(r2.statusCode, 200);
    assert.equal(r2.payload.claps, 20);

    // Next clap from same IP on same slug is rejected with 429
    const r3 = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "10.0.0.1" },
            body: { slug: "generalist-product-talk", action: "clap", delta: 1 },
        },
        r3
    );
    assert.equal(r3.statusCode, 429);
    assert.equal(r3.payload.error, "rate_limited");

    // Different IP still succeeds
    const r4 = createMockRes();
    await handler(
        {
            method: "POST",
            headers: { "x-forwarded-for": "10.0.0.2" },
            body: { slug: "generalist-product-talk", action: "clap", delta: 2 },
        },
        r4
    );
    assert.equal(r4.statusCode, 200);
    assert.equal(r4.payload.claps, 22);
});

test("blog-engage finish deduplicates per IP per article for 24h", async () => {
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

    // Same IP within 24h is deduplicated
    const f2 = createMockRes();
    await handler(
        { method: "POST", headers: { "x-forwarded-for": "20.0.0.1" }, body: { slug: "workisland", action: "finish" } },
        f2
    );
    assert.equal(f2.statusCode, 200);
    assert.deepEqual(f2.payload, { ok: true, readers: 1, counted: false, persisted: true });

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

test("blog-engage comment validates fields, truncates name, preserves raw text, enforces tag whitelist and 60s rate limit", async () => {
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

    // Valid comment with long name and XSS string stored untouched as plain text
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

    // Immediate second comment from same IP hits 60s rate limit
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

    // Default name when omitted after 60s
    redis.advanceMs(61_000);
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

    // GET aggregates latest comments, claps, and readers
    const getRes = createMockRes();
    await handler({ method: "GET", headers: {}, query: { slug: "workisland" } }, getRes);
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.payload.persisted, true);
    assert.equal(getRes.payload.comments.length, 2);
    assert.equal(getRes.payload.comments[0].text, "路过看看");
    assert.equal(getRes.payload.comments[1].text, xssPayload);
});

test("built blog articles all include blog-engage mount, progress bar, and script reference cleanly", async () => {
    const articleDir = path.join(rootDir, "blog", "article");
    const slugs = readdirSync(articleDir).filter((name) =>
        existsSync(path.join(articleDir, name, "index.html"))
    );
    assert.ok(slugs.length >= 12, `expected built articles, got ${slugs.length}`);

    for (const slug of slugs) {
        const html = await readFile(path.join(articleDir, slug, "index.html"), "utf8");
        assert.match(html, /<script src="\/blog\/assets\/blog-engage\.js" defer><\/script>/, `missing script in ${slug}`);
        assert.match(html, new RegExp(`id="blog-engage"[^>]*data-slug="${slug}"`), `missing engage mount in ${slug}`);
        assert.match(html, /class="blog-progress"/, `missing progress bar in ${slug}`);
    }

    // Security check: frontend script never uses innerHTML
    const engageJs = await readFile(path.join(rootDir, "blog", "assets", "blog-engage.js"), "utf8");
    assert.doesNotMatch(engageJs, /\.innerHTML\b/, "blog-engage.js must never assign innerHTML");
    assert.doesNotMatch(engageJs, /insertAdjacentHTML\b/, "blog-engage.js must never call insertAdjacentHTML");
});
