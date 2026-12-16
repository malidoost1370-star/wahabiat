(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const TEXT_FONT = 'Amiri, "Noto Naskh Arabic", Tahoma, serif';
  const UI_FONT = '"Noto Kufi Arabic", Tahoma, sans-serif';

  // ---------- قالب‌ها ----------
  const THEMES = {
    gold: {
      accent: '#c9a24b', text: '#efece6', soft: 'rgba(201,162,75,.16)',
      bg(c, W, H) { const g = c.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, H * 0.8); g.addColorStop(0, '#1d1809'); g.addColorStop(1, '#060606'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    },
    night: {
      accent: '#f4ae70', text: '#ffffff', soft: 'rgba(244,174,112,.16)',
      bg(c, W, H) { const g = c.createLinearGradient(0, 0, W * 0.3, H); g.addColorStop(0, '#0f1d44'); g.addColorStop(0.6, '#2d2759'); g.addColorStop(1, '#5a3a5e'); c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.fillStyle = 'rgba(255,255,255,.55)'; let s = 7; for (let i = 0; i < 70; i++) { s = (s * 9301 + 49297) % 233280; const x = s / 233280 * W; s = (s * 9301 + 49297) % 233280; const y = s / 233280 * H * 0.6; c.fillRect(x, y, 2, 2); } }
    },
    paper: {
      accent: '#8a6a1f', text: '#1c1a16', soft: 'rgba(138,106,31,.14)',
      bg(c, W, H) { c.fillStyle = '#f1e6cf'; c.fillRect(0, 0, W, H); let s = 3; for (let i = 0; i < 2600; i++) { s = (s * 9301 + 49297) % 233280; const x = s / 233280 * W; s = (s * 9301 + 49297) % 233280; const y = s / 233280 * H; c.fillStyle = 'rgba(120,90,40,' + (0.03 + (i % 5) * 0.01) + ')'; c.fillRect(x, y, 2, 2); } }
    }
  };

  // ---------- شکستن متن به خط‌ها ----------
  function wrap(c, text, maxW) {
    const words = text.replace(/\s+/g, ' ').trim().split(' '), lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (c.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur); return lines;
  }

  // ---------- رسم کارت ----------
  function drawCard(cv, item, W, H, styleName) {
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), S = W / 1080, th = THEMES[styleName || item.style] || THEMES.gold;
    th.bg(c, W, H);
    c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle';
    // قاب
    c.strokeStyle = th.accent; c.lineWidth = 3 * S; c.strokeRect(54 * S, 54 * S, W - 108 * S, H - 108 * S);
    c.lineWidth = 1.2 * S; c.strokeRect(72 * S, 72 * S, W - 144 * S, H - 144 * S);
    // تزئین بالا: خط - لوزی - خط
    const oy = H * 0.17;
    c.fillStyle = th.accent; c.fillRect(W / 2 - 170 * S, oy - 1 * S, 130 * S, 2.5 * S); c.fillRect(W / 2 + 40 * S, oy - 1 * S, 130 * S, 2.5 * S);
    c.save(); c.translate(W / 2, oy); c.rotate(Math.PI / 4); c.fillRect(-10 * S, -10 * S, 20 * S, 20 * S); c.restore();
    if (item.category) { c.fillStyle = th.accent; c.font = '500 ' + 30 * S + 'px ' + UI_FONT; c.fillText(item.category, W / 2, oy - 52 * S); }
    // متن اصلی با اندازه‌ی خودکار
    const boxW = W - 260 * S, boxH = H * 0.46, text = (item.text || '').trim() || '...';
    let fs = 88 * S, lines = [];
    for (; fs >= 34 * S; fs -= 2 * S) { c.font = '700 ' + fs + 'px ' + TEXT_FONT; lines = wrap(c, text, boxW); if (lines.length * fs * 1.8 <= boxH) break; }
    const lh = fs * 1.8, top = H * 0.5 - (lines.length * lh) / 2 + lh / 2;
    c.fillStyle = th.text; c.font = '700 ' + fs + 'px ' + TEXT_FONT;
    lines.forEach((ln, i) => c.fillText(ln, W / 2, top + i * lh));
    // منبع
    if (item.source) { c.fillStyle = th.accent; c.font = '500 ' + 34 * S + 'px ' + UI_FONT; c.fillText('— ' + item.source, W / 2, H * 0.5 + (lines.length * lh) / 2 + 60 * S); }
    // امضای پایین
    const by = H - 128 * S;
    c.fillStyle = th.soft; c.fillRect(W / 2 - 150 * S, by - 40 * S, 300 * S, 2 * S);
    c.fillStyle = th.accent; c.font = '500 ' + 34 * S + 'px ' + UI_FONT; c.fillText('نقد وهابیت', W / 2, by + 8 * S);
  }

  // ---------- خروجی ----------
  function canvasBlob(cv) { return new Promise(res => cv.toBlob(res, 'image/png')); }
  function download(cv, name) {
    cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
  }
  // ---------- پنجره‌ی اشتراک‌گذاری ----------
  let toastT; function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3800); }
  const pageUrl = () => location.origin + location.pathname;
  let cur = null;   // { getCanvas, text, name }
  function shareText(item) { return '«' + (item.text || '').trim() + '»' + (item.source && item.source !== 'نمونه' ? '\n— ' + item.source : '') + '\n\nنقد وهابیت'; }
  async function makeFile() { const cv = cur.getCanvas(); const blob = await canvasBlob(cv); return new File([blob], cur.name, { type: 'image/png' }); }
  function openShare(getCanvas, item, name) {
    cur = { getCanvas, item, name, text: shareText(item) };
    const url = pageUrl(), enc = encodeURIComponent;
    $('s-tg').href = 'https://t.me/share/url?url=' + enc(url) + '&text=' + enc(cur.text);
    $('s-wa').href = 'https://wa.me/?text=' + enc(cur.text + '\n' + url);
    $('s-mail').href = 'mailto:?subject=' + enc('نقد وهابیت') + '&body=' + enc(cur.text + '\n\n' + url);
    // دکمه‌ی اصلی فقط وقتی که مرورگر ارسال فایل را پشتیبانی کند
    let canFile = false;
    try { const f = new File([new Blob(['x'])], 'a.png', { type: 'image/png' }); canFile = !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { }
    $('s-native').hidden = !canFile;
    $('s-other').hidden = !navigator.share;
    $('s-note').textContent = canFile
      ? 'با دکمه‌ی اول، خودِ تصویر ارسال می‌شود. دکمه‌های تلگرام، واتساپ و ایمیل فقط متن و لینک را می‌فرستند، چون لینک اشتراک‌گذاری نمی‌تواند عکس را همراه ببرد.'
      : 'مرورگر این دستگاه ارسال مستقیم تصویر را پشتیبانی نمی‌کند. تصویر را دانلود کن و در برنامه‌ی دلخواه (تلگرام، اینستاگرام، واتساپ، ایتا، بله، جیمیل) ضمیمه کن. دکمه‌های تلگرام، واتساپ و ایمیل متن و لینک را می‌فرستند.';
    $('sheet-bg').hidden = false;
  }
  function closeShare() { $('sheet-bg').hidden = true; }
  $('s-close').addEventListener('click', closeShare);
  $('sheet-bg').addEventListener('click', e => { if (e.target.id === 'sheet-bg') closeShare(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closeShare(); });
  ['s-tg', 's-wa', 's-mail'].forEach(id => $(id).addEventListener('click', closeShare));
  $('s-native').addEventListener('click', async () => {
    try { const file = await makeFile(); await navigator.share({ files: [file], text: cur.text, title: 'نقد وهابیت' }); closeShare(); }
    catch (e) { if (e.name !== 'AbortError') { download(cur.getCanvas(), cur.name); toast('ارسال مستقیم ممکن نشد؛ تصویر دانلود شد.'); } }
  });
  $('s-other').addEventListener('click', async () => {
    try { await navigator.share({ text: cur.text, url: pageUrl(), title: 'نقد وهابیت' }); closeShare(); } catch (e) { if (e.name !== 'AbortError') { copyText(cur.text + '\n' + pageUrl()); } }
  });
  $('s-ig').addEventListener('click', () => { download(cur.getCanvas(), cur.name); toast('تصویر دانلود شد. اینستاگرام را باز کن و آن را از گالری گوشی انتخاب کن.'); closeShare(); });
  $('s-dl').addEventListener('click', () => { download(cur.getCanvas(), cur.name); closeShare(); });
  function copyText(txt) {
    const done = () => toast('متن کپی شد؛ در برنامه‌ی دلخواه (ایتا، بله و ...) پیست کن.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => toast('کپی ممکن نشد.'));
    else { const ta = document.createElement('textarea'); ta.value = txt; document.body.append(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('کپی ممکن نشد.'); } ta.remove(); }
    closeShare();
  }
  $('s-copy').addEventListener('click', () => copyText(cur.text + '\n' + pageUrl()));

  // ---------- گالری ----------
  let cat = 'همه';
  function renderGallery() {
    const cats = ['همه'].concat(Array.from(new Set(quotes.map(q => q.category).filter(Boolean))));
    const chips = $('chips'); chips.innerHTML = '';
    cats.forEach(k => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (k === cat ? ' on' : ''); b.textContent = k;
      b.addEventListener('click', () => { cat = k; renderGallery(); }); chips.append(b);
    });
    const grid = $('grid'); grid.innerHTML = '';
    const list = quotes.filter(q => cat === 'همه' || q.category === cat);
    if (!list.length) { grid.innerHTML = '<p class="hint2">هنوز موردی در این دسته نیست.</p>'; return; }
    list.forEach((q, i) => {
      const tile = document.createElement('div'); tile.className = 'tile'; tile.style.animationDelay = (i * 0.07) + 's';
      const cv = document.createElement('canvas'); drawCard(cv, q, 540, 675);
      const acts = document.createElement('div'); acts.className = 'acts';
      const d = document.createElement('button'); d.type = 'button'; d.className = 'btn2 fill'; d.textContent = 'دانلود';
      const s = document.createElement('button'); s.type = 'button'; s.className = 'btn2'; s.textContent = 'اشتراک‌گذاری';
      const full = () => { const big = document.createElement('canvas'); drawCard(big, q, 1080, 1350); return big; };
      d.addEventListener('click', () => download(full(), 'naghd-' + (i + 1) + '.png'));
      s.addEventListener('click', () => openShare(full, q, 'naghd-' + (i + 1) + '.png'));
      acts.append(d, s); tile.append(cv, acts); grid.append(tile);
    });
  }

  // ---------- ابزار ساخت ----------
  const mc = $('m-canvas');
  function currentItem() { return { text: $('m-text').value, source: $('m-src').value.trim() }; }
  function size() { return $('m-size').value.split('x').map(Number); }
  function drawMaker() { const [w, h] = size(); drawCard(mc, currentItem(), w, h, $('m-style').value); }
  ['m-text', 'm-src', 'm-style', 'm-size'].forEach(id => $(id).addEventListener('input', drawMaker));
  $('m-dl').addEventListener('click', () => download(mc, 'naghd-quote.png'));
  $('m-share').addEventListener('click', () => openShare(() => mc, currentItem(), 'naghd-quote.png'));

  // ---------- زبانه‌ها ----------
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === b));
    $('gallery').hidden = b.dataset.t !== 'gallery'; $('maker').hidden = b.dataset.t !== 'maker';
    if (b.dataset.t === 'maker') drawMaker();
  }));

  // فونت‌ها باید قبل از رسم آماده باشند
  Promise.all([document.fonts.load('700 40px Amiri', 'نقد'), document.fonts.load('500 30px "Noto Kufi Arabic"', 'نقد')])
    .catch(() => { }).then(() => { renderGallery(); drawMaker(); });
})();
