import { watchImages } from "./image-loading.js?v=1";

// Canvas is only the ink on the physical paper, never a substitute for geometry.
const PW = 768, PH = 1056;
const serif = '"Songti SC", "Noto Serif CJK SC", Georgia, serif';
const sans = serif;

const bookNotes = (value) =>
  (value || '')
    .replace(/Launched/g, '发布：')
    .replace(/Built with/g, ' · 技术：')
    .replace(/Platform/g, ' · 平台：');

const iconSrc = (chapter) => chapter?.icon?.getAttribute?.('src') || '';

const visuals = [
  [/fit\s?genius/i, 'images/book/fitgenius-promo.webp', '产品界面'],
  [/workisland/i, 'images/book/workisland-approval.webp', '产品界面示例'],
  [/meme\s?lab/i, 'images/book/memelab-home.webp', '网页工作台'],
  [/少年创想家/, 'images/book/youngmakers-home.webp', '品牌官网首页'],
  [/theme/i, 'images/book/theme-studio.webp', '主题工作台'],
  [/桌面作品集/, 'images/book/desktop-portfolio-home.webp', '桌面系统界面'],
  [/atoll/i, 'images/book/atoll-stats.webp', '产品界面', 'images/book/atoll-media.webp'],
  [/mineradio/i, 'images/book/mineradio-home.webp', '可视化播放器'],
  [/gaze/i, 'images/book/gaze-home.webp', 'macOS 产品界面'],
  [/ai\s*job\s*notes/i, 'images/book/ai-job-notes-home.webp', '公开知识库界面'],
  [/个人博客/, 'images/book/personal-blog-home.webp', '手记首页界面'],
  [/最后的书店/, 'images/book/last-bookstore-home.webp', '叙事游戏界面'],
  [/电竞天赋检测站/, 'images/book/esports-talent-home.webp', '六维检测 HUD'],
  [/lovecourt/i, 'images/book/lovecourt-home.webp', '产品界面']
];

const petPortraits = [
  ['images/book/pet-buddy.webp', '原创健身小人'],
  ['images/book/pet-zoro.webp', '索隆'],
  ['images/book/pet-spongebob.webp', '海绵宝宝']
];

export function preloadBookImages(chapters, load) {
  const sources = new Set(['images/book/laid-paper-v1.webp', 'images/book/leather-binding-v1.webp']);
  for (const ch of chapters || []) {
    const src = iconSrc(ch);
    if (src) sources.add(src);
    const title = ch?.title || '';
    const spec = visuals.find((v) => v[0].test(title));
    if (spec) {
      sources.add(spec[1]);
      if (spec[3]) sources.add(spec[3]);
    }
    if (/pet/i.test(title)) {
      petPortraits.forEach(([petSrc]) => sources.add(petSrc));
    }
  }
  sources.forEach((src) => {
    if (src) load(src);
  });
}

function text(ctx, value, x, y, width, size = 24, lineHeight = 38, maxLines = 8) {
  ctx.font = `${size}px ${sans}`;
  let line = '', n = 0;
  for (const char of (value || '').match(/[A-Za-z0-9]+|[^A-Za-z0-9]/g) || []) {
    if (ctx.measureText(line + char).width > width && line) {
      if (++n >= maxLines) {
        ctx.fillText(line + '…', x, y);
        return y + lineHeight;
      }
      ctx.fillText(line, x, y);
      line = '';
      y += lineHeight;
    }
    line += char;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineHeight;
}

function image(ctx, img, x, y, w, h) {
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const iw = img.naturalWidth * scale, ih = img.naturalHeight * scale;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function pageActions(chapter, face) {
  if (face) {
    return [{ label: '完整介绍', x: 58, y: 954, width: 204, height: 50, isMarginalia: true }];
  }
  const links = Array.isArray(chapter?.links) ? chapter.links : [];
  const entries = links.slice(0, 3).map((link, idx) => ({
    link,
    label: link.textContent.trim(),
    isPrimary: idx === 0
  }));
  entries.push({ label: '完整介绍', isPrimary: false });
  const columns = entries.length > 2 ? 2 : entries.length;
  const gapX = 32;
  const width = columns === 1 ? 308 : (652 - (columns - 1) * gapX) / columns;
  const rows = Math.ceil(entries.length / columns);
  return entries.map((entry, i) => ({
    ...entry,
    x: 58 + (i % columns) * (width + gapX),
    y: 932 - (rows - 1 - Math.floor(i / columns)) * 60,
    width,
    height: 50
  }));
}

function rule(ctx, x, y, w, color, lineWidth = 0.85) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
}

function vRule(ctx, x, y, h, color, lineWidth = 0.85) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + h);
  ctx.stroke();
}

