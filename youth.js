(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const ICONS = {
    telegram: 'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z',
    whatsapp: 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z',
    instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
    gmail: 'M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z'
  };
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
  function viaSystem(appName) {
    if (navigator.share) {
      navigator.share({ text: cur.text, url: pageUrl(), title: 'نقد وهابیت' }).then(closeShare, e => { if (e.name !== 'AbortError') copyText(cur.text + '\n' + pageUrl()); });
      toast('در فهرست باز‌شده «' + appName + '» را انتخاب کن.');
    } else copyText(cur.text + '\n' + pageUrl(), 'متن کپی شد؛ در ' + appName + ' پیست کن.');
  }
  $('s-eitaa').addEventListener('click', () => viaSystem('ایتا'));
  $('s-bale').addEventListener('click', () => viaSystem('بله'));
  $('s-ig').addEventListener('click', () => { download(cur.getCanvas(), cur.name); toast('تصویر دانلود شد. اینستاگرام را باز کن و آن را از گالری گوشی انتخاب کن.'); closeShare(); });
  $('s-dl').addEventListener('click', () => { download(cur.getCanvas(), cur.name); closeShare(); });
  function copyText(txt, msg) {
    const done = () => toast(msg || 'متن کپی شد؛ در برنامه‌ی دلخواه (ایتا، بله و ...) پیست کن.');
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


  // ---------- لوگوها ----------
  function svgIcon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>'; }
  $('s-tg').innerHTML = svgIcon('telegram'); $('s-wa').innerHTML = svgIcon('whatsapp');
  $('s-ig').innerHTML = svgIcon('instagram'); $('s-mail').innerHTML = svgIcon('gmail');
  // ایتا و بله: اگر فایل لوگو در سایت باشد استفاده می‌شود، وگرنه نوشته‌ی کوتاه
  [['s-eitaa', 'logo-eitaa.png', 'ایتا'], ['s-bale', 'logo-bale.png', 'بله']].forEach(a => {
    const el = $(a[0]), img = new Image(); img.alt = a[2];
    img.onload = () => { el.textContent = ''; el.style.background = 'none'; el.style.border = '0'; el.append(img); };
    el.textContent = a[2]; img.src = a[1];
  });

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
