import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (relPath) => readFile(path.join(rootDir, relPath), "utf8");

test("index.html and blog articles have zero baojian-notionnext-blog.vercel.app display residuals", async () => {
    const html = await load("index.html");
    assert.doesNotMatch(html, /baojian-notionnext-blog\.vercel\.app/i);

    const contentDir = path.join(rootDir, "blog", "content");
    for (const file of readdirSync(contentDir)) {
        if (!file.endsWith(".json") && !file.endsWith(".md")) continue;
        const text = await readFile(path.join(contentDir, file), "utf8");
        assert.doesNotMatch(text, /baojian-notionnext-blog\.vercel\.app/i, `Residual old blog URL in blog/content/${file}`);
    }

    const articleDir = path.join(rootDir, "blog", "article");
    for (const slug of readdirSync(articleDir)) {
        const indexPath = path.join(articleDir, slug, "index.html");
        if (!existsSync(indexPath)) continue;
        const text = await readFile(indexPath, "utf8");
        assert.doesNotMatch(text, /baojian-notionnext-blog\.vercel\.app/i, `Residual old blog URL in blog/article/${slug}/index.html`);
    }
});

test("blog project card points to https://killian.com.cn/blog/ without NotionNext copy", async () => {
    const html = await load("index.html");
    const card = html.match(/<article class="project-card blog-card\b[\s\S]*?<\/article>/)?.[0] ?? "";

    assert.ok(card, "blog-card must exist");
    assert.match(card, /href="https:\/\/killian\.com\.cn\/blog\/"/);
    assert.doesNotMatch(card, /NotionNext/i);
    assert.doesNotMatch(card, /baojian-notionnext-blog\.vercel\.app/i);
    assert.match(card, /Markdown/);
    assert.match(card, /\/blog\/rss\.xml/);
    assert.match(card, /images\/qrcode-blog-site\.png/);
    assert.ok(existsSync(path.join(rootDir, "images/qrcode-blog-site.png")));
});

test("hero affiliation order remains strictly 01 中南大学 -> 02 洋来社 -> 03 LEV0", async () => {
    const html = await load("index.html");
    const dossier = html.match(/<div class="hero-metrics hero-dossier[\s\S]*?<\/div>\s*<\/div>/)?.[0] ?? "";

    const idxCSU = dossier.indexOf("中南大学");
    const idxIgnai = dossier.indexOf("洋来社");
    const idxLev0 = dossier.indexOf("LEV0");

    assert.ok(idxCSU > -1 && idxIgnai > -1 && idxLev0 > -1, "all three hero affiliations must exist");
    assert.ok(idxCSU < idxIgnai && idxIgnai < idxLev0, "hero affiliation order must be 中南大学 -> 洋来社 -> LEV0");
    assert.match(dossier, /href="https:\/\/yanglaishe\.cn\/"[^>]*>yanglaishe\.cn<\/a>/);
    assert.doesNotMatch(html, /ignai\.cn/i);
});

test("projects ordering keeps Gaze third in 开源贡献 and AI Job Notes stays public", async () => {
    const html = await load("index.html");
    const projectsSection = html.match(/<section class="projects[\s\S]*?<\/section>/)?.[0] ?? "";
    const headings = [...projectsSection.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1].trim());

    assert.deepEqual(headings, [
        "FitGenius",
        "Atoll",
        "MineRadio",
        "Gaze",
        "WorkIsland",
        "MEME lab",
        "少年创想家",
        "艾志恒 Asen 人物档案",
        "Codex Theme Creator",
        "桌面作品集",
        "最后的书店",
        "电竞天赋检测站",
        "LoveCourt",
        "AI Job Notes",
        "个人博客",
        "Codex Pet Collection"
    ]);

    const notesCard = projectsSection.match(/<article class="project-card notes-card\b[\s\S]*?<\/article>/)?.[0] ?? "";
    assert.match(notesCard, /href="https:\/\/killian\.com\.cn\/notes\/"/);

    const openSourceCards = [...projectsSection.matchAll(/<article class="project-card [^"]*" data-book-category="开源贡献">[\s\S]*?<h3>([^<]+)<\/h3>/g)]
        .map((m) => m[1].trim());
    assert.deepEqual(openSourceCards, ["Atoll", "MineRadio", "Gaze"]);

    const gazeCard = projectsSection.match(/<article class="project-card gaze-card\b[\s\S]*?<\/article>/)?.[0] ?? "";
    assert.match(gazeCard, /data-book-category="开源贡献"/);
    assert.match(gazeCard, /href="https:\/\/github\.com\/OwenCope\/Gaze\/pull\/105"/);
    assert.match(gazeCard, /href="https:\/\/github\.com\/OwenCope\/Gaze\/pull\/106"/);
});

test("editorial engagement ledger replaces dark service-strip and preserves FDE copy", async () => {
    const html = await load("index.html");

    assert.doesNotMatch(html, /class="service-strip\b/, "clunky dark service-strip must be removed");
    assert.match(html, /<section class="engagement section-shell" id="engagement"/);
    assert.match(html, /class="engagement-ledger"/);
    assert.match(html, /AI Enablement &amp; Deployment/);
    assert.match(html, /AI 实战辅导与业务部署/);
    assert.match(html, /辅导各年龄段学员选用提效工具、搭建个人 AI 工作流；深入企业团队，从梳理业务流程到部署 AI(?:&nbsp;| )Native 系统/);
    assert.match(html, /Product &amp; Full-Stack Build/);
    assert.match(html, /AI 产品原型与全栈应用开发定制/);
    assert.match(html, /从需求拆解、PRD 与交互原型，到 Web \/ iOS \/ Agent 全栈应用定制与上线交付，快速跑通从 0 到 1/);
    assert.match(html, /预约交流/);
});

test("anti-AI-template editorial layers and living interactions are wired cleanly", async () => {
    const [html, css, cursorJs, scrollJs, audioJs] = await Promise.all([
        load("index.html"),
        load("css/sword-motion-upgrade.css"),
        load("js/sword-cursor.js"),
        load("js/sword-scroll-motion.js"),
        load("js/sword-audio.js")
    ]);

    assert.match(html, /class="site-grain-layer"/);
    assert.match(css, /\.site-grain-layer[\s\S]*feTurbulence/);
    assert.doesNotMatch(html, /class="chip-row"/, "redundant capability pill chip rows should be removed");
    assert.match(html, /class="capability-spec"/);

    for (const label of ["OPEN CASE ↗", "READ ESSAY", "DRAG / SWITCH", "BOOK CALL ↗", "NEXT PHOTO", "VISIT ↗"]) {
        assert.ok(cursorJs.includes(label), `sword-cursor.js should expose semantic label: ${label}`);
    }

    assert.match(scrollJs, /#engagement/);
    assert.match(scrollJs, /\.ledger-rule--top/);
    assert.match(audioJs, /\.engagement-column/);
    assert.match(audioJs, /PENTATONIC/);
});