function boxFrame(ctx, x, y, w, h, color, lineWidth = 0.85) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y);
  ctx.stroke();
}

function paintEditorialCallout(ctx, entry) {
  const { label, link, x, y, width, height, isPrimary, isMarginalia } = entry;
  const baselineY = y + 34;
  const lineY = y + height - 4;

  if (isPrimary) {
    // Taschen / Apple Design Archive style fine brass diamond marker + crisp archival ink + delicate hairline
    ctx.fillStyle = '#9a7638';
    ctx.fillRect(x + 1, baselineY - 12, 5, 5);
    ctx.fillStyle = '#221c13';
    ctx.font = `25px ${serif}`;
    ctx.fillText(label, x + 16, baselineY, width - 48);
    ctx.fillStyle = '#8b6a32';
    ctx.font = `20px ${serif}`;
    ctx.fillText('↗', x + width - 22, baselineY - 1);
    rule(ctx, x, lineY, width, '#9e814f88', 1);
  } else {
    // Quiet typographic index entry with paper-blended hairline (zero solid rectangle background)
    if (!isMarginalia) {
      ctx.fillStyle = '#9c855e99';
      ctx.fillRect(x + 2, baselineY - 10, 3, 3);
    }
    const textOffset = isMarginalia ? 0 : 14;
    ctx.fillStyle = isMarginalia ? '#5c4e38' : '#3e3425';
    ctx.font = `${isMarginalia ? 23 : 24}px ${serif}`;
    ctx.fillText(label, x + textOffset, baselineY, width - textOffset - 28);
    ctx.fillStyle = '#8a7249';
    ctx.font = `19px ${serif}`;
    ctx.fillText(link ? '↗' : '→', x + width - 22, baselineY - 1);
    rule(ctx, x, lineY, width, isMarginalia ? '#9c855e44' : '#9c855e4d', 0.75);
  }
}

function paintSwissChapterNumber(ctx, chapterNumStr, yTop) {
  ctx.fillStyle = '#8a7147';
  ctx.font = `28px ${serif}`;
  ctx.fillText(chapterNumStr, 58, yTop + 34);
  vRule(ctx, 104, yTop + 6, 36, '#9c855e55', 0.9);
}

function paintEditorialDirectoryCard(ctx, chapter, chapterNumStr) {
  const bx = 54, by = 344, bw = 660, bh = 454;
  ctx.fillStyle = '#f8f2e4';
  ctx.fillRect(bx, by, bw, bh);
  boxFrame(ctx, bx, by, bw, bh, '#9c855e40', 1);
  boxFrame(ctx, bx + 10, by + 10, bw - 20, bh - 20, '#9c855e22', 0.75);

  ctx.fillStyle = '#8c744c';
  ctx.font = `22px ${serif}`;
  ctx.fillText(`ARCHIVE  ·  NO. ${chapterNumStr}`, bx + 36, by + 58);
  rule(ctx, bx + 36, by + 76, bw - 72, '#9c855e38', 0.75);

  ctx.fillStyle = '#282219';
  text(ctx, chapter?.title || '', bx + 36, by + 144, bw - 72, 46, 60, 2);
  ctx.fillStyle = '#5a4e3b';
  text(ctx, chapter?.intro || '', bx + 36, by + 236, bw - 72, 26, 42, 4);
}

