const crypto = require("node:crypto");

const ALLOWED_ORIGINS = new Set([
    "https://killian.com.cn",
    "https://www.killian.com.cn",
    "https://swording-k.github.io",
    "https://swording-k-github-io.vercel.app",
    "https://baojian-personalweb.vercel.app",
]);

const LOCAL_ORIGIN_RE = /^http:\/\/(?:127\.0\.0\.1|localhost):(\d{1,5})$/;
const SLUG_RE = /^[a-z0-9-]{1,80}$/;

const ALLOWED_TAGS = new Set(["", "有启发", "路过打招呼", "想交流合作"]);

const MAX_CLAP_DELTA = 10;
const CLAP_HOUR_LIMIT = 20;
const CLAP_WINDOW_SEC = 3600;
const FINISH_DEDUP_SEC = 86400;
const COMMENT_WINDOW_SEC = 60;
const MAX_NAME_LEN = 24;
const MAX_TEXT_LEN = 280;
const MAX_STORED_COMMENTS = 100;
const MAX_RETURNED_COMMENTS = 50;

const CLAP_LUA = [
    "local delta = tonumber(ARGV[1])",
    "local limit = tonumber(ARGV[2])",
    "local window = tonumber(ARGV[3])",
    "local used = tonumber(redis.call('GET', KEYS[1]) or '0')",
    "if used > 0 and redis.call('TTL', KEYS[1]) < 0 then",
    "  redis.call('EXPIRE', KEYS[1], window)",
    "end",
    "if used + delta > limit then",
    "  local rem = limit - used",
    "  if rem < 0 then rem = 0 end",
    "  return {0, rem}",
    "end",
    "redis.call('INCRBY', KEYS[1], delta)",
    "if redis.call('TTL', KEYS[1]) < 0 then",
    "  redis.call('EXPIRE', KEYS[1], window)",
    "end",
    "local claps = redis.call('INCRBY', KEYS[2], delta)",
    "return {1, claps}",
].join("\n");

const FINISH_LUA = [
    "local ok = redis.call('SET', KEYS[1], '1', 'NX', 'EX', tonumber(ARGV[1]))",
    "if ok then",
    "  local readers = redis.call('INCR', KEYS[2])",
    "  return {1, readers}",
    "end",
    "local readers = tonumber(redis.call('GET', KEYS[2]) or '0')",
    "return {0, readers}",
].join("\n");

const COMMENT_LUA = [
    "local window = tonumber(ARGV[1])",
    "local ok = redis.call('SET', KEYS[1], '1', 'NX', 'EX', window)",
    "if not ok then",
    "  local ttl = redis.call('TTL', KEYS[1])",
    "  if ttl < 0 then",
    "    redis.call('EXPIRE', KEYS[1], window)",
    "    ttl = window",
    "  elseif ttl < 1 then",
    "    ttl = 1",
    "  end",
    "  return {0, ttl}",
    "end",
    "redis.call('LPUSH', KEYS[2], ARGV[2])",
    "redis.call('LTRIM', KEYS[2], 0, tonumber(ARGV[3]))",
    "return {1, 0}",
].join("\n");

