(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const FONT = '"Zen Maru Gothic","Hiragino Sans","Noto Sans JP",sans-serif';
  const COND = '"Oswald","Arial Narrow",sans-serif';
  const ORANGE = '#D4723F', CREAM = '#FBFAEC';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmt = s => s.replaceAll('-', '/');
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const byTime = (a, b) => (a.date + (a.time || '') + a.id).localeCompare(b.date + (b.time || '') + b.id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- 数値だけのstyleを画面サイズ基準(--u)に変換 ---------- */
  $$('[style]').forEach(el => {
    (el.getAttribute('style') || '').split(';').forEach(decl => {
      const [k, v] = decl.split(':').map(s => s && s.trim());
      if (k && v && /^-?\d+(\.\d+)?$/.test(v)) el.style.setProperty(k, `calc(var(--u) * ${v})`);
    });
  });

  /* ---------- assets フォルダの画像を読み込む(無ければ仮シェイプ) ---------- */
  $$('[data-asset]').forEach(el => {
    const file = (window.ASSETS || {})[el.dataset.asset];
    if (!file) return;
    // assets/ フォルダ → 無ければ index.html と同じ階層 の順に探す
    const candidates = ['assets/' + file, file];
    const tryLoad = i => {
      if (i >= candidates.length) return;
      const url = candidates[i];
      const img = new Image();
      img.onload = () => {
        const z = (window.SCALE || {})[el.dataset.asset];
        if (z && z !== 1) el.style.scale = z; // 中心を基準に拡大
        el.classList.add('hasimg');
        el.style.setProperty('--img', `url("${url}")`);
        el.style.backgroundImage = `url("${url}")`;
      };
      img.onerror = () => tryLoad(i + 1);
      img.src = url;
    };
    tryLoad(0);
  });

  /* ---------- IndexedDB (items=素材 / chars=キャラクター) ---------- */
  const dbp = new Promise((res, rej) => {
    const r = indexedDB.open('texturebox', 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('chars')) db.createObjectStore('chars', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (store, mode, fn) => {
    const db = await dbp;
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const out = fn(t.objectStore(store));
      t.oncomplete = () => res(out && out.result);
      t.onerror = () => rej(t.error);
    });
  };
  const getAll = s => tx(s, 'readonly', st => st.getAll());
  const put = (s, o) => tx(s, 'readwrite', st => st.put(o));
  const del = (s, id) => tx(s, 'readwrite', st => st.delete(id));

  /* ---------- 画面遷移 ---------- */
  const show = id => {
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
    $('#detail').hidden = true;
    if (id === 'box') renderBox();
    if (id === 'calendar') renderCalendar();
    if (id === 'album') initRange('al');
    if (id === 'sheet') initRange('sh');
    if (id === 'chars') renderChars();
  };
  const on = (sel, fn) => { $(sel).onclick = fn; };
  on('#goFind', () => show('shoot'));
  on('#goBox', () => show('box'));
  on('#shootBack', () => show('home'));
  on('#cropBack', () => show('shoot'));
  on('#titleBack', () => show('home'));
  on('#goCal', () => show('calendar'));
  on('#calBack', () => show('box'));
  on('#goHub', () => show('hub'));
  on('#hubBack', () => show('box'));
  on('#goAlbum', () => show('album'));
  on('#goSheet', () => show('sheet'));
  on('#goChars', () => show('chars'));
  ['album', 'sheet', 'chars'].forEach(n => on(`#${n}Back`, () => show('hub')));

  /* ---------- 日付 ---------- */
  $('#dateOut').textContent = fmt(ymd(new Date()));

  /* ---------- 撮影 / 選択 ---------- */
  const camArea = $('#camArea');
  const openCam = () => $('#fileCam').click();
  camArea.onclick = openCam;
  on('#shutter', openCam);
  on('#pickBtn', () => $('#fileLib').click());
  const onFile = e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) loadForCrop(f);
  };
  $('#fileCam').onchange = onFile;
  $('#fileLib').onchange = onFile;

  /* ---------- 形状ジェネレータ(0〜1に正規化) ---------- */
  function randomPoly() {
    const n = 7 + Math.floor(Math.random() * 4);
    const rot = Math.random() * Math.PI * 2;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2 + (Math.random() - .5) * 0.35;
      const r = 0.58 + Math.random() * 0.42;
      pts.push([0.5 + Math.cos(a) * r * 0.5, 0.5 + Math.sin(a) * r * 0.5]);
    }
    return pts;
  }
  const SHAPES = {
    rand: randomPoly,
    circle: () => Array.from({ length: 64 }, (_, i) => { const a = i / 64 * Math.PI * 2; return [.5 + Math.cos(a) * .5, .5 + Math.sin(a) * .5]; }),
    star: () => { const n = 10, p = []; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i / (n * 2) * Math.PI * 2, r = i % 2 ? .27 : .5; p.push([.5 + Math.cos(a) * r, .5 + Math.sin(a) * r]); } return p; },
    drop: () => Array.from({ length: 64 }, (_, i) => { const t = i / 64 * Math.PI * 2; const u = Math.sin(t) * Math.sin(t / 2); return [.5 + u * .55, (1 - Math.cos(t)) / 2]; }),
    square: () => [[0, 0], [1, 0], [1, 1], [0, 1]]
  };
  const iconPoly = k => `<svg viewBox="0 0 100 100"><polygon fill="currentColor" points="${SHAPES[k]().map(p => `${(p[0] * 90 + 5).toFixed(1)},${(p[1] * 90 + 5).toFixed(1)}`).join(' ')}"/></svg>`;
  const CHIPS = [
    ['free', '<svg viewBox="0 0 100 100"><path d="M10 70 C20 15,42 95,55 45 S85 12,90 62" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/></svg>', 'なぞる'],
    ['rand', iconPoly('rand'), 'ランダム'],
    ['circle', iconPoly('circle'), 'まる'],
    ['star', iconPoly('star'), 'ほし'],
    ['drop', iconPoly('drop'), 'しずく'],
    ['square', iconPoly('square'), 'しかく']
  ];
  const chipBox = $('#shapes');
  CHIPS.forEach(([k, svg, label]) => {
    const b = document.createElement('button');
    b.dataset.k = k; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = svg;
    b.onclick = () => setMode(k);
    chipBox.appendChild(b);
  });

  /* パスを描く(smooth=true で中点スプライン) */
  function tracePath(ctx, pts, smooth) {
    ctx.beginPath();
    if (!smooth) {
      pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      return;
    }
    const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const m0 = mid(pts[n - 1], pts[0]);
    ctx.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) {
      const p = pts[i], m = mid(p, pts[(i + 1) % n]);
      ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
    }
    ctx.closePath();
  }

  /* ---------- 切り抜き ---------- */
  const area = $('#cropArea'), img = $('#cropImg'), frame = $('#frame'), handle = $('#handle');
  const lassoCv = $('#lasso'), hint = $('#cropHint'), fpoly = $('#fpoly');
  let g = null; // {scale, offX, offY, dw, dh}
  let fr = { x: 0, y: 0, s: 0 };
  let mode = 'rand', rpts = randomPoly(), lasso = [], lassoDone = false, drawing = false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  function setMode(m) {
    mode = m;
    if (m === 'rand') rpts = randomPoly();
    lasso = []; lassoDone = false; drawing = false;
    $$('button', chipBox).forEach(b => b.classList.toggle('on', b.dataset.k === m));
    frame.style.display = (m !== 'free' && g) ? 'block' : 'none';
    lassoCv.style.pointerEvents = m === 'free' ? 'auto' : 'none';
    if (m !== 'free') fpoly.setAttribute('points', (m === 'rand' ? rpts : SHAPES[m]()).map(p => `${p[0] * 100},${p[1] * 100}`).join(' '));
    drawLasso();
  }
  const curPts = () => mode === 'rand' ? rpts : SHAPES[mode]();

  function loadForCrop(file) {
    const url = URL.createObjectURL(file);
    img.onload = () => {
      show('crop');
      $('#dateOut').textContent = fmt(ymd(new Date()));
      $('#noticeIn').value = '';
      requestAnimationFrame(initCrop);
    };
    img.src = url;
  }

  function initCrop() {
    const aw = area.clientWidth, ah = area.clientHeight;
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const scale = Math.min(aw / nw, ah / nh);
    g = { scale, dw: nw * scale, dh: nh * scale, offX: (aw - nw * scale) / 2, offY: (ah - nh * scale) / 2 };
    const s = Math.min(g.dw, g.dh) * 0.6;
    fr = { x: g.offX + (g.dw - s) / 2, y: g.offY + (g.dh - s) / 2, s };
    lassoCv.width = aw * dpr; lassoCv.height = ah * dpr;
    drawFrame();
    setMode('rand');
  }
  function drawFrame() {
    frame.style.left = fr.x + 'px'; frame.style.top = fr.y + 'px';
    frame.style.width = fr.s + 'px'; frame.style.height = fr.s + 'px';
  }
  function drag(el, onMove) {
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      let lx = e.clientX, ly = e.clientY;
      const mv = ev => { onMove(ev.clientX - lx, ev.clientY - ly); lx = ev.clientX; ly = ev.clientY; drawFrame(); };
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
  }
  drag(frame, (dx, dy) => {
    fr.x = clamp(fr.x + dx, g.offX, g.offX + g.dw - fr.s);
    fr.y = clamp(fr.y + dy, g.offY, g.offY + g.dh - fr.s);
  });
  drag(handle, (dx, dy) => {
    const d = (dx + dy) / 2;
    const max = Math.min(g.offX + g.dw - fr.x, g.offY + g.dh - fr.y);
    fr.s = clamp(fr.s + d, 40, max);
  });

  /* なぞり(自由な形) */
  function drawLasso() {
    const c = lassoCv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, lassoCv.width, lassoCv.height);
    hint.style.display = (mode === 'free' && g && !lasso.length) ? 'block' : 'none';
    if (mode !== 'free' || lasso.length < 2) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineWidth = 2.2; c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = ORANGE; c.fillStyle = 'rgba(255,255,255,.18)';
    if (lassoDone) { tracePath(c, lasso, true); c.fill(); c.stroke(); }
    else {
      c.beginPath(); lasso.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
      c.setLineDash([4, 5]); c.beginPath(); c.moveTo(lasso.at(-1)[0], lasso.at(-1)[1]); c.lineTo(lasso[0][0], lasso[0][1]); c.stroke(); c.setLineDash([]);
    }
  }
  const lpt = e => { const r = area.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  lassoCv.addEventListener('pointerdown', e => {
    if (mode !== 'free' || !g) return;
    e.preventDefault(); lassoCv.setPointerCapture(e.pointerId);
    drawing = true; lassoDone = false; lasso = [lpt(e)]; drawLasso();
  });
  lassoCv.addEventListener('pointermove', e => {
    if (!drawing) return;
    const p = lpt(e), l = lasso.at(-1);
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 4) { lasso.push(p); drawLasso(); }
  });
  const endLasso = () => {
    if (!drawing) return;
    drawing = false;
    const xs = lasso.map(p => p[0]), ys = lasso.map(p => p[1]);
    const big = lasso.length >= 8 && Math.max(...xs) - Math.min(...xs) > 24 && Math.max(...ys) - Math.min(...ys) > 24;
    if (big) lassoDone = true; else lasso = [];
    drawLasso();
  };
  lassoCv.addEventListener('pointerup', endLasso);
  lassoCv.addEventListener('pointercancel', endLasso);

  on('#saveBtn', async () => {
    if (!g) return;
    let pts, smooth = false; // area座標のパス
    if (mode === 'free') {
      if (!lassoDone) {
        hint.textContent = '先に指でぐるっと囲んでね';
        hint.style.display = 'block';
        setTimeout(() => { hint.textContent = '指でなぞって切り抜こう'; drawLasso(); }, 1600);
        return;
      }
      pts = lasso; smooth = true;
    } else {
      pts = curPts().map(([x, y]) => [fr.x + x * fr.s, fr.y + y * fr.s]);
    }
    // 画像範囲との共通部分
    let x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0]));
    let y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
    x0 = Math.max(x0, g.offX); y0 = Math.max(y0, g.offY);
    x1 = Math.min(x1, g.offX + g.dw); y1 = Math.min(y1, g.offY + g.dh);
    const bw = x1 - x0, bh = y1 - y0;
    if (bw < 8 || bh < 8) return;
    const f = Math.min(480 / Math.max(bw, bh), 1 / g.scale);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bw * f)); c.height = Math.max(1, Math.round(bh * f));
    const ctx = c.getContext('2d');
    ctx.setTransform(f, 0, 0, f, -x0 * f, -y0 * f);
    tracePath(ctx, pts, smooth);
    ctx.clip();
    ctx.drawImage(img, g.offX, g.offY, g.dw, g.dh);

    // 元画像(アルバム用)も保存
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const oc = document.createElement('canvas');
    oc.width = Math.round(img.naturalWidth * k); oc.height = Math.round(img.naturalHeight * k);
    oc.getContext('2d').drawImage(img, 0, 0, oc.width, oc.height);

    const now = new Date();
    await put('items', {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      img: c.toDataURL('image/png'),
      orig: oc.toDataURL('image/jpeg', 0.85),
      shape: mode,
      notice: $('#noticeIn').value.trim(),
      date: ymd(now),
      time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
      size: 74 + Math.round(Math.random() * 42),
      rot: Math.round((Math.random() - .5) * 50)
    });
    g = null;
    show('box');
  });

  /* ---------- Texture Box ---------- */
  async function renderBox() {
    const items = (await getAll('items')).sort((a, b) => byTime(b, a));
    const pile = $('#pile');
    pile.innerHTML = '';
    $('#empty').style.display = items.length ? 'none' : 'block';
    items.forEach(it => {
      const b = document.createElement('button');
      b.className = 'tex';
      b.style.width = b.style.height = `calc(var(--u) * ${it.size})`;
      b.style.setProperty('--r', it.rot + 'deg');
      b.style.animationDelay = Math.random() * 0.25 + 's';
      b.innerHTML = `<img src="${it.img}" alt="">`;
      b.onclick = () => openDetailX('item', it);
      pile.appendChild(b);
    });
    const last = items[0];
    $('#lNotice').textContent = last ? (last.notice || '—') : '—';
    $('#lDate').textContent = last ? fmt(last.date) : '—';
  }

  /* ---------- 詳細 ---------- */
  let current = null; // {type:'item'|'char', obj}
  function openDetailX(type, obj) {
    current = { type, obj };
    $('#dImg').src = obj.img;
    if (type === 'item') {
      $('#dL1').textContent = 'notice:';
      $('#dNotice').textContent = obj.notice || '(コメントなし)';
      $('#dDate').textContent = `${fmt(obj.date)}  ${obj.time || ''}`;
    } else {
      $('#dL1').textContent = 'name:';
      $('#dNotice').textContent = `${obj.name}\n${obj.traits.join(' ・ ')}`;
      $('#dDate').textContent = fmt(obj.date);
    }
    $('#detail').hidden = false;
  }
  on('#dClose', () => { $('#detail').hidden = true; });
  $('#detail').onclick = e => { if (e.target.id === 'detail') $('#detail').hidden = true; };
  on('#dDel', async () => {
    if (!current || !confirm('これを削除しますか?')) return;
    await del(current.type === 'item' ? 'items' : 'chars', current.obj.id);
    $('#detail').hidden = true;
    const active = $('.screen.active').id;
    if (active === 'box') renderBox(); else if (active === 'calendar') renderCalendar(); else if (active === 'chars') renderChars();
  });
  on('#dDl', () => { if (current) downloadURL(current.obj.img, `${current.type}-${current.obj.id}.png`); });

  /* ---------- ダウンロード ---------- */
  function downloadURL(url, name) {
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function downloadCanvas(cv, name) {
    cv.toBlob(b => {
      const u = URL.createObjectURL(b);
      downloadURL(u, name);
      setTimeout(() => URL.revokeObjectURL(u), 3000);
    }, 'image/png');
  }

  /* ---------- カレンダー ---------- */
  async function renderCalendar() {
    const items = await getAll('items');
    const byDate = {};
    items.forEach(it => { (byDate[it.date] ||= []).push(it); });
    const today = new Date();
    const months = new Set();
    for (let d = -1; d <= 1; d++) {
      const m = new Date(today.getFullYear(), today.getMonth() + d, 1);
      months.add(`${m.getFullYear()}-${m.getMonth()}`);
    }
    items.forEach(it => { const [y, m] = it.date.split('-'); months.add(`${+y}-${+m - 1}`); });
    const list = [...months].map(s => s.split('-').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const body = $('#calBody');
    body.innerHTML = '';
    list.forEach(([y, m]) => {
      const wrap = document.createElement('div');
      wrap.className = 'month';
      wrap.dataset.cur = (y === today.getFullYear() && m === today.getMonth()) ? '1' : '';
      let html = `<h3>${y}年${m + 1}月</h3><div class="grid">` +
        ['日', '月', '火', '水', '木', '金', '土'].map(d => `<div class="dow">${d}</div>`).join('');
      const first = new Date(y, m, 1).getDay();
      const days = new Date(y, m + 1, 0).getDate();
      for (let i = 0; i < first; i++) html += '<div></div>';
      for (let d = 1; d <= days; d++) {
        const key = `${y}-${pad(m + 1)}-${pad(d)}`;
        const hit = byDate[key];
        const isToday = key === ymd(today);
        if (hit) html += `<button class="d has" data-k="${key}" style="background-image:url(${hit[hit.length - 1].img});background-color:#a99">${d}</button>`;
        else html += `<div class="d${isToday ? ' today' : ''}">${d}</div>`;
      }
      wrap.innerHTML = html + '</div>';
      body.appendChild(wrap);
    });
    $$('.d.has', body).forEach(b => {
      b.onclick = () => {
        const arr = byDate[b.dataset.k];
        openDetailX('item', arr[arr.length - 1]);
      };
    });
    const cur = $('.month[data-cur="1"]', body);
    if (cur) body.scrollTop = cur.offsetTop - 60;
  }

  /* =====================================================================
     期間選択(アルバム / シール共通)
     ===================================================================== */
  const dayAdd = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  async function initRange(p) {
    const f = $(`#${p}From`), t = $(`#${p}To`);
    if (f.value && t.value) return;
    const items = await getAll('items');
    const last = items.length ? items.map(i => i.date).sort().at(-1) : ymd(new Date());
    t.value = last; f.value = dayAdd(last, -6);
  }
  [['al', '#alAll'], ['sh', '#shAll']].forEach(([p, sel]) => on(sel, async () => {
    const items = await getAll('items');
    if (!items.length) return;
    const ds = items.map(i => i.date).sort();
    $(`#${p}From`).value = ds[0]; $(`#${p}To`).value = ds.at(-1);
  }));
  async function itemsInRange(p) {
    let from = $(`#${p}From`).value, to = $(`#${p}To`).value;
    if (from > to) [from, to] = [to, from];
    const items = (await getAll('items')).filter(i => i.date >= from && i.date <= to).sort(byTime);
    return { items, from, to };
  }
  async function fontsReady() {
    try {
      await Promise.race([
        Promise.all([document.fonts.load(`400 20px "Zen Maru Gothic"`), document.fonts.load(`300 20px Oswald`), document.fonts.load(`500 20px "Zen Maru Gothic"`)]),
        sleep(2500)
      ]);
    } catch (e) { /* フォントなしでも続行 */ }
  }

  /* ギザギザ枠 */
  function jaggedPts(w, h, step = 15, j = 5) {
    const p = [], J = () => rnd(-j, j);
    for (let x = 0; x < w; x += step) p.push([x + J(), J()]);
    for (let y = 0; y < h; y += step) p.push([w + J(), y + J()]);
    for (let x = w; x > 0; x -= step) p.push([x + J(), h + J()]);
    for (let y = h; y > 0; y -= step) p.push([J(), y + J()]);
    return p;
  }
  const jaggedSVG = (w, h) => `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polygon points="${jaggedPts(w, h, 12, 3).map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="#FBFAEC" stroke="${ORANGE}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;

  /* =====================================================================
     1. アーカイブアルバム
     ===================================================================== */
  function wrapText(ctx, text, maxW, maxLines) {
    const lines = []; let cur = '';
    for (const ch of text.replace(/\n/g, ' ')) {
      if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; if (lines.length === maxLines) break; } else cur += ch;
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    return lines.slice(0, maxLines);
  }

  async function drawSpread(a, b, page) {
    const W = 1280, H = 900;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = CREAM; x.fillRect(0, 0, W, H);
    x.strokeStyle = ORANGE; x.fillStyle = ORANGE; x.lineWidth = 3; x.lineJoin = 'round'; x.lineCap = 'round';

    // タイトル(ギザギザ枠)
    x.beginPath();
    jaggedPts(312, 64, 16, 5).forEach(([px, py], i) => i ? x.lineTo(34 + px, 34 + py) : x.moveTo(34 + px, 34 + py));
    x.closePath(); x.stroke();
    x.font = `400 34px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('Texture Archive', 190, 68);

    // 中央のうねり線
    x.beginPath();
    for (let y = 115; y <= 815; y += 4) { const px = 660 + Math.sin((y - 115) / 34) * 5; y === 115 ? x.moveTo(px, y) : x.lineTo(px, y); }
    x.stroke();

    const half = async (it, side) => {
      if (!it) return;
      const [photo, cut] = await Promise.all([loadImg(it.orig || it.img), loadImg(it.img)]);
      const k = Math.min(330 / photo.width, 440 / photo.height);
      const pw = photo.width * k, ph = photo.height * k;
      const px = side === 0 ? 50 : 1200 - pw;
      const py = side === 0 ? 148 : 740 - ph;
      x.drawImage(photo, px, py, pw, ph);
      const cs = clamp(150 + (it.size || 90) * 1.0, 190, 262);
      const ck = cs / Math.max(cut.width, cut.height), cw = cut.width * ck, ch = cut.height * ck;
      const cx = side === 0 ? px + pw - 40 : px + 20 - cw / 2;
      const cy = side === 0 ? py + ph - 30 - ch / 2 : py + 30 - ch;
      x.drawImage(cut, cx, cy, cw, ch);

      // notice / date
      const lx = side === 0 ? 101 : 779, tx = side === 0 ? 123 : 801;
      x.fillStyle = ORANGE; x.textBaseline = 'alphabetic';
      x.font = `400 17px ${FONT}`;
      try { x.letterSpacing = '1.5px'; } catch (e) { /* 未対応ブラウザは無視 */ }
      const lines = wrapText(x, it.notice || '', 470, 3);
      x.textAlign = 'right'; x.fillText('notice:', lx, 812);
      x.textAlign = 'left'; lines.forEach((l, i) => x.fillText(l, tx, 812 + i * 24));
      const dy = 843 + Math.max(0, lines.length - 1) * 24;
      x.textAlign = 'right'; x.fillText('date:', lx, dy);
      x.textAlign = 'left'; x.fillText(fmt(it.date), tx, dy);
      try { x.letterSpacing = '0px'; } catch (e) { /* noop */ }
    };
    await half(a, 0);
    await half(b, 1);
    x.textAlign = 'center'; x.font = `300 16px ${COND}`; x.fillStyle = ORANGE;
    x.fillText(String(page + 1), W / 2, 880);
    return c;
  }

  on('#alGo', async () => {
    const out = $('#alOut'), btn = $('#alGo');
    out.innerHTML = ''; $('#alTools').hidden = true;
    const { items, from, to } = await itemsInRange('al');
    if (!items.length) { out.innerHTML = '<p class="note">この期間のテクスチャーはまだないよ</p>'; return; }
    btn.disabled = true; btn.textContent = 'つくっています…';
    try {
      await fontsReady();
      for (let i = 0; i < items.length; i += 2) {
        const cv = await drawSpread(items[i], items[i + 1], i / 2);
        const wrap = document.createElement('div'); wrap.className = 'outCard';
        wrap.appendChild(cv);
        const sv = document.createElement('button'); sv.className = 'btn small'; sv.textContent = `このページをほぞん (${i / 2 + 1})`;
        sv.onclick = () => downloadCanvas(cv, `album_${from}_${to}_${i / 2 + 1}.png`);
        wrap.appendChild(sv);
        out.appendChild(wrap);
      }
      $('#alTools').hidden = false;
    } catch (e) {
      out.innerHTML = '<p class="note">うまく作れませんでした。もう一度ためしてね。</p>';
    }
    btn.disabled = false; btn.textContent = 'アルバムをつくる';
  });
  on('#alSaveAll', async () => {
    const { from, to } = { from: $('#alFrom').value, to: $('#alTo').value };
    const cvs = $$('#alOut canvas');
    for (let i = 0; i < cvs.length; i++) { downloadCanvas(cvs[i], `album_${from}_${to}_${i + 1}.png`); await sleep(500); }
  });

  /* =====================================================================
     2. シールシート(A4 / 150dpi)
     ===================================================================== */
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const mmdd = s => s.slice(5).replace('-', '');
  let lastSheet = null;

  function outlined(im, w, h, color, r) {
    const t = document.createElement('canvas'); t.width = Math.ceil(w); t.height = Math.ceil(h);
    const tc = t.getContext('2d'); tc.drawImage(im, 0, 0, w, h);
    tc.globalCompositeOperation = 'source-in'; tc.fillStyle = color; tc.fillRect(0, 0, w, h);
    const o = document.createElement('canvas'); o.width = Math.ceil(w + r * 2); o.height = Math.ceil(h + r * 2);
    const oc = o.getContext('2d');
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; oc.drawImage(t, r + Math.cos(a) * r, r + Math.sin(a) * r); }
    return o;
  }

  function layoutSheet(objs, B, AX, AY, AW, AH) {
    const placed = [];
    for (const o of objs) {
      const s = B * o.f, k = s / Math.max(o.im.width, o.im.height);
      const w = o.im.width * k, h = o.im.height * k, fw = w + 74, fh = h + 26;
      if (fw > AW || fh > AH) return null;
      let ok = false;
      for (let t = 0; t < 700 && !ok; t++) {
        const px = AX + Math.random() * (AW - fw), py = AY + Math.random() * (AH - fh);
        if (!placed.some(p => px < p.x + p.fw + 8 && px + fw + 8 > p.x && py < p.y + p.fh + 8 && py + fh + 8 > p.y)) {
          placed.push({ o, x: px, y: py, w, h, fw, fh }); ok = true;
        }
      }
      if (!ok) return null;
    }
    return placed;
  }

  async function drawSheet(items, from, to, opt) {
    const W = 1240, H = 1754;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = opt.paper === 'white' ? '#fff' : CREAM; x.fillRect(0, 0, W, H);
    x.fillStyle = ORANGE; x.strokeStyle = ORANGE; x.lineWidth = 3; x.lineCap = 'round';

    // ヘッダー
    const month = MONTHS[new Date(from + 'T00:00:00').getMonth()];
    const range = `${mmdd(from)}–${mmdd(to)}`;
    x.textBaseline = 'middle';
    x.font = `400 44px ${FONT}`; x.textAlign = 'left'; x.fillText(month, 70, 100);
    const mw = x.measureText(month).width;
    x.font = `400 36px ${FONT}`; x.textAlign = 'right'; x.fillText(range, W - 70, 100);
    const rw = x.measureText(range).width;
    x.beginPath();
    const lx0 = 70 + mw + 36, lx1 = W - 70 - rw - 36;
    for (let px = lx0; px <= lx1; px += 5) { const py = 102 + Math.sin(px / 55) * 4; px === lx0 ? x.moveTo(px, py) : x.lineTo(px, py); }
    x.stroke();
    x.font = `400 22px ${FONT}`; x.textAlign = 'right'; x.fillText('Finds Archive', W - 60, H - 56);

    // 素材をならべる
    const objs = await Promise.all(items.map(async it => ({ it, im: await loadImg(it.img), f: rnd(.78, 1.18) })));
    objs.sort((a, b) => b.f - a.f);
    const AX = 70, AY = 190, AW = W - 140, AH = H - 190 - 120;
    const sum = objs.reduce((a, o) => a + o.f * o.f, 0);
    let B = Math.min(430, Math.sqrt(0.30 * AW * AH / sum)), placed = null;
    for (let i = 0; i < 40 && !placed; i++, B *= .93) placed = layoutSheet(objs, B, AX, AY, AW, AH);
    if (!placed) throw new Error('layout');
    placed.sort(() => Math.random() - .5);
    for (const p of placed) {
      if (opt.cut) {
        const ol = outlined(p.o.im, p.w, p.h, ORANGE, 3.5);
        x.drawImage(ol, p.x - 3.5, p.y - 3.5);
      }
      x.drawImage(p.o.im, p.x, p.y, p.w, p.h);
      x.fillStyle = ORANGE; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      x.font = `400 32px ${FONT}`;
      x.fillText(String(+p.o.it.date.slice(8)), p.x + p.w + 14, p.y + p.h + 4);
    }
    return c;
  }

  async function buildSheet() {
    const out = $('#shOut'), btn = $('#shGo');
    out.innerHTML = ''; $('#shTools').hidden = true;
    const { items, from, to } = await itemsInRange('sh');
    if (!items.length) { out.innerHTML = '<p class="note">この期間のテクスチャーはまだないよ</p>'; return; }
    btn.disabled = true; btn.textContent = 'ならべています…';
    try {
      await fontsReady();
      const cv = await drawSheet(items, from, to, { cut: $('#shCut').checked, paper: $('#shPaper').value });
      out.appendChild(cv);
      lastSheet = { cv, from, to };
      $('#shTools').hidden = false;
    } catch (e) {
      out.innerHTML = '<p class="note">うまく並べられませんでした。期間をしぼってためしてね。</p>';
    }
    btn.disabled = false; btn.textContent = 'ならべる';
  }
  on('#shGo', buildSheet);
  on('#shShuffle', buildSheet);
  on('#shDl', () => { if (lastSheet) downloadCanvas(lastSheet.cv, `sticker-sheet_${lastSheet.from}_${lastSheet.to}.png`); });

  /* =====================================================================
     3. 傾向分析 → キャラクター生成
     ===================================================================== */
  const FAM = ['あか', 'オレンジ', 'きいろ', 'みどり', 'あお', 'むらさき', 'はいいろ'];
  const FAM_HEX = ['#D8503F', '#E88A3C', '#E8C93C', '#6FB35A', '#5A8FD8', '#9A6CC8', '#B5B2AD'];
  const famIdx = m => { if (m.s < .14) return 6; const h = m.h; if (h < 15 || h >= 340) return 0; if (h < 45) return 1; if (h < 70) return 2; if (h < 170) return 3; if (h < 260) return 4; return 5; };
  const THEMES = {
    water: { label: '水', words: ['水', '滴', '雨', '波', '海', '川', '湖', 'しずく', '濡', 'ぬれ'] },
    light: { label: '光', words: ['光', '輝', 'きら', 'キラ', '太陽', '陽', 'ひかり', '眩', 'まぶ', '反射'] },
    rough: { label: 'ざらざら', words: ['ざら', 'ごつ', 'でこ', '凸', '砂', '石', '岩', 'ぼこ', '粗'] },
    soft: { label: 'ふわふわ', words: ['ふわ', 'もこ', 'やわ', '柔', 'ふか', 'ふさ', '毛', '布', 'あみ', '網'] },
    smooth: { label: 'つるつる', words: ['つる', 'すべ', 'ぴか', 'なめ', 'ガラス', '硝子', '金属', 'アルミ', 'ぬる'] },
    nature: { label: 'しぜん', words: ['葉', '木', '草', '花', '空', '雲', '森', '土', '苔', '緑'] },
    warm: { label: 'あたたかい', words: ['暖', 'あった', '温', '夕', 'ぽか', 'オレンジ'] },
    cold: { label: 'つめたい', words: ['冷', '寒', '氷', '雪', 'つめた', '青'] }
  };
  const PRE = {
    water: ['ぷるる', 'しずく', 'ぽちゃ'], light: ['きらり', 'ぴかる', 'ちかち'], rough: ['ざらざ', 'ごろご', 'ぼこぼ'],
    soft: ['ふわふ', 'もこも', 'やわや'], smooth: ['つるる', 'すべす', 'なめな'], nature: ['もりも', 'はっぱ', 'そらそ'],
    warm: ['ぽかぽ', 'ほかほ'], cold: ['ひやひ', 'しんし']
  };
  const SUF = ['ん', 'ぽん', 'すけ', 'たろ', 'り', 'っち', 'ぴ', 'もん', 'ぽよ'];

  /* 1素材の色・きめを測る */
  async function metrics(it) {
    if (it.m) return it.m;
    const im = await loadImg(it.img), S = 40;
    const c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, S, S);
    const d = x.getImageData(0, 0, S, S).data, lum = new Float32Array(S * S).fill(-1);
    let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < S * S; i++) {
      if (d[i * 4 + 3] > 128) { r += d[i * 4]; gg += d[i * 4 + 1]; b += d[i * 4 + 2]; lum[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]; n++; }
    }
    n = n || 1; r /= n; gg /= n; b /= n;
    const mx = Math.max(r, gg, b) / 255, mn = Math.min(r, gg, b) / 255, l = (mx + mn) / 2, dl = mx - mn;
    let h = 0, s = 0;
    if (dl > 0) {
      s = dl / (1 - Math.abs(2 * l - 1));
      if (mx === r / 255) h = ((gg - b) / 255 / dl) % 6; else if (mx === gg / 255) h = (b - r) / 255 / dl + 2; else h = (r - gg) / 255 / dl + 4;
      h = (h * 60 + 360) % 360;
    }
    let diff = 0, dc = 0;
    for (let yy = 0; yy < S - 1; yy++) for (let xx = 0; xx < S - 1; xx++) {
      const i = yy * S + xx;
      if (lum[i] >= 0 && lum[i + 1] >= 0) { diff += Math.abs(lum[i] - lum[i + 1]); dc++; }
      if (lum[i] >= 0 && lum[i + S] >= 0) { diff += Math.abs(lum[i] - lum[i + S]); dc++; }
    }
    const m = { h, s: clamp(s, 0, 1), l, r: clamp((dc ? diff / dc : 0) / 30, 0, 1), rgb: [r, gg, b] };
    it.m = m; put('items', it);
    return m;
  }

  async function analyze(items) {
    const ms = await Promise.all(items.map(metrics));
    const avg = k => ms.reduce((a, m) => a + m[k], 0) / ms.length;
    const fam = new Array(7).fill(0);
    ms.forEach(m => fam[famIdx(m)]++);
    const text = items.map(i => i.notice || '').join(' ');
    const themes = {};
    for (const [k, t] of Object.entries(THEMES)) themes[k] = t.words.reduce((a, w) => a + (text.split(w).length - 1), 0);
    return { n: items.length, ms, l: avg('l'), s: avg('s'), r: avg('r'), fam, themes };
  }
  const roughWord = r => r < .12 ? 'つるつる' : r < .3 ? 'さらさら' : 'ざらざら';
  const lightWord = l => l < .35 ? 'くらめ' : l < .62 ? 'ふつう' : 'あかるめ';

  function tendencyHTML(st) {
    if (!st.n) return '<h4>いまの傾向</h4>まだ素材がないよ。テクスチャーを集めよう。';
    const fams = st.fam.map((v, i) => [v, i]).filter(a => a[0]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    const chips = fams.map(([v, i]) => `<span class="chip"><i style="background:${FAM_HEX[i]}"></i>${FAM[i]} ${Math.round(v / st.n * 100)}%</span>`).join('');
    const th = Object.entries(st.themes).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const words = th.length ? th.map(([k, v]) => `<span class="chip">${THEMES[k].label} ×${v}</span>`).join('') : '<span class="chip">コメントを書くと言葉も分析するよ</span>';
    return `<h4>いまの傾向(${st.n}こ)</h4>
      <div class="chips">${chips}</div>
      <div class="chips" style="margin-top:6px"><span class="chip">明るさ:${lightWord(st.l)}</span><span class="chip">きめ:${roughWord(st.r)}</span></div>
      <div class="chips" style="margin-top:6px">${words}</div>`;
  }

  /* 角のある丸っこい体(中点スプライン) */
  function bodyPts(cx, cy, R, n, inner, rot) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = rot + i * Math.PI / n, out = i % 2 === 0;
      const r = out ? R * rnd(1.02, 1.22) : R * inner * rnd(.85, 1.1);
      pts.push([cx + Math.cos(a) * r * 1.05, cy + Math.sin(a) * r * .95]);
    }
    return pts;
  }
  function blobPts(cx, cy, rx, ry, n = 9) {
    return Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, k = rnd(.8, 1.15); return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]; });
  }
  function trim(cv, margin) {
    const x = cv.getContext('2d'), d = x.getImageData(0, 0, cv.width, cv.height).data;
    let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
    for (let y = 0; y < cv.height; y++) for (let xx = 0; xx < cv.width; xx++) if (d[(y * cv.width + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const w = x1 - x0 + 1 + margin * 2, h = y1 - y0 + 1 + margin * 2;
    const o = document.createElement('canvas'); o.width = w; o.height = h;
    o.getContext('2d').drawImage(cv, margin - x0, margin - y0);
    return o;
  }
  const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
  const pickW = (arr, w) => { const t = w.reduce((a, b) => a + b, 0); let r = Math.random() * t; for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return i; } return arr.length - 1; };

  async function generateChar() {
    const items = (await getAll('items')).sort(byTime);
    const st = await analyze(items);
    const n = items.length;
    // 新しい素材ほど選ばれやすい
    const weights = items.map((_, i) => 1 + (n > 1 ? i / (n - 1) : 0) * 1.5);
    const bi = pickW(items, weights);
    let fi = pickW(items, weights.map((w, i) => i === bi ? 0.0001 : w));
    const body = items[bi], feet = items[fi], bm = st.ms[bi], fm = st.ms[fi];
    const T = st.themes;

    // 傾向 → 形のパラメータ
    const rough = clamp(.5 * st.r + .5 * bm.r + (T.rough > 0 ? .15 : 0), 0, 1);
    const soft = (T.soft || 0) + (T.smooth || 0) * .5;
    const spikes = clamp(Math.round(6 + rough * 4 + rnd(-1.2, 1.2)), 6, 10);
    const inner = clamp(.68 - rough * .14 + soft * .02 + rnd(-.05, .05), .5, .74);

    const W = 640, H = 700, cx = 320, cy = 320, R = 190;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');

    // 体
    const pts = bodyPts(cx, cy, R, spikes, inner, rnd(0, Math.PI * 2));
    x.save();
    tracePath(x, pts, true);
    x.fillStyle = `rgb(${bm.rgb.map(Math.round).join(',')})`; x.fill();
    x.clip();
    const tex = await loadImg(body.img);
    const sc = Math.max(R * 2.8 / tex.width, R * 2.8 / tex.height);
    x.translate(cx, cy); x.rotate(rnd(0, Math.PI * 2)); x.drawImage(tex, -tex.width * sc / 2, -tex.height * sc / 2, tex.width * sc, tex.height * sc);
    x.restore();
    tracePath(x, pts, true);
    x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.08)'; x.stroke();

    // 足(2つ目の素材の色)
    const fh = fm.s < .2 ? 72 : Math.round(fm.h);
    const footCol = hsl(fh, fm.s < .2 ? 70 : 62, 56);
    // 体の下端を実際のピクセルから探して、足をくっつける
    const bd = x.getImageData(0, 0, W, H).data;
    const bottomAt = px => { for (let yy = H - 1; yy > 0; yy--) if (bd[(yy * W + Math.round(px)) * 4 + 3] > 40) return yy; return cy + R; };
    const feetDefs = [cx - R * .3, cx + R * .34].map((fx, i) => {
      const fr_ = rnd(32, 44);
      return [fx, bottomAt(fx) + (i ? rnd(2, 16) : rnd(-4, 6)), fr_];
    });
    feetDefs.forEach(([fx, fy, fr_]) => {
      x.save();
      tracePath(x, blobPts(fx, fy, fr_, fr_ * .85), true);
      x.fillStyle = footCol; x.fill(); x.clip();
      x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 1.5;
      for (let yy = fy - fr_ * 1.2; yy < fy + fr_ * 1.2; yy += 4) { x.beginPath(); x.moveTo(fx - fr_ * 1.3, yy); x.lineTo(fx + fr_ * 1.3, yy); x.stroke(); }
      x.strokeStyle = 'rgba(0,0,0,.1)';
      for (let yy = fy - fr_ * 1.2 + 2; yy < fy + fr_ * 1.2; yy += 4) { x.beginPath(); x.moveTo(fx - fr_ * 1.3, yy); x.lineTo(fx + fr_ * 1.3, yy); x.stroke(); }
      x.restore();
    });

    // 目(体の補色 / 灰色のときはオレンジ)
    const eyeCol = (bm.s < .25 && st.s < .3) ? hsl(40, 95, 57) : hsl(Math.round((bm.h + 180) % 360), 88, 58);
    const eyeStyle = Math.random() < .5 ? 'oval' : 'round';
    const ex = [cx - 46 + rnd(-8, 8), cx + 40 + rnd(-8, 8)], ey = cy - 34 + rnd(-8, 8);
    x.fillStyle = eyeCol;
    ex.forEach((px, i) => { x.beginPath(); if (eyeStyle === 'oval') x.ellipse(px, ey + (i ? 3 : 0), 24, 14, rnd(-.15, .15), 0, Math.PI * 2); else x.arc(px, ey + (i ? 3 : 0), 17, 0, Math.PI * 2); x.fill(); });
    // ほっぺ(やわらかい/光の言葉が多いとき)
    const cheeks = (T.soft + T.light + T.warm) > 0 || Math.random() < .3;
    if (cheeks) { x.fillStyle = 'hsla(340,80%,72%,.5)'; [[cx - 88, cy + 6], [cx + 84, cy + 10]].forEach(([px, py]) => { x.beginPath(); x.ellipse(px, py, 20, 11, 0, 0, Math.PI * 2); x.fill(); }); }

    const out = trim(cv, 24);

    // 名前:いちばん強いテーマ(無ければ きめ から) + 語尾
    const ranked = Object.entries(T).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1]);
    const theme = ranked.length && Math.random() < .8 ? ranked[Math.floor(Math.random() * Math.min(2, ranked.length))][0] : (rough > .3 ? 'rough' : rough < .12 ? 'smooth' : 'soft');
    const name = PRE[theme][Math.floor(Math.random() * PRE[theme].length)] + SUF[Math.floor(Math.random() * SUF.length)];
    const traits = [`${FAM[famIdx(bm)]}いろ`, roughWord(bm.r), `とげ${spikes}`];
    ranked.slice(0, 2).forEach(([k]) => traits.push(`${THEMES[k].label}好き`));

    return {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      img: out.toDataURL('image/png'), name, traits,
      date: ymd(new Date()), srcIds: [body.id, feet.id]
    };
  }

  async function renderChars() {
    const [items, chars] = [await getAll('items'), (await getAll('chars')).sort((a, b) => b.id.localeCompare(a.id))];
    $('#tend').innerHTML = tendencyHTML(items.length ? await analyze(items) : { n: 0 });
    const ok = items.length >= 3;
    $('#genChar').disabled = !ok;
    const msg = $('#charMsg');
    msg.hidden = ok; msg.textContent = 'テクスチャーが3つ以上たまると、キャラクターが生まれるよ。';
    $('#charCount').textContent = `(${chars.length})`;
    const grid = $('#charGrid');
    grid.innerHTML = chars.length ? '' : '<div class="none">まだ出会っていないよ</div>';
    chars.forEach(c => {
      const b = document.createElement('button');
      b.innerHTML = `<img src="${c.img}" alt="${c.name}">`;
      b.onclick = () => openDetailX('char', c);
      grid.appendChild(b);
    });
  }

  on('#genChar', async () => {
    const btn = $('#genChar');
    btn.disabled = true; btn.textContent = 'さがしています…';
    try {
      const ch = await generateChar();
      await put('chars', ch);
      $('#charNew').innerHTML = `<div class="charCard"><span class="finds">${jaggedSVG(92, 34)}<span>Finds!!</span></span><img src="${ch.img}" alt=""><div class="cname">${ch.name}</div><div class="chips">${ch.traits.map(t => `<span class="chip">${t}</span>`).join('')}</div></div>`;
      await renderChars();
    } catch (e) {
      $('#charMsg').hidden = false; $('#charMsg').textContent = 'うまく生まれませんでした。もう一度ためしてね。';
    }
    btn.disabled = false; btn.textContent = 'キャラクターをさがす';
    renderChars().then(() => { $('#genChar').disabled = false; });
  });
})();