export function paintBookPage(ctx, index, count, chapters, load) {
  ctx.save();
  try {
    ctx.scale(ctx.canvas.width / PW, ctx.canvas.height / PH);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const cover = index === 0 || index === count - 1;
    const face = !cover && index % 2 === 1;
    ctx.fillStyle = cover ? '#181512' : '#f1e8d6';
    ctx.fillRect(0, 0, PW, PH);

    if (!cover) {
      const stock = load('images/book/laid-paper-v1.webp');
      if (stock) ctx.drawImage(stock, 0, 0, PW, PH);
      for (let y = 0; y < PH; y += 4) {
        ctx.fillStyle = y % 12 ? '#00000002' : '#ffffff06';
        ctx.fillRect(0, y, PW, 1);
      }

      // Warm sandstone-ivory paper fold AO (never pure black) so left & right sheets form one continuous spread.
      const gutterWidth = 60;
      const gx0 = face ? PW : 0;
      const gx1 = face ? PW - gutterWidth : gutterWidth;
      const gutter = ctx.createLinearGradient(gx0, 0, gx1, 0);
      gutter.addColorStop(0, 'rgba(142, 121, 89, 0.14)');
      gutter.addColorStop(0.26, 'rgba(156, 136, 102, 0.06)');
      gutter.addColorStop(0.62, 'rgba(255, 252, 244, 0.18)');
      gutter.addColorStop(1, 'rgba(255, 252, 244, 0)');
      ctx.fillStyle = gutter;
      ctx.fillRect(face ? PW - gutterWidth : 0, 0, gutterWidth, PH);
    }

    if (cover) {
      const binding = load('images/book/leather-binding-v1.webp');
      if (binding) {
        ctx.drawImage(binding, 0, 0, PW, PH);
      } else {
        ctx.fillStyle = '#241b15';
        ctx.fillRect(0, 0, PW, PH);
        let seed = 723;
        for (let i = 0; i < 28000; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const x = ((seed & 1023) / 1024) * PW;
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const y = ((seed & 2047) / 2048) * PH;
          ctx.fillStyle = i % 3 ? '#08050325' : '#c9a67b12';
          ctx.fillRect(x, y, i % 5 === 0 ? 3 : 1, 1);
        }
        ctx.fillStyle = '#140f0b';
        ctx.fillRect(0, 0, 66, PH);
        for (const y of [150, 315, 740, 905]) {
          ctx.fillStyle = '#38291e';
          ctx.fillRect(0, y, 66, 15);
          ctx.fillStyle = '#0d0907';
          ctx.fillRect(0, y + 15, 66, 4);
        }
        ctx.strokeStyle = '#110c08';
        ctx.lineWidth = 9;
        ctx.strokeRect?.(92, 55, 619, 946);
        ctx.strokeStyle = '#b4946044';
        ctx.lineWidth = 2;
        ctx.strokeRect?.(99, 62, 605, 932);
        ctx.fillStyle = '#8b734b';
        ctx.fillRect(402, 266, 5, 175);
        ctx.fillRect(371, 304, 67, 5);
        ctx.beginPath();
        ctx.moveTo(402, 441);
        ctx.lineTo(407, 441);
        ctx.lineTo(404, 458);
        ctx.fill?.();
      }
      const center = binding ? 420 : 405;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#b89c6d';
      ctx.font = `66px ${serif}`;
      ctx.shadowColor = '#090603';
      ctx.shadowOffsetY = 3;
      ctx.fillText(index === 0 ? '锻造之书' : '未完，待续', center, 600);
      ctx.shadowOffsetY = 0;
      ctx.font = `29px ${serif}`;
      ctx.fillStyle = '#ab9269';
      ctx.fillText(index === 0 ? '杨锟' : '下一件作品 · 正在路上', center, 826);
      ctx.font = `21px ${serif}`;
      ctx.fillStyle = '#836b4a';
      ctx.fillText('Killian Yang  ·  2026', center, 874);
      return;
    }

    const chapterIdx = Math.floor((index - 1) / 2);
    const ch = chapters?.[chapterIdx];
    if (!ch) return;

    const chapterNumStr = String((ch.index ?? chapterIdx) + 1).padStart(2, '0');
    const spec = visuals.find((v) => v[0].test(ch.title || ''));
    const ink = '#262017', muted = '#75674e';
    ctx.fillStyle = muted;
    ctx.font = `23px ${sans}`;
    ctx.fillText(face ? `锻造之书  ·  NO. ${chapterNumStr}` : `项目手记  ·  ${ch.category || '作品集'}`, 58, 74);
    rule(ctx, 58, 93, 652, '#9c855e30', 0.75);

    const src = iconSrc(ch);
    const productIcon = src ? load(src) : null;
    if (src) {
      if (productIcon) image(ctx, productIcon, 58, face ? 131 : 182, 46, 46);
    } else {
      paintSwissChapterNumber(ctx, chapterNumStr, face ? 132 : 183);
    }
    const titleX = 122;

    if (face) {
      ctx.fillStyle = ink;
      text(ctx, ch.title, titleX, 176, 714 - titleX, 52, 64, 2);
      ctx.fillStyle = muted;
      text(ctx, ch.label, 58, 286, 652, 24, 35, 2);

      if (/pet/i.test(ch.title || '')) {
        petPortraits.forEach(([petSrc, label], i) => {
          image(ctx, load(petSrc), 60 + i * 226, 375, 188, 328);
          ctx.fillStyle = ink;
          ctx.font = `24px ${serif}`;
          ctx.textAlign = 'center';
          ctx.fillText(label, 154 + i * 226, 754);
        });
        ctx.textAlign = 'left';
      } else if (spec) {
        const img = load(spec[1]) || productIcon;
        const tall = img && img.naturalHeight / img.naturalWidth > 1.12;
        ctx.fillStyle = '#faf5e9';
        ctx.fillRect(48, 336, 672, 468);
        boxFrame(ctx, 48, 336, 672, 468, '#9c855e38', 0.9);
        image(ctx, img, tall ? 106 : 58, 348, tall ? 556 : 652, 444);
        const detail = spec[3] && load(spec[3]);
        if (detail) {
          ctx.fillStyle = '#080d0b';
          ctx.fillRect(64, 728, 640, 111);
          image(ctx, detail, 74, 733, 620, 98);
        }
      } else if (productIcon) {
        image(ctx, productIcon, 205, 380, 358, 358);
      } else {
        paintEditorialDirectoryCard(ctx, ch, chapterNumStr);
      }

      const notes = bookNotes(ch.notes);
      ctx.fillStyle = '#433828';
      text(ctx, notes, 58, 868, 640, 23, 33, 2);
    } else {
      ctx.fillStyle = ink;
      text(ctx, ch.title, titleX, 228, 714 - titleX, 52, 64, 2);
      ctx.fillStyle = '#2d3129';
      const linksCount = Array.isArray(ch.links) ? ch.links.length : 0;
      text(ctx, ch.intro, 58, 386, 648, 39, 61, linksCount > 2 ? 7 : 8);
    }

    const actions = pageActions(ch, face);
    if (!face && actions.length) {
      const topActionY = Math.min(...actions.map((a) => a.y));
      rule(ctx, 58, topActionY - 14, 652, '#9c855e3a', 0.75);
    }
    for (const entry of actions) {
      paintEditorialCallout(ctx, entry);
    }

    ctx.fillStyle = muted;
    ctx.font = `23px ${sans}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(index).padStart(2, '0'), 710, 1002);
  } finally {
    ctx.restore();
  }
}

export function createCrispPage(index, count, chapters) {
  const el = document.createElement('div');
  el.className = 'epic-crisp-page';
  const cover = index === 0 || index === count - 1;
  if (cover) {
    const isFront = index === 0;
    el.classList.add('is-cover');
    el.innerHTML =
      '<p class="crisp-cover-author">杨锟 / Killian Yang</p><div class="crisp-cover-blade"></div><h4></h4><p class="crisp-cover-line"></p><button type="button" class="crisp-open" data-surface-action="open"></button>';
    el.querySelector('h4').textContent = isFront ? '锻造之书' : '未完，待续';
    el.querySelector('.crisp-cover-line').textContent = isFront
      ? '从 AI 创意，到产品落地。'
      : '下一件作品，正在路上。';
    el.querySelector('.crisp-open').textContent = isFront ? '打开作品册' : '回到第一件作品';
    return el;
  }

  const chapterIdx = Math.floor((index - 1) / 2);
  const ch = chapters?.[chapterIdx];
  if (!ch) return el;

  const chapterNumStr = String((ch.index ?? chapterIdx) + 1).padStart(2, '0');
  const visual = index % 2 === 1;
  const linksCount = Array.isArray(ch.links) ? ch.links.length : 0;
  el.classList.toggle('is-visual', visual);
  el.classList.toggle('has-many-actions', !visual && linksCount > 2);
  el.innerHTML =
    '<p class="crisp-running"></p><h4></h4><p class="crisp-kind"></p><div class="crisp-visual"></div><p class="crisp-intro"></p><p class="crisp-notes"></p><div class="crisp-actions"></div><span class="crisp-folio"></span>';
  el.querySelector('.crisp-running').textContent = visual
    ? `锻造之书  ·  NO. ${chapterNumStr}`
    : `项目手记  ·  ${ch.category || '作品集'}`;
  el.querySelector('h4').textContent = ch.title || '';
  if (ch.icon?.cloneNode) {
    const titleIcon = ch.icon.cloneNode(false);
    titleIcon.className = 'crisp-title-icon';
    titleIcon.alt = '';
    el.querySelector('h4').prepend(titleIcon);
  } else {
    const numBadge = document.createElement('span');
    numBadge.className = 'crisp-swiss-num';
    numBadge.textContent = chapterNumStr;
    el.querySelector('h4').prepend(numBadge);
  }
  el.querySelector('.crisp-kind').textContent = ch.label || '';
  el.querySelector('.crisp-intro').textContent = ch.intro || '';
  el.querySelector('.crisp-notes').textContent = bookNotes(ch.notes);
  el.querySelector('.crisp-folio').textContent = String(index).padStart(2, '0');

  const visualFrame = el.querySelector('.crisp-visual');
  const spec = visuals.find((v) => v[0].test(ch.title || ''));
  const picSrc = spec?.[1] || iconSrc(ch);

  if (/pet/i.test(ch.title || '')) {
    const portraits = petPortraits.map(([src, label]) => {
      const img = document.createElement('img');
      img.src = src;
      img.alt = label;
      img.draggable = false;
      return img;
    });
    visualFrame.replaceChildren(...portraits);
  } else if (picSrc) {
    const picture = document.createElement('img');
    picture.src = picSrc;
    picture.alt = ch.title || '';
    picture.draggable = false;
    if (!spec) picture.className = 'crisp-icon-only';
    visualFrame.append(picture);
    if (spec?.[3]) {
      const detail = document.createElement('img');
      detail.src = spec[3];
      detail.alt = 'Atoll 媒体控制';
      detail.className = 'crisp-image-detail';
      detail.draggable = false;
      visualFrame.append(detail);
    }
  }

  visualFrame.dataset.imageFrame = '';
  watchImages(visualFrame);

  const actions = el.querySelector('.crisp-actions');
  for (const entry of pageActions(ch, visual)) {
    const { label, link, x, y, width, height, isPrimary, isMarginalia } = entry;
    const control = link ? link.cloneNode(false) : document.createElement('button');
    if (!link) {
      control.type = 'button';
      control.dataset.surfaceAction = 'read';
    }
    control.removeAttribute('class');
    if (isPrimary) control.dataset.editorialPrimary = 'true';
    if (isMarginalia) control.dataset.editorialMarginalia = 'true';
    control.textContent = label;
    control.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
    actions.append(control);
  }
  for (const direction of ['prev', 'next']) {
    const edge = document.createElement('button');
    edge.type = 'button';
    edge.className = 'crisp-page-edge ' + direction;
    edge.dataset.surfaceAction = direction;
    edge.setAttribute('aria-label', direction === 'prev' ? '翻到上一页' : '翻到下一页');
    edge.innerHTML = '<span aria-hidden="true">' + (direction === 'prev' ? '‹' : '›') + '</span>';
    el.append(edge);
  }
  return el;
}