function isAllowedOrigin(origin) {
    if (typeof origin !== "string" || !origin) return false;
    if (ALLOWED_ORIGINS.has(origin)) return true;
    const match = origin.match(LOCAL_ORIGIN_RE);
    if (!match) return false;
    const port = Number(match[1]);
    return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isValidSlug(slug) {
    return typeof slug === "string" && SLUG_RE.test(slug);
}

function getKvConfig(env = process.env) {
    const rawUrl = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || "";
    const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || "";
    const url = String(rawUrl).trim().replace(/\/+$/, "");
    const cleanToken = String(token).trim();
    return {
        url,
        token: cleanToken,
        configured: Boolean(url && cleanToken),
    };
}

function getClientIp(req) {
    const forwarded = req.headers?.["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
        return forwarded.split(",")[0].trim();
    }
    const realIp = req.headers?.["x-real-ip"];
    if (typeof realIp === "string" && realIp.trim()) {
        return realIp.trim();
    }
    return "unknown";
}

function hashIp(ip) {
    return crypto.createHash("sha256").update(String(ip || "unknown")).digest("hex").slice(0, 16);
}

function extractQuerySlug(req) {
    if (req.query && typeof req.query.slug === "string") {
        return req.query.slug.trim();
    }
    if (typeof req.url === "string") {
        try {
            const parsed = new URL(req.url, "http://localhost");
            return (parsed.searchParams.get("slug") || "").trim();
        } catch {
            return "";
        }
    }
    return "";
}

function normalizeComment(raw) {
    let parsed = raw;
    if (typeof raw === "string") {
        try {
            parsed = JSON.parse(raw);
        } catch {
            return null;
        }
    }
    if (!parsed || typeof parsed !== "object") return null;
    const text = typeof parsed.text === "string" ? parsed.text : "";
    if (!text) return null;
    return {
        id: typeof parsed.id === "string" ? parsed.id : "",
        t: Number.isFinite(Number(parsed.t)) ? Number(parsed.t) : 0,
        name: typeof parsed.name === "string" && parsed.name ? parsed.name : "过客",
        text,
        tag: typeof parsed.tag === "string" && ALLOWED_TAGS.has(parsed.tag) ? parsed.tag : "",
    };
}

function sliceChars(str, maxLen) {
    return Array.from(str).slice(0, maxLen).join("");
}

function createHandler(deps = {}) {
    return async function blogEngageHandler(req, res) {
        const env = deps.env || process.env;
        const fetchImpl = deps.fetch || globalThis.fetch;
        const nowFn = deps.now || Date.now;

        const origin = req.headers?.origin;
        if (isAllowedOrigin(origin)) {
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.setHeader("Access-Control-Allow-Credentials", "true");
            res.setHeader("Vary", "Origin");
        }

        if (req.method === "OPTIONS") {
            res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
            res.setHeader("Access-Control-Allow-Headers", "Content-Type");
            return res.status(204).end();
        }

        if (req.method !== "GET" && req.method !== "POST") {
            return res.status(405).json({ ok: false, error: "method_not_allowed" });
        }

        const kv = getKvConfig(env);

        async function kvCommand(args) {
            const r = await fetchImpl(kv.url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${kv.token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(args),
            });
            if (!r.ok) {
                throw new Error(`KV HTTP ${r.status}`);
            }
            const json = await r.json();
            if (json && json.error) {
                throw new Error(String(json.error));
            }
            return json ? json.result : null;
        }

        if (req.method === "GET") {
            const slug = extractQuerySlug(req);
            if (!isValidSlug(slug)) {
                return res.status(400).json({ ok: false, error: "invalid_slug" });
            }

            if (!kv.configured) {
                return res.status(200).json({
                    ok: true,
                    slug,
                    claps: 0,
                    readers: 0,
                    comments: [],
                    persisted: false,
                });
            }

            try {
                const [rawClaps, rawReaders, rawComments] = await Promise.all([
                    kvCommand(["GET", `blog:claps:${slug}`]),
                    kvCommand(["GET", `blog:readers:${slug}`]),
                    kvCommand(["LRANGE", `blog:comments:${slug}`, 0, MAX_RETURNED_COMMENTS - 1]),
                ]);
                const claps = Math.max(0, Number(rawClaps) || 0);
                const readers = Math.max(0, Number(rawReaders) || 0);
                const comments = Array.isArray(rawComments)
                    ? rawComments.map(normalizeComment).filter(Boolean).slice(0, MAX_RETURNED_COMMENTS)
                    : [];

                return res.status(200).json({
                    ok: true,
                    slug,
                    claps,
                    readers,
                    comments,
                    persisted: true,
                });
            } catch {
                return res.status(200).json({
                    ok: true,
                    slug,
                    claps: 0,
                    readers: 0,
                    comments: [],
                    persisted: false,
                });
            }
        }

        // POST
        let body;
        try {
            body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
        } catch {
            return res.status(400).json({ ok: false, error: "invalid_json" });
        }

        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return res.status(400).json({ ok: false, error: "invalid_json" });
        }

        const slug = typeof body.slug === "string" ? body.slug.trim() : "";
        if (!isValidSlug(slug)) {
            return res.status(400).json({ ok: false, error: "invalid_slug" });
        }

        if (!kv.configured) {
            return res.status(503).json({
                ok: false,
                error: "storage_unavailable",
                persisted: false,
            });
        }

        const action = typeof body.action === "string" ? body.action.trim() : "";
        const ipHash = hashIp(getClientIp(req));

        try {
            if (action === "clap") {
                const delta = body.delta;
                if (typeof delta !== "number" || !Number.isInteger(delta) || delta < 1 || delta > MAX_CLAP_DELTA) {
                    return res.status(400).json({ ok: false, error: "invalid_delta", min: 1, max: MAX_CLAP_DELTA });
                }

                const rlKey = `blog:rl:clap:${slug}:${ipHash}`;
                const clapsKey = `blog:claps:${slug}`;
                const evalRes = await kvCommand([
                    "EVAL",
                    CLAP_LUA,
                    "2",
                    rlKey,
                    clapsKey,
                    String(delta),
                    String(CLAP_HOUR_LIMIT),
                    String(CLAP_WINDOW_SEC),
                ]);
                if (!Array.isArray(evalRes) || evalRes.length < 2) {
                    throw new Error("unexpected_eval_result");
                }
                const allowed = Number(evalRes[0]) === 1;
                const val = Math.max(0, Number(evalRes[1]) || 0);
                if (!allowed) {
                    return res.status(429).json({
                        ok: false,
                        error: "rate_limited",
                        limit: CLAP_HOUR_LIMIT,
                        remaining: val,
                    });
                }
                return res.status(200).json({ ok: true, claps: val, persisted: true });
            }

            if (action === "finish") {
                const dedupKey = `blog:rl:finish:${slug}:${ipHash}`;
                const readersKey = `blog:readers:${slug}`;
                const evalRes = await kvCommand([
                    "EVAL",
                    FINISH_LUA,
                    "2",
                    dedupKey,
                    readersKey,
                    String(FINISH_DEDUP_SEC),
                ]);
                if (!Array.isArray(evalRes) || evalRes.length < 2) {
                    throw new Error("unexpected_eval_result");
                }
                const counted = Number(evalRes[0]) === 1;
                const readers = Math.max(0, Number(evalRes[1]) || 0);
                return res.status(200).json({ ok: true, readers, counted, persisted: true });
            }

            if (action === "comment") {
                const rawName = body.name == null ? "" : String(body.name);
                const cleanName = sliceChars(rawName.replace(/[\r\n]+/g, " ").trim(), MAX_NAME_LEN) || "过客";

                const rawText = body.text == null ? "" : String(body.text);
                const text = rawText.trim();
                const textLen = Array.from(text).length;
                if (textLen < 1) {
                    return res.status(400).json({ ok: false, error: "empty_text" });
                }
                if (textLen > MAX_TEXT_LEN) {
                    return res.status(400).json({ ok: false, error: "too_long", max: MAX_TEXT_LEN });
                }

                const tag = body.tag == null ? "" : String(body.tag).trim();
                if (!ALLOWED_TAGS.has(tag)) {
                    return res.status(400).json({ ok: false, error: "invalid_tag" });
                }

                const now = nowFn();
                const item = {
                    id: now.toString(36) + Math.random().toString(36).slice(2, 7),
                    t: now,
                    name: cleanName,
                    text,
                    tag,
                };

                const rlKey = `blog:rl:comment:${ipHash}`;
                const listKey = `blog:comments:${slug}`;
                const evalRes = await kvCommand([
                    "EVAL",
                    COMMENT_LUA,
                    "2",
                    rlKey,
                    listKey,
                    String(COMMENT_WINDOW_SEC),
                    JSON.stringify(item),
                    String(MAX_STORED_COMMENTS - 1),
                ]);
                if (!Array.isArray(evalRes) || evalRes.length < 2) {
                    throw new Error("unexpected_eval_result");
                }
                const allowed = Number(evalRes[0]) === 1;
                if (!allowed) {
                    const waitVal = Number(evalRes[1]);
                    const wait = Number.isFinite(waitVal) && waitVal > 0 ? waitVal : COMMENT_WINDOW_SEC;
                    return res.status(429).json({ ok: false, error: "rate_limited", wait });
                }

                return res.status(201).json({ ok: true, item, persisted: true });
            }

            return res.status(400).json({ ok: false, error: "invalid_action" });
        } catch {
            return res.status(500).json({ ok: false, error: "storage_error" });
        }
    };
}

const handler = createHandler();
handler._internal = {
    ALLOWED_ORIGINS,
    ALLOWED_TAGS,
    CLAP_HOUR_LIMIT,
    CLAP_WINDOW_SEC,
    FINISH_DEDUP_SEC,
    COMMENT_WINDOW_SEC,
    MAX_CLAP_DELTA,
    MAX_NAME_LEN,
    MAX_TEXT_LEN,
    MAX_STORED_COMMENTS,
    MAX_RETURNED_COMMENTS,
    CLAP_LUA,
    FINISH_LUA,
    COMMENT_LUA,
    isAllowedOrigin,
    isValidSlug,
    getKvConfig,
    hashIp,
    normalizeComment,
    createHandler,
};

module.exports = handler;
