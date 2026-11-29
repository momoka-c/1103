(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const FONT = '"ZKG EN","Zen Kaku Gothic New","Hiragino Sans",sans-serif'; // 英数字=Bold / 日本語=Medium
  const COND = FONT;
  const ORANGE = '#D4723F', CREAM = '#FBFAEC'; // 書き出し画像(アルバム/シール)の色
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmt = s => s.replaceAll('-', '/');
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const byTime = (a, b) => (a.date + (a.time || '') + a.id).localeCompare(b.date + (b.time || '') + b.id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // 要素が無くてもエラーで止まらないようにする(HTMLから消したボタンがあっても他の機能は動く)
  const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };
  // 例: 25 October 2026(切り抜き画面の日付)
  const todayLong = (d = new Date()) => `${d.getDate()} ${['January','February','March','April','May','June','July','August','September','October','November','December'][d.getMonth()]} ${d.getFullYear()}`;

  /* ---------- 数値だけのstyleを画面サイズ基準(--u)に変換 ---------- */
  const boxes_ = new WeakMap(); // 各スロットの設計上の位置・大きさ(360×693基準)
  $$('[style]').forEach(el => {
    const box = {};
    (el.getAttribute('style') || '').split(';').forEach(decl => {
      const [k, v] = decl.split(':').map(s => s && s.trim());
      if (k && v && /^-?\d+(\.\d+)?$/.test(v)) { el.style.setProperty(k, `calc(var(--u) * ${v})`); box[k] = +v; }
    });
    if (box.width && box.height) boxes_.set(el, box);
  });
  const setBox = (el, l, t, w, h) => {
    el.style.left = `calc(var(--u) * ${l})`; el.style.top = `calc(var(--u) * ${t})`;
    el.style.width = `calc(var(--u) * ${w})`; el.style.height = `calc(var(--u) * ${h})`;
  };

  /* ---------- assets の画像を読み込む(無ければ仮シェイプ) ---------- */
  // 透明でない部分の範囲を調べる(縮小して高速に)
  function opaqueBounds(im) {
    try {
      const nw = im.naturalWidth, nh = im.naturalHeight, k = Math.min(1, 400 / Math.max(nw, nh));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(nw * k)); c.height = Math.max(1, Math.round(nh * k));
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
      for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) {
        if (d[(y * c.width + xx) * 4 + 3] > 10) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) return null;
      const px = Math.ceil(1 / k);
      x0 = Math.max(0, Math.floor(x0 / k) - px); y0 = Math.max(0, Math.floor(y0 / k) - px);
      x1 = Math.min(nw, Math.ceil((x1 + 1) / k) + px); y1 = Math.min(nh, Math.ceil((y1 + 1) / k) + px);
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, nw, nh };
    } catch (e) { return null; } // file:// などで読み取れないときはトリミングしない
  }
  // スロット(枠)の中に、画像の見える部分だけを隙間なく収める
  function fitSlot(el, im) {
    const b = opaqueBounds(im), box = boxes_.get(el);
    if (!b || !box || b.w < 2 || b.h < 2) return;
    const a = b.w / b.h;
    let w = box.width, h = w / a;
    if (h > box.height) { h = box.height; w = h * a; }
    setBox(el, box.left + (box.width - w) / 2, box.top + (box.height - h) / 2, w, h);
    el.style.backgroundSize = `${b.nw / b.w * 100}% ${b.nh / b.h * 100}%`;
    el.style.backgroundPosition = `${b.nw > b.w ? b.x / (b.nw - b.w) * 100 : 0}% ${b.nh > b.h ? b.y / (b.nh - b.h) * 100 : 0}%`;
  }
  const findImage = (file, ok, fail) => {
    // ?v= を付けて、画像を差し替えたときに iPhone が古い画像を使い続けないようにする(config.js の ASSET_VER)
    const v = window.ASSET_VER ? '?v=' + window.ASSET_VER : '';
    const candidates = ['assets/' + file + v, file + v];
    const tryLoad = i => {
      if (i >= candidates.length) { if (fail) fail(); return; }
      const img = new Image();
      img.onload = () => ok(img, candidates[i]);
      img.onerror = () => tryLoad(i + 1);
      img.src = candidates[i];
    };
    tryLoad(0);
  };
  const assetLoads = []; // 待機画面を消すタイミングに使う
  $$('[data-asset]').forEach(el => {
    const file = (window.ASSETS || {})[el.dataset.asset];
    if (!file) return;
    assetLoads.push(new Promise(done => findImage(file, (img, url) => {
      if (el.classList.contains('slot')) fitSlot(el, img);
      const z = (window.SCALE || {})[el.dataset.asset];
      if (z && z !== 1) el.style.scale = z; // 中心を基準に拡大
      el.classList.add('hasimg');
      el.style.backgroundImage = `url("${url}")`;
      done();
    }, done)));
  });
  // 待機画面:画像がそろったら(最低0.8秒は見せる / 最大8秒で)ふわっと消す
  { const hideSplash = () => {
      const sp = document.getElementById('splash');
      if (!sp || sp.classList.contains('out')) return;
      sp.classList.add('out');
      document.documentElement.classList.remove('booting'); // ここでホームのボタンが入ってくる動きを始める
      setTimeout(() => sp.remove(), 600);
    };
    Promise.all([Promise.all(assetLoads), sleep(800)]).then(hideSplash);
    setTimeout(hideSplash, 8000); }
  // 背景パターン
  if ((window.ASSETS || {}).bgPattern) findImage(window.ASSETS.bgPattern, (img, url) => {
    const r = document.documentElement.style;
    r.setProperty('--bgp', `url("${url}")`);
    if ((window.BG_MODE || 'cover') === 'tile') {
      // 小さな柄を敷き詰める(縦横比は保つ)
      r.setProperty('--bgs', `calc(var(--u) * ${window.BG_TILE || 24}) auto`);
    } else {
      // 画面いっぱいの1枚絵(縦横比を保ったまま、余る部分はトリミング)
      r.setProperty('--bgs', 'cover'); r.setProperty('--bgr', 'no-repeat'); r.setProperty('--bgpos', 'center');
    }
  });
  // 枠画像(あれば、CSSの枠の代わりに使う)
  // 画像まわりの透明な余白を切り落とした画像の URL を返す(枠や線の画像を、要素のふちにぴったり合わせるため)
  const trimmedUrl = (im, url) => {
    const b = opaqueBounds(im);
    if (!b || b.w < 2 || b.h < 2 || (b.w === b.nw && b.h === b.nh)) return url;
    try {
      const c = document.createElement('canvas'); c.width = b.w; c.height = b.h;
      c.getContext('2d').drawImage(im, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
      return c.toDataURL('image/png');
    } catch (e) { return url; } // 切り抜けなければそのまま使う
  };
  // title の下線画像
  { const tl = (window.ASSETS || {}).titleLine;
    if (tl) findImage(tl, (im, url) => {
      document.documentElement.style.setProperty('--titleLine', `url("${trimmedUrl(im, url)}")`);
      document.documentElement.classList.add('has-titleLine');
    }); }
  { const FR = { frameCarousel: '--frCarousel', frameCard: '--frCard', frameBoxCard: '--frBoxCard', shapeFrame: '--shpFrame', cropTitleLine: '--cropTitleLine', btnMake: '--btnMake',
      menuTag: '--menuTag', frameAlbum: '--frAlbum',
      chip: '--chip', chipOn: '--chipOn', field: '--field' };
    // box の中の背景:画像まわりの透明な余白を切り落として、枠の内側いっぱいに引き伸ばす
    const bb = (window.ASSETS || {}).boxBg;
    if (bb) findImage(bb, (im, url) => {
      const r = document.documentElement.style, b = opaqueBounds(im);
      r.setProperty('--boxBg', `url("${url}")`);
      if (b && b.w > 1 && b.h > 1) {
        r.setProperty('--boxBgSize', `${b.nw / b.w * 100}% ${b.nh / b.h * 100}%`);
        r.setProperty('--boxBgPos', `${b.nw > b.w ? b.x / (b.nw - b.w) * 100 : 0}% ${b.nh > b.h ? b.y / (b.nh - b.h) * 100 : 0}%`);
      }
    });
    Object.entries(FR).forEach(([k, v]) => { const f = (window.ASSETS || {})[k]; if (f) findImage(f, (im, url) => { document.documentElement.style.setProperty(v, `url("${trimmedUrl(im, url)}")`); document.documentElement.classList.add('has-' + k); }); }); }
  // ほしアイコンの形
  { const n = 12, pts = []; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i / (n * 2) * Math.PI * 2, r = i % 2 ? 5.6 : 8.6; pts.push(`${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`); } $('#starIcon').setAttribute('d', 'M' + pts.join('L') + 'Z'); }

  /* ---------- IndexedDB (items=charm / chars=キャラ / boxes=box) ---------- */
  const dbp = new Promise((res, rej) => {
    const r = indexedDB.open('texturebox', 4);
    r.onupgradeneeded = () => {
      const db = r.result;
      ['items', 'chars', 'works'].forEach(n => { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id' }); });
      if (!db.objectStoreNames.contains('boxes')) db.createObjectStore('boxes', { keyPath: 'id' }).put({ id: 'main', name: 'main', created: 0 });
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

  /* ---------- box ---------- */
  let boxes = [];
  let curBox = (() => { try { return localStorage.getItem('tb_box') || 'main'; } catch (e) { return 'main'; } })();
  const saveCur = () => { try { localStorage.setItem('tb_box', curBox); } catch (e) { /* 保存できなくてもOK */ } };
  async function loadBoxes() {
    boxes = (await getAll('boxes')).sort((a, b) => (a.created || 0) - (b.created || 0));
    if (!boxes.length) { const m = { id: 'main', name: 'main', created: 0 }; await put('boxes', m); boxes = [m]; }
    // 以前の名前「メイン」は「main」に直す
    const mb = boxes.find(b => b.id === 'main' && b.name === 'メイン');
    if (mb) { mb.name = 'main'; await put('boxes', mb); }
    if (!boxes.some(b => b.id === curBox)) curBox = 'main';
    return boxes;
  }
  const boxLabel = id => (boxes.find(b => b.id === id) || { name: 'main' }).name;
  const inBox = (it, id) => id === 'all' || (it.boxes || [it.box || 'main']).includes(id);
  async function newBox() {
    const name = (prompt('あたらしい box の名前') || '').trim();
    if (!name) return null;
    const b = { id: 'b' + Date.now().toString(36), name: name.slice(0, 16), created: Date.now() };
    await put('boxes', b); boxes.push(b);
    return b;
  }
  function renderRows(list, selId, onPick, onNew) {
    list.innerHTML = '';
    boxes.forEach(b => {
      const r = document.createElement('div');
      r.className = 'mpRow' + (b.id === selId ? ' on' : ''); r.textContent = b.name;
      r.onclick = e => { e.stopPropagation(); onPick(b.id); };
      list.appendChild(r);
    });
    const n = document.createElement('div');
    n.className = 'mpRow add'; n.textContent = '新規boxの追加';
    n.onclick = async e => { e.stopPropagation(); const b = await newBox(); if (b) onNew(b.id); };
    list.appendChild(n);
  }
  async function fillBoxSelects() {
    await loadBoxes();
    ['alBox', 'shBox', 'stBox'].forEach(id => {
      const s = $('#' + id), keep = s.value;
      s.innerHTML = '<option value="all">すべて</option>' + boxes.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
      s.value = [...s.options].some(o => o.value === keep) ? keep : (id === 'stBox' ? curBox : 'all');
    });
  }

  /* ---------- 画面遷移 ---------- */
  const BAR = new Set([]); // 下バナーはどの画面にも出さない(戻したいときは 'home','box','archive','studio' を入れる)
  const closePops = () => { $('#boxMenu').hidden = true; $('#boxPick').hidden = true; $('#menuSheet').hidden = true; $('#boxBtn').style.visibility = ''; };
  const show = id => {
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === id));
    if (id === 'shoot') startCam(); else stopCam(); // カメラは撮影画面のときだけ動かす
    $('#detail').hidden = true; closePops();
    // 下バナー(HTMLに無ければ何もしない)
    if ($('#bar')) $('#bar').hidden = !BAR.has(id);
    $('#navHome')?.classList.toggle('on', id === 'home');
    $('#navCharm')?.classList.toggle('on', id === 'shoot' || id === 'crop');
    $('#navMenu')?.classList.toggle('on', ['box', 'archive', 'studio'].includes(id));
    if (id === 'box') renderBox();
    if (id === 'archive') renderArchive(); else stopCar();
    if (id === 'calendar') renderCalendar();
    if (id === 'album') { initRange('al'); fillBoxSelects(); }
    if (id === 'sheet') { initRange('sh'); fillBoxSelects(); }
    if (id === 'studio') fillBoxSelects();
    if (id === 'chars') renderChars();
  };
  on('#goCharm', () => show('shoot'));
  on('#goBox', () => show('box'));
  on('#goStudio', () => show('studio'));
  on('#goArchive', () => show('archive'));
  on('#shootClose', () => show('home'));
  on('#shootBlob', () => show('home'));
  on('#cropClose', () => show('shoot'));
  on('#cropBlob', () => show('home'));
  on('#goCal', () => show('calendar'));
  on('#calBack', () => show('box'));
  on('#archBlob', () => show('album'));
  ['box', 'arch', 'studio'].forEach(n => on(`#${n}Back`, () => show('home')));
  ['album', 'sheet', 'chars'].forEach(n => on(`#${n}Back`, () => show('archive')));
  // 下バナー
  on('#navHome', () => show('home'));
  on('#navCharm', () => show('shoot'));
  const openMenu = () => { const m = $('#menuSheet'); m.classList.remove('closing'); m.hidden = false; };
  // 閉じるときは札が上にすっと戻ってから消える
  const closeMenu = () => {
    const m = $('#menuSheet');
    if (m.hidden || m.classList.contains('closing')) return;
    m.classList.add('closing');
    setTimeout(() => { m.hidden = true; m.classList.remove('closing'); }, 260);
  };
  on('#navMenu', openMenu);
  on('#hamburger', openMenu);
  on('#msBg', closeMenu);
  on('#menuClose', closeMenu);
  // 項目をタップ → ぷるっと揺れてから画面を切り替える
  $$('#menuPanel .mTag').forEach(r => {
    r.onclick = () => {
      if (r.classList.contains('tap')) return;
      r.classList.add('tap');
      setTimeout(() => { r.classList.remove('tap'); $('#menuSheet').hidden = true; show(r.dataset.go); }, 280);
    };
  });

  /* ---------- 日付 ---------- */
  $('#dateOut').textContent = todayLong();

  /* ---------- 撮影 / 選択 ---------- */
  // 青い枠の中にカメラの映像を出して、シャッター(または枠をタップ)で撮影する。
  // カメラが使えないとき(許可されなかった等)は、これまでどおり端末のカメラを開く
  $('#camArea').onclick = snap;
  on('#shutter', snap);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopCam(); else if ($('#shoot').classList.contains('active')) startCam();
  });
  on('#pickBtn', () => $('#fileLib').click());
  const onFile = e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) loadForCrop(f);
  };
  $('#fileCam').onchange = onFile;
  $('#fileLib').onchange = onFile;

  /* ---------- 形状ジェネレータ(0〜1に正規化) ---------- */
  const SHAPES = {
    circle: () => Array.from({ length: 64 }, (_, i) => { const a = i / 64 * Math.PI * 2; return [.5 + Math.cos(a) * .5, .5 + Math.sin(a) * .5]; }),
    square: () => [[0, 0], [1, 0], [1, 1], [0, 1]],
    triangle: () => [[.5, .02], [1, .98], [0, .98]],
    hexagon: () => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return [.5 + Math.cos(a) * .5, .5 + Math.sin(a) * .5]; }),
    star: () => { const n = 12, p = []; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i / (n * 2) * Math.PI * 2, r = i % 2 ? .36 : .5; p.push([.5 + Math.cos(a) * r, .5 + Math.sin(a) * r]); } return p; }
  };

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
  let fr = { x: 0, y: 0, w: 0, h: 0 };
  let mode = 'square', lasso = [], lassoDone = false, drawing = false, chosenBox = 'main';
  let chosenBoxes = new Set(['main']);
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  function setMode(m) {
    mode = m;
    lasso = []; lassoDone = false; drawing = false;
    $$('.shp').forEach(b => b.classList.toggle('on', b.dataset.k === m));
    frame.style.display = (m !== 'free' && g) ? 'block' : 'none';
    lassoCv.style.pointerEvents = m === 'free' ? 'auto' : 'none';
    if (m !== 'free') fpoly.setAttribute('points', SHAPES[m]().map(p => `${p[0] * 100},${p[1] * 100}`).join(' '));
    drawLasso();
  }
  $$('.shp').forEach(b => { b.onclick = () => setMode(b.dataset.k); });

  /* ---------- カメラのライブ映像 ---------- */
  let camStream = null, camStarting = false;
  function startCam() {
    if (camStream || camStarting || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    camStarting = true;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1920 } }, audio: false })
      .then(s => {
        camStarting = false;
        // 許可を待っている間に別の画面へ移っていたら止める
        if (!document.getElementById('shoot').classList.contains('active')) { s.getTracks().forEach(t => t.stop()); return; }
        camStream = s;
        const v = document.getElementById('camVideo');
        v.srcObject = s; v.play().catch(() => {});
        document.getElementById('camArea').classList.add('live');
      })
      .catch(() => { camStarting = false; });
  }
  function stopCam() {
    if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; }
    const v = document.getElementById('camVideo');
    if (v) v.srcObject = null;
    const a = document.getElementById('camArea');
    if (a) a.classList.remove('live');
  }
  function snap() {
    const v = document.getElementById('camVideo');
    if (!camStream || !v.videoWidth) { document.getElementById('fileCam').click(); return; }
    // 枠に見えている範囲だけを切り出す(映像は枠いっぱいに拡大して表示している)
    const a = document.getElementById('camArea');
    const vw = v.videoWidth, vh = v.videoHeight, aw = a.clientWidth, ah = a.clientHeight;
    const k = Math.max(aw / vw, ah / vh), sw = aw / k, sh = ah / k;
    const c = document.createElement('canvas'); c.width = Math.round(sw); c.height = Math.round(sh);
    c.getContext('2d').drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    c.toBlob(b => { if (b) { stopCam(); loadForCrop(b); } }, 'image/jpeg', 0.92);
  }

  function loadForCrop(file) {
    const url = URL.createObjectURL(file);
    img.onload = () => {
      show('crop');
      $('#dateOut').textContent = todayLong();
      $('#titleIn').value = '';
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
    fr = { x: g.offX + (g.dw - s) / 2, y: g.offY + (g.dh - s) / 2, w: s, h: s, r: 0 };
    lassoCv.width = aw * dpr; lassoCv.height = ah * dpr;
    drawFrame();
    setMode('square');
  }
  function drawFrame() {
    frame.style.left = fr.x + 'px'; frame.style.top = fr.y + 'px';
    frame.style.width = fr.w + 'px'; frame.style.height = fr.h + 'px';
    frame.style.transform = `rotate(${fr.r || 0}deg)`; // 角度(枠の中心を軸に回す)
  }
  // 枠の中の座標(0〜1)→ 画面上の座標(回転込み)
  function framePoint(u, v) {
    const cx = fr.x + fr.w / 2, cy = fr.y + fr.h / 2, a = (fr.r || 0) * Math.PI / 180;
    const lx = (u - .5) * fr.w, ly = (v - .5) * fr.h;
    return [cx + lx * Math.cos(a) - ly * Math.sin(a), cy + lx * Math.sin(a) + ly * Math.cos(a)];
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
  // 枠を動かす(枠の中心が画像の中にあるように)
  drag(frame, (dx, dy) => {
    const cx = clamp(fr.x + fr.w / 2 + dx, g.offX, g.offX + g.dw), cy = clamp(fr.y + fr.h / 2 + dy, g.offY, g.offY + g.dh);
    fr.x = cx - fr.w / 2; fr.y = cy - fr.h / 2;
  });
  // 大きさを変える:指の動きを枠の向き(回転)に合わせて読み替え、左上の角は動かさない
  function resize(dx, dy, useW, useH) {
    const a = (fr.r || 0) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos; // 枠の向きでの移動量
    const maxW = Math.max(g.dw, g.dh) * 1.5;
    const nw = useW ? clamp(fr.w + lx, 40, maxW) : fr.w, nh = useH ? clamp(fr.h + ly, 40, maxW) : fr.h;
    const dw = nw - fr.w, dh = nh - fr.h;
    const cx = fr.x + fr.w / 2 + (dw / 2) * cos - (dh / 2) * sin, cy = fr.y + fr.h / 2 + (dw / 2) * sin + (dh / 2) * cos;
    fr.w = nw; fr.h = nh; fr.x = cx - nw / 2; fr.y = cy - nh / 2;
  }
  drag(handle, (dx, dy) => resize(dx, dy, true, true));           // 右下の角:縦横を自由に
  drag($('#handleR'), (dx, dy) => resize(dx, dy, true, false));   // 右の辺:横幅だけ
  drag($('#handleB'), (dx, dy) => resize(dx, dy, false, true));   // 下の辺:高さだけ
  // 角度を変える:上の丸をつかんで回す(0°・45°・90°… の近くでは吸い付く)
  (() => {
    const rh = $('#handleRot');
    rh.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); rh.setPointerCapture(e.pointerId);
      const mv = ev => {
        const r = area.getBoundingClientRect(), cx = r.left + fr.x + fr.w / 2, cy = r.top + fr.y + fr.h / 2;
        let deg = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90;
        deg = ((deg + 540) % 360) - 180;
        const snap = Math.round(deg / 45) * 45;
        if (Math.abs(deg - snap) < 4) deg = snap;
        fr.r = deg; drawFrame();
      };
      const up = () => { rh.removeEventListener('pointermove', mv); rh.removeEventListener('pointerup', up); rh.removeEventListener('pointercancel', up); };
      rh.addEventListener('pointermove', mv); rh.addEventListener('pointerup', up); rh.addEventListener('pointercancel', up);
    });
    // ダブルタップでまっすぐに戻す
    rh.addEventListener('dblclick', e => { e.stopPropagation(); fr.r = 0; drawFrame(); });
  })();

  /* なぞり(自由な形) */
  function drawLasso() {
    const c = lassoCv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, lassoCv.width, lassoCv.height);
    hint.style.display = (mode === 'free' && g && !lasso.length) ? 'block' : 'none';
    if (mode !== 'free' || lasso.length < 2) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineWidth = 2.4; c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = '#fff'; c.fillStyle = 'rgba(255,255,255,.2)';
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

  /* + charm box → box を選ぶポップアップ → 保存 */
  const boxMenu = $('#boxMenu');
  function renderBoxMenu() {
    const list = $('#boxList');
    list.innerHTML = '';
    boxes.forEach(b => {
      const r = document.createElement('div');
      const on = chosenBoxes.has(b.id);
      r.className = 'mpRow chk' + (on ? ' on' : '');
      r.innerHTML = '<i class="cb"></i><span></span>';
      r.lastChild.textContent = b.name;
      r.onclick = e => { e.stopPropagation(); chosenBoxes.has(b.id) ? chosenBoxes.delete(b.id) : chosenBoxes.add(b.id); renderBoxMenu(); };
      list.appendChild(r);
    });
    const n = document.createElement('div');
    n.className = 'mpRow chk add';
    n.innerHTML = '<i class="cb"></i><span>新規boxの追加</span>';
    n.onclick = async e => { e.stopPropagation(); const b = await newBox(); if (b) { chosenBoxes.add(b.id); renderBoxMenu(); } };
    list.appendChild(n);
  }
  on('#boxBtn', async () => {
    if (!g) return;
    if (mode === 'free' && !lassoDone) {
      hint.textContent = '先に指でぐるっと囲んでね';
      hint.style.display = 'block';
      setTimeout(() => { hint.textContent = '指でなぞって切り抜こう'; drawLasso(); }, 1600);
      return;
    }
    await loadBoxes();
    chosenBoxes = new Set([curBox === 'all' ? 'main' : curBox]);
    renderBoxMenu();
    boxMenu.hidden = false;
    $('#boxBtn').style.visibility = 'hidden';
  });
  // ポップアップの外をタップしたら閉じる
  $('#crop').addEventListener('pointerdown', e => {
    if (!boxMenu.hidden && !e.target.closest('#boxMenu')) { boxMenu.hidden = true; $('#boxBtn').style.visibility = ''; }
  });

  on('#boxConfirm', async () => {
    if (!g) return;
    if (!chosenBoxes.size) {
      const m = $('#boxConfirm b'); m.textContent = 'boxを選んでね';
      setTimeout(() => { m.textContent = 'charm box'; }, 1400);
      return;
    }
    const picked = boxes.filter(b => chosenBoxes.has(b.id)).map(b => b.id);
    chosenBox = picked[0];
    let pts, smooth = false; // area座標のパス
    if (mode === 'free') { pts = lasso; smooth = true; }
    else pts = SHAPES[mode]().map(([x, y]) => framePoint(x, y)); // 枠の角度もそのまま反映
    // 画像範囲との共通部分
    let x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0]));
    let y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
    x0 = Math.max(x0, g.offX); y0 = Math.max(y0, g.offY);
    x1 = Math.min(x1, g.offX + g.dw); y1 = Math.min(y1, g.offY + g.dh);
    const bw = x1 - x0, bh = y1 - y0;
    if (bw < 8 || bh < 8) return;
    let c;
    if (mode !== 'free' && fr.r) {
      // 枠を傾けたとき:形はまっすぐのまま、写真のほうを逆に回して切り抜く
      const f = Math.min(480 / Math.max(fr.w, fr.h), 1 / g.scale), a = fr.r * Math.PI / 180;
      c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(fr.w * f)); c.height = Math.max(1, Math.round(fr.h * f));
      const ctx = c.getContext('2d');
      ctx.setTransform(f, 0, 0, f, 0, 0);
      tracePath(ctx, SHAPES[mode]().map(([x, y]) => [x * fr.w, y * fr.h]), false);
      ctx.clip();
      ctx.translate(fr.w / 2, fr.h / 2); ctx.rotate(-a); ctx.translate(-(fr.x + fr.w / 2), -(fr.y + fr.h / 2));
      ctx.drawImage(img, g.offX, g.offY, g.dw, g.dh);
    } else {
      const f = Math.min(480 / Math.max(bw, bh), 1 / g.scale);
      c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bw * f)); c.height = Math.max(1, Math.round(bh * f));
      const ctx = c.getContext('2d');
      ctx.setTransform(f, 0, 0, f, -x0 * f, -y0 * f);
      tracePath(ctx, pts, smooth);
      ctx.clip();
      ctx.drawImage(img, g.offX, g.offY, g.dw, g.dh);
    }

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
      box: chosenBox,
      boxes: picked,
      notice: $('#titleIn').value.trim(), // title
      date: ymd(now),
      time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
      size: 74 + Math.round(Math.random() * 42),
      rot: Math.round((Math.random() - .5) * 50)
    });
    g = null;
    curBox = chosenBox; saveCur();
    show('box');
  });

  /* ---------- BOX ---------- */
  const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const longDate = d => { const [y, m, dd] = d.split('-').map(Number); return `${dd} ${MON[m - 1]} ${y}`; };
  const card = $('#boxCard');
  function closeCard(animate = true) {
    if (card.hidden) return;
    $$('#gemGrid .cell.sel').forEach(c => c.classList.remove('sel'));
    if (!animate) { card.hidden = true; return; }
    card.style.transition = 'transform .22s ease'; card.style.transform = 'translateY(105%)';
    setTimeout(() => { card.hidden = true; card.style.transition = ''; card.style.transform = ''; }, 220);
  }
  let cardItem = null; // いまカードに出している charm
  function openCard(it, cell) {
    $$('#gemGrid .cell.sel').forEach(c => c.classList.remove('sel'));
    cell.classList.add('sel');
    cardItem = it;
    $('#bcTitle').value = it.notice || '';
    $('#bcImg').src = it.img;
    $('#bcDate').textContent = longDate(it.date);
    card.style.transition = ''; card.style.transform = '';
    card.hidden = false;
  }
  // 下にスワイプで閉じる
  (() => {
    let sy = null, dy = 0;
    card.addEventListener('pointerdown', e => { if (e.target.closest('input,button')) return; sy = e.clientY; dy = 0; card.setPointerCapture(e.pointerId); card.style.transition = 'none'; });
    card.addEventListener('pointermove', e => {
      if (sy === null) return;
      dy = Math.max(0, e.clientY - sy);
      card.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (sy === null) return;
      sy = null;
      if (dy > 60) closeCard();
      else { card.style.transition = 'transform .18s ease'; card.style.transform = ''; }
    };
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
  })();

  // カードの title をその場で編集して保存
  const bcTitle = $('#bcTitle');
  const saveTitle = async () => {
    if (!cardItem) return;
    const v = bcTitle.value.trim();
    if (v === (cardItem.notice || '')) return;
    cardItem.notice = v;
    await put('items', cardItem);
  };
  bcTitle.addEventListener('change', saveTitle);
  bcTitle.addEventListener('blur', saveTitle);
  bcTitle.addEventListener('keydown', e => { if (e.key === 'Enter') bcTitle.blur(); });
  // charm を削除(確認してから。消すとマスから charm がしぼんで消える)
  on('#bcDel', async () => {
    if (!cardItem) return;
    if (!confirm('この charm を削除しますか？\n(もとに戻せません)')) return;
    const id = cardItem.id, cell = $('#gemGrid .cell.sel');
    await del('items', id);
    cardItem = null;
    closeCard();
    if (cell) { cell.classList.add('bye'); await sleep(320); }
    renderBox();
  });

  async function renderBox() {
    await loadBoxes();
    closeCard(false);
    const all = await getAll('items');
    const items = all.filter(i => inBox(i, curBox)).sort(byTime); // 古い順に上から並べる
    $('#boxName').textContent = boxLabel(curBox);
    $('#boxCount').textContent = `${items.length} charm`;
    const grid = $('#gemGrid');
    grid.innerHTML = '';
    $('#empty').style.display = items.length ? 'none' : 'block';
    const total = Math.max(28, Math.ceil(items.length / 4) * 4 + 4); // 最低7段。たまったら段が増える
    for (let i = 0; i < total; i++) {
      const c = document.createElement('div');
      c.className = 'cell';
      const it = items[i];
      if (it) {
        c.classList.add('has');
        c.innerHTML = `<img src="${it.img}" alt="">`;
        // マスごとに揺れ方を少しずつ変える(向き・大きさ・速さ・始まるタイミング)
        const im = c.firstChild, dir = Math.random() < .5 ? -1 : 1;
        im.style.setProperty('--a', (dir * (0.6 + Math.random() * 0.7)).toFixed(2));
        im.style.animationDuration = (0.75 + Math.random() * 0.4).toFixed(2) + 's';
        im.style.animationDelay = (Math.min(i * 0.02, 0.25) + Math.random() * 0.08).toFixed(2) + 's';
        c.onclick = () => openCard(it, c);
      }
      grid.appendChild(c);
    }
  }
  const pick = $('#boxPick');
  function renderPick() {
    renderRows($('#pickList'), curBox, id => { curBox = id; saveCur(); pick.hidden = true; renderBox(); }, id => { curBox = id; saveCur(); pick.hidden = true; renderBox(); });
  }
  $('#boxSel').onclick = async e => {
    e.stopPropagation();
    if (!pick.hidden) { pick.hidden = true; return; }
    await loadBoxes(); renderPick(); pick.hidden = false;
  };
  $('#box').addEventListener('pointerdown', e => { if (!pick.hidden && !e.target.closest('#boxPick') && !e.target.closest('#boxSel')) pick.hidden = true; });

  /* ---------- 詳細 ---------- */
  let current = null; // {type:'item'|'char', obj}
  function openDetailX(type, obj) {
    current = { type, obj };
    $('#dImg').src = obj.img;
    if (type === 'item' || type === 'work') {
      $('#dL1').textContent = 'title:';
      $('#dNotice').textContent = obj.notice || '(titleなし)';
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
    await del(current.type === 'item' ? 'items' : current.type === 'work' ? 'works' : 'chars', current.obj.id);
    $('#detail').hidden = true;
    const active = $('.screen.active').id;
    if (active === 'box') renderBox(); else if (active === 'calendar') renderCalendar(); else if (active === 'chars') renderChars(); else if (active === 'archive') renderArchive();
  });
  on('#dDl', () => { if (current) downloadURL(current.obj.img, `${current.type}-${current.obj.id}.png`); });

  /* ---------- ダウンロード ---------- */
  function downloadURL(url, name) {
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  // iPhone では共有シートを開く →「画像を保存」で写真アプリに入る。使えない端末では今までどおりダウンロード
  async function saveBlobs(files) {
    const fs = files.map(f => new File([f.blob], f.name, { type: 'image/png' }));
    if (navigator.canShare && navigator.share) {
      try { if (navigator.canShare({ files: fs })) { await navigator.share({ files: fs }); return; } }
      catch (e) { if (e && e.name === 'AbortError') return; } // キャンセルしたときは何もしない
    }
    for (const f of files) {
      const u = URL.createObjectURL(f.blob);
      downloadURL(u, f.name);
      setTimeout(() => URL.revokeObjectURL(u), 3000);
      await sleep(400);
    }
  }
  const canvasBlob = cv => cv._blob ? Promise.resolve(cv._blob) : new Promise(r => cv.toBlob(r, 'image/png'));
  function downloadCanvas(cv, name) {
    // 画像を先に作っておけば、タップした瞬間に共有シートを開ける(iPhone はタップ直後でないと開けない)
    if (cv._blob) return saveBlobs([{ blob: cv._blob, name }]);
    canvasBlob(cv).then(b => saveBlobs([{ blob: b, name }]));
  }
  // 大きなキャンバスを、画面で見る用にきれいに縮める
  function previewCanvas(cv, cssW) {
    const k = Math.min(1, cssW * Math.min(3, window.devicePixelRatio || 1) / cv.width);
    const p = document.createElement('canvas'); p.width = Math.round(cv.width * k); p.height = Math.round(cv.height * k);
    drawHQ(p.getContext('2d'), cv, 0, 0, cv.width, cv.height, 0, 0, p.width, p.height);
    return p;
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
    const items = [...await getAll('items'), ...await getAll('works')];
    const last = items.length ? items.map(i => i.date).sort().at(-1) : ymd(new Date());
    t.value = last; f.value = dayAdd(last, -6);
  }
  [['al', '#alAll'], ['sh', '#shAll']].forEach(([p, sel]) => on(sel, async () => {
    const items = p === 'al' ? [...await getAll('items'), ...await getAll('works')] : await getAll('items');
    if (!items.length) return;
    const ds = items.map(i => i.date).sort();
    $(`#${p}From`).value = ds[0]; $(`#${p}To`).value = ds.at(-1);
  }));
  async function itemsInRange(p) {
    let from = $(`#${p}From`).value, to = $(`#${p}To`).value;
    if (from > to) [from, to] = [to, from];
    const bx = ($(`#${p}Box`) || {}).value || 'all';
    const items = (await getAll('items')).filter(i => i.date >= from && i.date <= to && inBox(i, bx)).sort(byTime);
    return { items, from, to };
  }
  async function fontsReady() {
    try {
      await Promise.race([
        Promise.all([document.fonts.load(`500 20px "ZKG EN"`, 'Aa1'), document.fonts.load(`500 20px "Zen Kaku Gothic New"`, 'あア字')]),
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

  const LIME = '#D2D44A';
  const rangeLabel = (f, t) => {
    const [fy] = f.split('-'), [ty] = t.split('-');
    const a = longDate(f).replace(' ' + fy, ''), b = longDate(t);
    return fy === ty ? `${a} - ${b}` : `${longDate(f)} - ${b}`;
  };
  const assetCache = {};
  const assetImg = name => assetCache[name] || (assetCache[name] = new Promise(res => {
    const f = (window.ASSETS || {})[name];
    if (!f) return res(null);
    const tryLoad = i => {
      const v = window.ASSET_VER ? '?v=' + window.ASSET_VER : '';
      const c = ['assets/' + f + v, f + v];
      if (i >= c.length) return res(null);
      const im = new Image(); im.onload = () => res(im); im.onerror = () => tryLoad(i + 1); im.src = c[i];
    };
    tryLoad(0);
  }));

  // 大きな画像をいきなり小さく描くとガタガタになるので、半分ずつ縮めてから描く(ロゴなどをきれいに)
  function drawHQ(ctx, im, sx, sy, sw, sh, dx, dy, dw, dh) {
    let src = im, x0 = sx, y0 = sy, w = sw, h = sh;
    const sc = Math.abs((ctx.getTransform && ctx.getTransform().a) || 1), tw = dw * sc, th = dh * sc; // 実際に描かれるピクセル数
    while (w / 2 >= tw && h / 2 >= th) {
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w / 2)); c.height = Math.max(1, Math.round(h / 2));
      const cx = c.getContext('2d'); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
      cx.drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height);
      src = c; x0 = 0; y0 = 0; w = c.width; h = c.height;
    }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, x0, y0, w, h, dx, dy, dw, dh);
  }
  const drawFit = (ctx, im, dx, dy, dw, dh) => drawHQ(ctx, im, 0, 0, im.width, im.height, dx, dy, dw, dh);

  // 1ページ=1つ(charm か 作品)
  async function drawPage(e, from, to) {
    const TXT = ($('#alColor') || {}).value || LIME; // 文字の色(「color」で選んだ色)
    const W = 1220, H = 905, S = 2; // 2倍の解像度で描く(ほぞんした画像もくっきり)
    const c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    c._txt = TXT; // 画面に出すときの枠も同じ色にする
    const x = c.getContext('2d'); x.scale(S, S);
    // 背景は白・枠はなし
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);

    const setFont = (px, ls = 3) => { x.font = `500 ${px}px ${FONT}`; try { x.letterSpacing = ls + 'px'; } catch (er) { /* 未対応は無視 */ } };
    x.fillStyle = TXT; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    setFont(26); x.fillText('Charm box Archive', 55, 76); x.fillText(rangeLabel(from, to), 55, 108);

    // ロゴ(右上)
    const logo = await assetImg('logoCharm');
    // 透明な余白を切り落としてから、きれいに縮めて描く
    if (logo) { const lb = opaqueBounds(logo) || { x: 0, y: 0, w: logo.width, h: logo.height }; const w = 215, h = w * lb.h / lb.w; drawHQ(x, logo, lb.x, lb.y, lb.w, lb.h, W - 52 - w, 58, w, h); }
    else { setFont(52, 2); x.textAlign = 'right'; x.fillText('CHARM!', W - 52, 105); x.textAlign = 'left'; }

    // 左:元写真(作品のときはコラージュ)
    const photo = await loadImg(e.kind === 'work' ? e.img : (e.orig || e.img));
    // 写真のわくの中で、たて・よこ ともに真ん中にそろえる
    const bx0 = 47, by0 = 160, bw = 522, bh = 698, k = Math.min(bw / photo.width, bh / photo.height);
    const pw = photo.width * k, ph = photo.height * k;
    drawFit(x, photo, bx0 + (bw - pw) / 2, by0 + (bh - ph) / 2, pw, ph);

    // 右:title / charm / date
    setFont(26); x.fillStyle = TXT;
    x.fillText('title:', 643, 188);
    const lx = 643 + x.measureText('title:').width + 18;
    wrapText(x, e.notice || '', 1168 - lx, 3).forEach((l, i) => x.fillText(l, lx, 188 + i * 34));
    if (e.kind !== 'work') {
      const cut = await loadImg(e.img), ck = Math.min(380 / cut.width, 380 / cut.height);
      const cw = cut.width * ck, ch = cut.height * ck;
      drawFit(x, cut, 900 - cw / 2, 520 - ch / 2, cw, ch);
    }
    x.textAlign = 'right'; setFont(26); x.fillText(longDate(e.date), W - 52, 838);
    try { x.letterSpacing = '0px'; } catch (er) { /* noop */ }
    return c;
  }

  // 何を入れるか(charm / 作品 / どちらも)
  let alKind = 'both';
  $$('#alKinds button').forEach(b => { b.onclick = () => { alKind = b.dataset.k; $$('#alKinds button').forEach(x => x.classList.toggle('on', x === b)); }; });
  const workInBox = (w, id) => id === 'all' || !w.box || w.box === 'all' || w.box === id;
  async function albumEntries() {
    let from = $('#alFrom').value, to = $('#alTo').value;
    if (from > to) [from, to] = [to, from];
    const bx = $('#alBox').value || 'all';
    let list = [];
    if (alKind !== 'work') list.push(...(await getAll('items')).filter(i => i.date >= from && i.date <= to && inBox(i, bx)).map(i => ({ ...i, kind: 'charm' })));
    if (alKind !== 'charm') list.push(...(await getAll('works')).filter(w => w.date >= from && w.date <= to && workInBox(w, bx)).map(w => ({ ...w, kind: 'work' })));
    return { list: list.sort(byTime), from, to };
  }

  let alPages = [];
  on('#alGo', async () => {
    const out = $('#alOut'), btn = $('#alGo');
    out.innerHTML = ''; $('#alTools').hidden = true;
    const { list, from, to } = await albumEntries();
    if (!list.length) { out.innerHTML = '<p class="note">この条件のものはまだないよ</p>'; return; }
    btn.disabled = true; btn.textContent = '...';
    try {
      await fontsReady();
      alPages = [];
      for (let i = 0; i < list.length; i++) {
        const cv = await drawPage(list[i], from, to);
        const name = `album_${from}_${to}_${i + 1}.png`;
        cv._blob = await canvasBlob(cv);
        alPages.push({ blob: cv._blob, name });
        const wrap = document.createElement('div'); wrap.className = 'outCard';
        const pv = previewCanvas(cv, out.clientWidth || 330);
        pv.style.borderColor = cv._txt; // 枠は文字と同じ色
        wrap.appendChild(pv);
        const sv = document.createElement('button'); sv.className = 'gSave'; sv.textContent = 'このページをほぞん';
        sv.onclick = () => downloadCanvas(cv, name);
        wrap.appendChild(sv);
        out.appendChild(wrap);
      }
      $('#alTools').hidden = false;
    } catch (er) {
      out.innerHTML = '<p class="note">うまく作れませんでした。もう一度ためしてね。</p>';
    }
    btn.disabled = false; btn.textContent = 'tukuru';
  });
  on('#alSaveAll', async () => {
    if (alPages.length) saveBlobs(alPages); // まとめて共有シートへ(写真アプリにまとめて保存できる)
  });

  /* =====================================================================
     ARCHIVE(上:ランダムに流れる / 下:一覧)
     ===================================================================== */
  let archFilter = 'all', archAll = [], carList = [], carIdx = 0, carTimer = null, swiped = false;
  const shuffle = arr => { const r = arr.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  $('#wavyP').setAttribute('d', 'M0 3q4-3 8 0' + 't8 0'.repeat(39));
  const openEntry = e => openDetailX(e.kind === 'work' ? 'work' : 'item', e);
  function stopCar() { clearInterval(carTimer); carTimer = null; }
  function restartCar() {
    stopCar();
    if (carList.length > 1) carTimer = setInterval(() => { if ($('#archive').classList.contains('active')) carGo(1, true); }, 3200);
  }
  function carGo(d, auto) {
    const n = carList.length; if (!n) return;
    carIdx = ((carIdx + d) % n + n) % n; layoutCar();
    if (!auto) restartCar();
  }
  function layoutCar() {
    const n = carList.length;
    $$('#carTrack .carItem').forEach((el, i) => {
      let d = ((i - carIdx) % n + n) % n; if (d > n / 2) d -= n;
      el.style.transform = `translateX(calc(var(--u) * ${d * 172})) scale(${d === 0 ? 1 : .73})`;
      el.style.opacity = Math.abs(d) <= 1 ? 1 : 0;
      el.style.zIndex = d === 0 ? 2 : 1;
      el.style.pointerEvents = Math.abs(d) <= 1 ? 'auto' : 'none';
    });
    const e = carList[carIdx];
    $('#carTitle').textContent = e ? `title: ${e.notice || ''}` : '';
  }
  on('#carPrev', () => carGo(-1));
  on('#carNext', () => carGo(1));
  (() => {
    const tr = $('#carTrack'); let sx = null;
    tr.addEventListener('pointerdown', e => { sx = e.clientX; swiped = false; });
    tr.addEventListener('pointerup', e => {
      if (sx === null) return;
      const dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 40) { swiped = true; carGo(dx < 0 ? 1 : -1); }
    });
    tr.addEventListener('pointercancel', () => { sx = null; });
  })();

  function renderArchList() {
    const list = $('#archList'); list.innerHTML = '';
    const rows = archAll.filter(e => archFilter === 'all' || e.kind === archFilter);
    if (!rows.length) { list.innerHTML = '<p class="note archNone">まだないよ</p>'; return; }
    rows.forEach(e => {
      const b = document.createElement('button'); b.className = 'acCard';
      b.innerHTML = '<div class="acImg"><img alt=""></div><span class="acDate"></span><span class="acTitle"></span>';
      b.querySelector('img').src = e.img;
      b.querySelector('.acDate').textContent = longDate(e.date);
      b.querySelector('.acTitle').textContent = 'title: ' + (e.notice || '');
      b.onclick = () => openEntry(e);
      list.appendChild(b);
    });
  }
  $$('#archChips button').forEach(b => { b.onclick = () => { archFilter = b.dataset.k; $$('#archChips button').forEach(x => x.classList.toggle('on', x === b)); renderArchList(); }; });

  async function renderArchive() {
    const [items, works] = await Promise.all([getAll('items'), getAll('works')]);
    archAll = [...items.map(i => ({ ...i, kind: 'charm' })), ...works.map(w => ({ ...w, kind: 'work' }))].sort((p, q) => byTime(q, p));
    carList = shuffle(archAll.slice(0, 14)); carIdx = 0;
    const tr = $('#carTrack'); tr.innerHTML = '';
    carList.forEach((e, i) => {
      const el = document.createElement('button'); el.className = 'carItem';
      el.innerHTML = '<img alt="">'; el.firstChild.src = e.img;
      el.onclick = () => { if (swiped) { swiped = false; return; } if (i === carIdx) openEntry(e); else { carIdx = i; layoutCar(); restartCar(); } };
      tr.appendChild(el);
    });
    $('#carEmpty').style.display = carList.length ? 'none' : 'block';
    layoutCar(); restartCar(); renderArchList();
    $('#archScroll').scrollTop = 0;
  }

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
  async function metrics(it, store = 'items') {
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
    it.m = m; put(store, it);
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

  /* =====================================================================
     STADIO(コラージュ)
     ===================================================================== */
  const BGS = [['#ffffff', 'しろ'], ['#FBFAEC', 'クリーム'], ['#6BB5D3', 'あお'], ['#B03A5A', 'あか'], ['#55A14B', 'みどり'], ['#D96F3C', 'オレンジ'], ['#1b1b1b', 'くろ']];
  const st = { pieces: [], bg: '#ffffff', sel: null };
  const col = $('#collage');
  BGS.forEach(([c, n]) => {
    const b = document.createElement('button');
    b.className = 'sw' + (c === st.bg ? ' on' : ''); b.style.background = c; b.setAttribute('aria-label', n);
    b.onclick = () => { st.bg = c; $$('.sw').forEach(x => x.classList.toggle('on', x === b)); col.style.background = c; };
    $('#swatches').appendChild(b);
  });
  col.style.background = st.bg;

  const applyPiece = (el, p) => {
    el.style.left = p.x * 100 + '%'; el.style.top = p.y * 100 + '%'; el.style.width = p.w * 100 + '%';
    el.style.transform = `translate(-50%,-50%) rotate(${p.r}deg)`; el.style.zIndex = p.z;
  };
  function renderCollage() {
    col.innerHTML = '';
    if (!st.pieces.length) { col.innerHTML = '<p class="collEmpty">「つくる」を押すと、集めた charm でコラージュを作ります</p>'; $('#stTools').hidden = true; return; }
    st.pieces.forEach(p => {
      const el = document.createElement('img');
      el.src = p.src; el.className = 'piece' + (p.id === st.sel ? ' sel' : ''); el.dataset.id = p.id; el.draggable = false;
      applyPiece(el, p); col.appendChild(el);
    });
    $('#stTools').hidden = !st.sel;
  }
  function selectPiece(id) {
    st.sel = id;
    $$('.piece', col).forEach(e => e.classList.toggle('sel', e.dataset.id === id));
    $('#stTools').hidden = !id;
  }
  col.addEventListener('pointerdown', e => {
    const el = e.target.closest('.piece');
    if (!el) { selectPiece(null); return; }
    e.preventDefault();
    const p = st.pieces.find(x => x.id === el.dataset.id);
    selectPiece(p.id);
    col.setPointerCapture(e.pointerId);
    const r = col.getBoundingClientRect(); let lx = e.clientX, ly = e.clientY;
    const mv = ev => {
      p.x = clamp(p.x + (ev.clientX - lx) / r.width, 0, 1); p.y = clamp(p.y + (ev.clientY - ly) / r.height, 0, 1);
      lx = ev.clientX; ly = ev.clientY; applyPiece(el, p);
    };
    const up = () => { col.removeEventListener('pointermove', mv); col.removeEventListener('pointerup', up); col.removeEventListener('pointercancel', up); };
    col.addEventListener('pointermove', mv); col.addEventListener('pointerup', up); col.addEventListener('pointercancel', up);
  });
  const edit = fn => {
    const p = st.pieces.find(x => x.id === st.sel); if (!p) return;
    fn(p); applyPiece($(`.piece[data-id="${p.id}"]`, col), p);
  };
  on('#stBig', () => edit(p => { p.w = Math.min(1.2, p.w * 1.12); }));
  on('#stSmall', () => edit(p => { p.w = Math.max(.06, p.w / 1.12); }));
  on('#stRot', () => edit(p => { p.r = (p.r + 15) % 360; }));
  on('#stFront', () => edit(p => { p.z = Math.max(...st.pieces.map(q => q.z)) + 1; }));
  on('#stDel', () => { st.pieces = st.pieces.filter(p => p.id !== st.sel); st.sel = null; renderCollage(); });

  on('#stGo', async () => {
    const btn = $('#stGo'); btn.disabled = true;
    const all = (await getAll('items')).filter(i => inBox(i, $('#stBox').value || 'all'));
    if (!all.length) { st.pieces = []; st.sel = null; renderCollage(); col.innerHTML = '<p class="collEmpty">この box にはまだ charm がないよ</p>'; btn.disabled = false; return; }
    const n = Math.min(+$('#stN').value, all.length);
    const chosen = all.sort(() => Math.random() - .5).slice(0, n);
    const ims = await Promise.all(chosen.map(i => loadImg(i.img)));
    const base = n <= 5 ? .42 : n <= 8 ? .34 : n <= 12 ? .28 : .24;
    const cols = Math.max(1, Math.round(Math.sqrt(n * 0.8))), rows = Math.ceil(n / cols);
    const cells = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
    cells.sort(() => Math.random() - .5);
    st.pieces = chosen.map((it, i) => {
      const im = ims[i], ar = im.height / im.width;
      const w = Math.min(base * rnd(.75, 1.3), .5 / Math.max(1, ar));
      const [c, r] = cells[i];
      const hw = w * .5 * .85, hh = (w * ar / 1.25) * .5 * .85; // はみ出しすぎないように端から離す
      return { id: 'p' + i + '_' + Date.now(), src: it.img, im, ar, w, x: clamp((c + .5 + rnd(-.3, .3)) / cols, hw, 1 - hw), y: clamp((r + .5 + rnd(-.3, .3)) / rows, hh, 1 - hh), r: rnd(-28, 28), z: 0 };
    });
    st.pieces.sort((a, b) => b.w - a.w).forEach((p, i) => { p.z = i + 1; });
    st.sel = null; renderCollage();
    btn.disabled = false; btn.textContent = 'つくりなおす';
  });
  function collageCanvas() {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = st.bg; x.fillRect(0, 0, W, H);
    [...st.pieces].sort((a, b) => a.z - b.z).forEach(p => {
      const pw = p.w * W, ph = pw * p.ar;
      x.save(); x.translate(p.x * W, p.y * H); x.rotate(p.r * Math.PI / 180);
      x.drawImage(p.im, -pw / 2, -ph / 2, pw, ph); x.restore();
    });
    return c;
  }
  // ほぞん = ARCHIVE に作品として記録
  on('#stSave', async () => {
    if (!st.pieces.length) return;
    const title = prompt('さくひんの title を入れてね', '');
    if (title === null) return;
    const s = document.createElement('canvas'); s.width = 720; s.height = 900;
    s.getContext('2d').drawImage(collageCanvas(), 0, 0, 720, 900);
    const now = new Date();
    await put('works', {
      id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      img: s.toDataURL('image/jpeg', 0.86),
      notice: title.trim(),
      date: ymd(now), time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
      box: $('#stBox').value || 'all'
    });
    const b = $('#stSave'); b.textContent = 'ほぞんした!';
    setTimeout(() => { b.textContent = 'ほぞん'; }, 1600);
  });
  // 画像として端末にダウンロード
  on('#stDl', () => { if (st.pieces.length) downloadCanvas(collageCanvas(), `collage_${ymd(new Date())}.png`); });

  show('home');
  loadBoxes();
})();