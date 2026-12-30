function getBeijingDateString(offsetDays = 0) {
    const now = new Date(Date.now() + 8 * 3600 * 1000 - offsetDays * 86400 * 1000);
    return now.toISOString().slice(0, 10);
}

async function kvCmd(kvUrl, kvToken, ...parts) {
    const url = `${kvUrl}/${parts.map((p) => encodeURIComponent(String(p))).join("/")}`;
    const r = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${kvToken}` },
    });
    const j = await r.json();
    return j.result;
}

module.exports = async (req, res) => {
    const allow = [
        "https://killian.com.cn",
        "https://www.killian.com.cn",
        "https://baojian-personalweb.vercel.app",
        "https://swording-k-github-io.vercel.app",
        "https://swording-k.github.io",
    ];
    const origin = req.headers.origin;
    if (allow.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
        res.setHeader("Vary", "Origin");
    }

    if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        return res.status(204).end();
    }

    const kvUrl = process.env.KV_REST_API_URL;
    const kvToken = process.env.KV_REST_API_TOKEN;
    const configured = Boolean(kvUrl && kvToken);

    const query = req.query || {};
    const rawSite = typeof query.site === "string" ? query.site.trim().toLowerCase() : "";
    const site = /^[a-z0-9_-]{1,32}$/.test(rawSite) ? rawSite : "";

    // Multi-site PV / UV / DAU analytics mode (e.g. ?site=asen or ?site=asen&stats=1)
    if (site) {
        const statsOnly = query.stats === "1" || query.stats === "true";
        const days = Math.min(30, Math.max(1, Number(query.days) || 14));
        const today = getBeijingDateString(0);
        const rawVid = typeof query.vid === "string" ? query.vid.trim() : "";
        const vid = /^[a-zA-Z0-9_-]{6,64}$/.test(rawVid)
            ? rawVid
            : `anon_${(req.headers["x-forwarded-for"] || "0").toString().split(",")[0].trim()}_${today}`;

        if (!configured) {
            return res.status(200).json({ site, pv: 0, uv: 0, todayDau: 0, todayPv: 0, persisted: false });
        }

        try {
            let pv = 0;
            let todayPv = 0;

            if (!statsOnly) {
                const [incPv, incTodayPv] = await Promise.all([
                    kvCmd(kvUrl, kvToken, "incr", `${site}:pv`),
                    kvCmd(kvUrl, kvToken, "incr", `${site}:pv:${today}`),
                    kvCmd(kvUrl, kvToken, "pfadd", `${site}:uv`, vid),
                    kvCmd(kvUrl, kvToken, "pfadd", `${site}:dau:${today}`, vid),
                ]);
                pv = Number(incPv) || 0;
                todayPv = Number(incTodayPv) || 0;
            } else {
                const [getPv, getTodayPv] = await Promise.all([
                    kvCmd(kvUrl, kvToken, "get", `${site}:pv`),
                    kvCmd(kvUrl, kvToken, "get", `${site}:pv:${today}`),
                ]);
                pv = Number(getPv) || 0;
                todayPv = Number(getTodayPv) || 0;
            }

            const [uvRes, todayDauRes] = await Promise.all([
                kvCmd(kvUrl, kvToken, "pfcount", `${site}:uv`),
                kvCmd(kvUrl, kvToken, "pfcount", `${site}:dau:${today}`),
            ]);

            const payload = {
                site,
                date: today,
                pv,
                uv: Number(uvRes) || 0,
                todayDau: Number(todayDauRes) || 0,
                todayPv,
                persisted: true,
            };

            if (statsOnly) {
                const dateList = Array.from({ length: days }, (_, i) => getBeijingDateString(i));
                const daily = await Promise.all(
                    dateList.map(async (d) => {
                        const [dPv, dDau] = await Promise.all([
                            kvCmd(kvUrl, kvToken, "get", `${site}:pv:${d}`),
                            kvCmd(kvUrl, kvToken, "pfcount", `${site}:dau:${d}`),
                        ]);
                        return { date: d, dau: Number(dDau) || 0, pv: Number(dPv) || 0 };
                    })
                );
                payload.daily = daily;
            }

            res.setHeader("Cache-Control", "no-store");
            return res.status(200).json(payload);
        } catch (e) {
            return res.status(200).json({ site, pv: 0, uv: 0, todayDau: 0, todayPv: 0, persisted: false });
        }
    }

    // Default legacy behavior for killian.com.cn main homepage (unchanged)
    const cookie = req.headers.cookie || "";
    const counted = cookie.includes("kunwu_visited=1");

    let count = 0;
    let firstVisit = false;
    let persisted = false;

    if (configured) {
        try {
            const auth = { Authorization: `Bearer ${kvToken}` };
            if (!counted) {
                const r = await fetch(`${kvUrl}/incr/visit_count`, {
                    method: "POST",
                    headers: auth,
                });
                const j = await r.json();
                count = Number(j.result) || 0;
                firstVisit = true;
                res.setHeader(
                    "Set-Cookie",
                    "kunwu_visited=1; Path=/; Max-Age=31536000; SameSite=Lax; Secure"
                );
            } else {
                const r = await fetch(`${kvUrl}/get/visit_count`, {
                    method: "POST",
                    headers: auth,
                });
                const j = await r.json();
                count = Number(j.result) || 0;
            }
            persisted = true;
        } catch (e) {
            persisted = false;
            count = 0;
        }
    }

    res.status(200).json({ count, firstVisit, persisted });
};
