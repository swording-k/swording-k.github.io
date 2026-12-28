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
  [/atoll/i, 'images/book/atoll-stats.webp', '产品界面', 'images/book/atoll-media.webp'],
  [/workisland/i, 'images/book/workisland-approval.webp', '产品界面示例'],
  [/theme/i, 'images/book/theme-studio.webp', '主题工作台'],
  [/最后的书店/, 'images/last-bookstore-poster.webp', '作品海报'],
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
  const links = Array.isArray(chapter?.links) ? chapter.links : [];
  const entries = face ? [] : links.slice(0, 3).map((link) => ({ link, label: link.textContent.trim() }));
  entries.push({ label: '完整介绍' });
  const columns = entries.length > 3 ? 2 : entries.length;
  const width = Math.min(240, (652 - (columns - 1) * 14) / columns);
  const rows = Math.ceil(entries.length / columns);
  return entries.map((entry, i) => ({
    ...entry,
    x: 58 + (i % columns) * (width + 14),
    y: 920 - (rows - 1 - Math.floor(i / columns)) * 76,
    width,
    height: 68
  }));
}

function rule(ctx, x, y, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
}

function boxFrame(ctx, x, y, w, h, color, lineWidth = 1) {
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

function paintMonogramEmblem(ctx, chapter) {
  const bx = 194, by = 368, bw = 380, bh = 380;
  ctx.fillStyle = '#211c16';
  ctx.fillRect(bx, by, bw, bh);
  boxFrame(ctx, bx + 12, by + 12, bw - 24, bh - 24, '#a68b5b88', 1.5);
  boxFrame(ctx, bx + 20, by + 20, bw - 40, bh - 40, '#a68b5b38', 1);

  const glyph = ((chapter?.title || '✦').trim().charAt(0) || '✦').toUpperCase();
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#dec596';
  ctx.font = `148px ${serif}`;
  ctx.fillText(glyph, bx + bw / 2, by + 226);

  rule(ctx, bx + 110, by + 266, bw - 220, '#a68b5b66');
  ctx.fillStyle = '#a89471';
  ctx.font = `22px ${serif}`;
  ctx.fillText(chapter?.category || '精选作品', bx + bw / 2, by + 312);
  ctx.textAlign = prevAlign;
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
      // Warm cotton-ivory laid paper grain & subtle deckle frame.
      for (let y = 0; y < PH; y += 4) {
        ctx.fillStyle = y % 12 ? '#00000003' : '#ffffff06';
        ctx.fillRect(0, y, PW, 1);
      }
      boxFrame(ctx, 26, 26, PW - 52, PH - 52, '#8b775326', 1);

      // Multi-stop bound spine gutter shadow + subtle arched paper ridge highlight.
      const gutterWidth = 74;
      const gx0 = face ? PW : 0;
      const gx1 = face ? PW - gutterWidth : gutterWidth;
      const gutter = ctx.createLinearGradient(gx0, 0, gx1, 0);
      gutter.addColorStop(0, '#1a120944');
      gutter.addColorStop(0.28, '#2b1f1122');
      gutter.addColorStop(0.62, '#3d2e1b0a');
      gutter.addColorStop(0.84, '#fffcf41a');
      gutter.addColorStop(1, '#00000000');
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

    const ch = chapters?.[Math.floor((index - 1) / 2)];
    if (!ch) return;

    const spec = visuals.find((v) => v[0].test(ch.title || ''));
    const ink = '#28231a', muted = '#73654c';
    ctx.fillStyle = muted;
    ctx.font = `25px ${sans}`;
    ctx.fillText(face ? '锻造之书 / 杨锟' : '项目手记', 58, 75);
    rule(ctx, 58, 94, 652, '#8b77532e');

    const src = iconSrc(ch);
    const productIcon = src ? load(src) : null;
    if (productIcon) {
      image(ctx, productIcon, 58, face ? 130 : 181, 48, 48);
    }
    const titleX = src ? 124 : 58;

    if (face) {
      ctx.fillStyle = ink;
      text(ctx, ch.title, titleX, 178, 714 - titleX, 54, 66, 2);
      ctx.fillStyle = muted;
      text(ctx, ch.label, 54, 290, 660, 25, 36, 2);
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
        const tall = img && img.naturalHeight / img.naturalWidth > 1.15;
        ctx.fillStyle = '#fbf6ea';
        ctx.fillRect(48, 338, 670, 466);
        boxFrame(ctx, 48, 338, 670, 466, '#8b775330', 1);
        image(ctx, img, tall ? 110 : 60, 350, tall ? 546 : 646, 442);
        const detail = spec[3] && load(spec[3]);
        if (detail) {
          ctx.fillStyle = '#080d0b';
          ctx.fillRect(64, 728, 640, 111);
          image(ctx, detail, 74, 733, 620, 98);
        }
      } else if (productIcon) {
        image(ctx, productIcon, 205, 380, 358, 358);
      } else {
        paintMonogramEmblem(ctx, ch);
      }
      const notes = bookNotes(ch.notes);
      ctx.fillStyle = ink;
      text(ctx, notes, 56, 874, 620, 24, 34, 2);
    } else {
      ctx.fillStyle = ink;
      text(ctx, ch.title, titleX, 229, 714 - titleX, 54, 66, 2);
      ctx.fillStyle = '#2d322a';
      const linksCount = Array.isArray(ch.links) ? ch.links.length : 0;
      text(ctx, ch.intro, 58, 390, 644, 40, 62, linksCount > 2 ? 7 : 8);
    }

    for (const { label, link, x, y, width, height } of pageActions(ch, face)) {
      const primary = link && x === 58;
      ctx.fillStyle = primary ? '#5a4b33' : '#94713d1e';
      ctx.fillRect(x, y + 10, width, height - 20);
      rule(ctx, x, y + height - 10, width, '#a88f64');
      ctx.fillStyle = primary ? '#fff7e7' : '#453926';
      ctx.font = `28px ${serif}`;
      ctx.fillText(label, x + 10, y + 46, width - 44);
      ctx.fillStyle = primary ? '#ebd9b9' : '#7e6336';
      ctx.font = `22px ${serif}`;
      ctx.fillText(link ? '↗' : '›', x + width - 25, y + 45);
    }
    ctx.fillStyle = muted;
    ctx.font = `24px ${sans}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(index).padStart(2, '0'), 710, 1026);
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

  const ch = chapters?.[Math.floor((index - 1) / 2)];
  if (!ch) return el;

  const visual = index % 2 === 1;
  const linksCount = Array.isArray(ch.links) ? ch.links.length : 0;
  el.classList.toggle('is-visual', visual);
  el.classList.toggle('has-many-actions', !visual && linksCount > 2);
  el.innerHTML =
    '<p class="crisp-running"></p><h4></h4><p class="crisp-kind"></p><div class="crisp-visual"></div><p class="crisp-intro"></p><p class="crisp-notes"></p><div class="crisp-actions"></div><span class="crisp-folio"></span>';
  el.querySelector('.crisp-running').textContent = visual ? '锻造之书 / 杨锟' : '项目手记';
  el.querySelector('h4').textContent = ch.title || '';
  if (ch.icon?.cloneNode) {
    const titleIcon = ch.icon.cloneNode(false);
    titleIcon.className = 'crisp-title-icon';
    titleIcon.alt = '';
    el.querySelector('h4').prepend(titleIcon);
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
  } else {
    const emblem = document.createElement('div');
    emblem.className = 'crisp-monogram';
    emblem.setAttribute('aria-hidden', 'true');
    const glyph = ((ch.title || '✦').trim().charAt(0) || '✦').toUpperCase();
    emblem.innerHTML = `<span>${glyph}</span><small>${ch.category || '精选作品'}</small>`;
    visualFrame.append(emblem);
  }

  visualFrame.dataset.imageFrame = '';
  watchImages(visualFrame);

  const actions = el.querySelector('.crisp-actions');
  for (const { label, link, x, y, width, height } of pageActions(ch, visual)) {
    const control = link ? link.cloneNode(false) : document.createElement('button');
    if (!link) {
      control.type = 'button';
      control.dataset.surfaceAction = 'read';
    }
    control.removeAttribute('class');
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
