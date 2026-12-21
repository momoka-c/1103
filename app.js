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
  // 画面を時計・ツールバーの裏までいっぱいに使うため、ページは固定していない。
  // そのかわり、iPhone が勝手にスクロールしてずれたら、すぐ元の位置に戻す
  const unscroll = () => {
    const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; // 文字を入力中は、入力欄が見えるようにずらしたままにする
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
  };
  window.addEventListener('scroll', unscroll, { passive: true });
  document.addEventListener('focusout', () => setTimeout(unscroll, 60));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => setTimeout(unscroll, 60));
  // ?debug を付けて開くと、画面の大きさの数字を表示する(上下の余白の原因を調べる用)
  if (/debug/.test(location.search)) {
    const probe = css => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;width:1px;visibility:hidden;' + css; document.body.appendChild(d); const h = d.getBoundingClientRect().height; d.remove(); return Math.round(h); };
    const show = () => {
      const st = document.getElementById('stage').getBoundingClientRect(), vv = window.visualViewport;
      let box = document.getElementById('dbg');
      if (!box) { box = document.createElement('pre'); box.id = 'dbg'; box.style.cssText = 'position:fixed;left:8px;top:40%;z-index:99999;background:rgba(0,0,0,.75);color:#fff;font:11px/1.4 monospace;padding:8px;border-radius:6px;pointer-events:none'; document.body.appendChild(box); }
      box.textContent = [
        `screen ${screen.width}x${screen.height}`, `inner ${innerWidth}x${innerHeight}`, `vv ${vv ? Math.round(vv.width) + 'x' + Math.round(vv.height) + ' top' + Math.round(vv.offsetTop) : '-'}`,
        `svh ${probe('height:100svh')} dvh ${probe('height:100dvh')} lvh ${probe('height:100lvh')}`,
        `safeT ${probe('height:env(safe-area-inset-top)')} safeB ${probe('height:env(safe-area-inset-bottom)')}`,
        `stage top ${Math.round(st.top)} bottom ${Math.round(st.bottom)} h ${Math.round(st.height)}`,
        `body h ${Math.round(document.body.getBoundingClientRect().height)} scrollY ${Math.round(scrollY)}`
      ].join('\n');
    };
    show(); window.addEventListener('resize', show); setInterval(show, 1000);
  }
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
  { const FR = { frameCarousel: '--frCarousel', frameCard: '--frCard', frameBoxCard: '--frBoxCard', shapeFrame: '--shpFrame', cropTitleLine: '--cropTitleLine', btnMake: '--btnMake', boxTri: '--boxTri', studioTitleLine: '--stTitleLine', studioBg: '--studioBg', cropBg: '--cropBg', boxPageBg: '--boxPageBg', archBg: '--archBg', boxCellBg: '--boxCellBg', studioPanel: '--studioPanel', studioTab: '--studioTab', studioTabOn: '--studioTabOn',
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
  { const n = 14, pts = []; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i / (n * 2) * Math.PI * 2, r = i % 2 ? 5.2 : 9.4; pts.push(`${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`); } $('#starIcon').setAttribute('d', 'M' + pts.join('L') + 'Z'); }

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

  /* ---------- じどうで分けた box(場所の種類・色・質感) ---------- */
  //  集めた charm を、撮った場所の種類(駅・公園・お店など)と、見た目(色・質感)で自動で分ける。
  //  見た目の分析は端末の中だけで行う。場所の種類は、緯度経度から OpenStreetMap で調べる。
  const isAuto = id => typeof id === 'string' && id.startsWith('auto:');
  let autoSets = {}, autoNames = {}, autoList = [];
  // OpenStreetMap の分類 → 場所の種類
  function placeKind(j) {
    const c = j.category || j.class || '', t = j.type || '', a = j.address || {};
    if (c === 'railway' || c === 'public_transport' || /station|platform|halt/.test(t) || a.railway) return '駅・電車';
    if (c === 'leisure' || c === 'natural' || c === 'waterway' || /park|garden|forest|grass|wood|water|beach/.test(t) || a.park || a.leisure) return '公園・自然';
    if (c === 'shop' || /restaurant|cafe|fast_food|marketplace|bar|pub|mall|supermarket|convenience/.test(t) || a.shop) return 'お店';
    if (/school|university|college|kindergarten/.test(t)) return '学校';
    if (/place_of_worship|shrine|temple/.test(t) || c === 'historic' || c === 'tourism') return '寺社・名所';
    if (/house|residential|apartments|detached/.test(t) || a.house_number && !a.shop) return '家・住宅街';
    if (c === 'highway' || /road|street|footway|path|crossing|parking/.test(t)) return '道・街なか';
    return '街なか';
  }
  let geoBusy = Promise.resolve(), geoLast = 0;
  // 地名を調べて charm に書きこむ(OpenStreetMap の決まりに合わせて 1 秒に 1 回まで)
  function lookupPlace(it) {
    if (!it.loc || it.place || !placeOn()) return Promise.resolve();
    geoBusy = geoBusy.then(async () => {
      const wait = 1100 - (Date.now() - geoLast); if (wait > 0) await sleep(wait);
      geoLast = Date.now();
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${it.loc.lat}&lon=${it.loc.lng}&zoom=18&addressdetails=1&accept-language=ja`);
        if (!r.ok) return;
        const j = await r.json(), a = j.address || {};
        it.place = {
          kind: placeKind(j),
          name: j.name || '',
          area: a.neighbourhood || a.quarter || a.suburb || a.city_district || a.town || a.village || a.city || ''
        };
        await put('items', it);
      } catch (er) { /* つながらないときは、あとでもう一度 */ }
    });
    return geoBusy;
  }
  // 見た目の特徴(色と質感)を charm の画像から計算する(端末の中だけ)
  async function lookOf(it) {
    if (it.feat) return it.feat;
    try {
      const im = await loadImg(it.img), N = 64, c = document.createElement('canvas'); c.width = c.height = N;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0, N, N);
      const d = x.getImageData(0, 0, N, N).data, bins = new Array(6).fill(0), L = new Float32Array(N * N);
      let n = 0, chrom = 0, lsum = 0, ed = 0, en = 0;
      for (let i = 0; i < N * N; i++) {
        const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255, al = d[i * 4 + 3];
        L[i] = al > 128 ? .3 * r + .59 * g + .11 * b : -1;
        if (al <= 128) continue;
        n++;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn;
        lsum += l;
        const s = dd ? dd / (1 - Math.abs(2 * l - 1)) : 0;
        if (s > .25 && l > .12 && l < .92) {
          chrom++;
          let h = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h = (h * 60 + 360) % 360;
          bins[h < 15 || h >= 345 ? 0 : h < 45 ? 1 : h < 70 ? 2 : h < 170 ? 3 : h < 260 ? 4 : 5]++;
        }
      }
      for (let y = 0; y < N - 1; y++) for (let xx = 0; xx < N - 1; xx++) {
        const i = y * N + xx, a = L[i], b1 = L[i + 1], b2 = L[i + N];
        if (a < 0 || b1 < 0 || b2 < 0) continue;
        ed += Math.abs(a - b1) + Math.abs(a - b2); en++;
      }
      const ml = n ? lsum / n : .5, edge = en ? ed / en / 2 : 0;
      let color;
      if (!n || chrom / n < .3) color = ml > .7 ? 'しろ' : ml < .3 ? 'くろ' : 'グレー';
      else {
        const k = bins.indexOf(Math.max(...bins));
        color = ['あか', ml < .42 ? 'ちゃいろ' : 'オレンジ', 'きいろ', 'みどり', 'あお', 'むらさき・ピンク'][k];
      }
      const tex = edge < .035 ? 'なめらか' : edge > .085 ? 'ざらざら' : 'もよう';
      it.feat = { color, tex, edge: +edge.toFixed(3) };
      put('items', it);
      return it.feat;
    } catch (er) { return null; }
  }
  // 全部の charm を分けなおす
  async function buildAuto(items) {
    items = items || await getAll('items');
    const sets = {}, names = {}, add = (id, name, it) => { (sets[id] ||= new Set()).add(it.id); names[id] = name; };
    for (const it of items) {
      if (it.place && it.place.kind) add('auto:place:' + it.place.kind, '場所:' + it.place.kind, it);
      const f = await lookOf(it);
      if (f) { add('auto:color:' + f.color, '色:' + f.color, it); if (f.tex !== 'もよう') add('auto:tex:' + f.tex, '質感:' + f.tex, it); }
    }
    autoSets = sets; autoNames = names;
    autoList = Object.keys(sets).map(id => ({ id, name: names[id], n: sets[id].size, kind: id.split(':')[1] }))
      .sort((a, b) => (a.kind === 'place' ? 0 : 1) - (b.kind === 'place' ? 0 : 1) || b.n - a.n);
    // 地名がまだの charm は、あとで少しずつ調べる
    items.filter(it => it.loc && !it.place).slice(0, 20).forEach(it => lookupPlace(it));
    return autoList;
  }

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
    if (!isAuto(curBox) && !boxes.some(b => b.id === curBox)) curBox = 'main';
    return boxes;
  }
  const boxLabel = id => isAuto(id) ? (autoNames[id] || id.split(':').pop()) : (boxes.find(b => b.id === id) || { name: 'main' }).name;
  const inBox = (it, id) => id === 'all' || (isAuto(id) ? !!(autoSets[id] && autoSets[id].has(it.id)) : (it.boxes || [it.box || 'main']).includes(id));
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
    ['alBox', 'shBox'].forEach(id => {
      const s = $('#' + id), keep = s.value;
      s.innerHTML = '<option value="all">すべて</option>' + boxes.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
      s.value = [...s.options].some(o => o.value === keep) ? keep : 'all';
    });
  }

  /* ---------- 画面遷移 ---------- */
  const BAR = new Set([]); // 下バナーはどの画面にも出さない(戻したいときは 'home','box','archive','studio' を入れる)
  const closePops = () => { $('#boxMenu').hidden = true; $('#boxPick').hidden = true; $('#menuSheet').hidden = true; $('#boxBtn').style.visibility = ''; };
  let fromStudio = false; // studio の「+」から charm を作りにきたとき
  const show = id => {
    if (!['shoot', 'crop', 'studio'].includes(id)) fromStudio = false;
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
    if (id === 'studio') initStudio();
    if (id === 'chars') renderChars();
  };
  on('#goCharm', () => show('shoot'));
  // 左上のロゴをタップすると、4つのボタンがちょこっと震える
  on('#homeLogo', () => {
    $$('#home .blob').forEach((b, i) => b.animate([
      { transform: 'none' }, { transform: 'rotate(-3deg) scale(1.02)' }, { transform: 'rotate(2.5deg)' },
      { transform: 'rotate(-1.5deg)' }, { transform: 'rotate(.8deg)' }, { transform: 'none' }
    ], { duration: 520, delay: i * 40, easing: 'ease-out' }));
  });
  on('#goBox', () => show('box'));
  on('#goStudio', () => openStudio());
  on('#goArchive', () => show('archive'));
  on('#shootClose', () => show(fromStudio ? 'studio' : 'home'));
  on('#shootBlob', () => show(fromStudio ? 'studio' : 'home'));
  on('#cropClose', () => { if (editItem) { editItem = null; show('box'); } else show('shoot'); });
  on('#cropBlob', () => show('home'));
  on('#goCal', () => show('calendar'));
  on('#calBack', () => show('box'));
  on('#archBlob', () => show('album'));
  ['box', 'arch', 'studio'].forEach(n => on(`#${n}Back`, () => show('home')));
  ['album', 'sheet', 'chars'].forEach(n => on(`#${n}Back`, () => show('archive')));
  // 下バナー
  on('#navHome', () => show('home'));
  on('#navCharm', () => show('shoot'));
  const openMenu = () => { const m = $('#menuSheet'); m.classList.remove('closing'); m.hidden = false; document.documentElement.classList.add('menuOpen'); };
  // 閉じるときは札が上にすっと戻ってから消える
  const closeMenu = () => {
    const m = $('#menuSheet');
    if (m.hidden || m.classList.contains('closing')) return;
    m.classList.add('closing');
    setTimeout(() => { m.hidden = true; m.classList.remove('closing'); document.documentElement.classList.remove('menuOpen'); }, 300);
  };
  on('#navMenu', openMenu);
  on('#hamburger', openMenu);
  on('#msBg', closeMenu);
  on('#menuClose', closeMenu);
  // 項目をタップ → ぷるっと揺れてから画面を切り替える
  //  iPhone では札そのものにタップが届かないことがあるので、札の並んだ面全体で受けて、
  //  指の位置にある札をさがす(札がなければメニューを閉じる)
  const tagAt = e => {
    const t = e.target.closest && e.target.closest('.mTag');
    if (t) return t;
    const x = e.clientX, y = e.clientY;
    return [...$$('#menuPanel .mTag')].find(m => { const b = m.getBoundingClientRect(); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; });
  };
  const goTag = r => {
    if (r.classList.contains('tap')) return;
    r.classList.add('tap');
    setTimeout(() => { r.classList.remove('tap'); $('#menuSheet').hidden = true; document.documentElement.classList.remove('menuOpen'); show(r.dataset.go); }, 280);
  };
  let tagDown = null;
  $('#menuPanel').addEventListener('pointerdown', e => { tagDown = tagAt(e) || null; });
  $('#menuPanel').addEventListener('pointerup', e => {
    const r = tagAt(e);
    if (r && r === tagDown) goTag(r);
    tagDown = null;
  });
  $('#menuPanel').addEventListener('click', e => { const r = tagAt(e); r ? goTag(r) : closeMenu(); });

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
  // ライブラリ:ボタンの上に見えない input をかさねてあるので、タップがそのまま写真えらびになる(iPhone でも確実にひらく)
  $('#fileLib').addEventListener('click', () => stopCam());
  const onFile = e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    // カメラで撮った写真はいまの場所、ライブラリの写真は写真に入っている場所
    shotLoc = e.target.id === 'fileCam' ? hereLoc() : exifLoc(f);
    loadForCrop(f);
  };
  $('#fileCam').onchange = onFile;
  $('#fileLib').onchange = onFile;

  /* ---------- 形状ジェネレータ(0〜1に正規化) ---------- */
  const SHAPES = {
    circle: () => Array.from({ length: 64 }, (_, i) => { const a = i / 64 * Math.PI * 2; return [.5 + Math.cos(a) * .5, .5 + Math.sin(a) * .5]; }),
    square: () => [[0, 0], [1, 0], [1, 1], [0, 1]],
    triangle: () => [[.5, .02], [1, .98], [0, .98]],
    hexagon: () => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return [.5 + Math.cos(a) * .5, .5 + Math.sin(a) * .5]; }),
    flower: () => Array.from({ length: 160 }, (_, i) => { const a = i / 160 * Math.PI * 2, r = .42 + .08 * Math.abs(Math.cos(5 * a)); return [.5 + Math.cos(a) * r, .5 + Math.sin(a) * r]; }),
    star: () => { const n = 14, p = []; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i / (n * 2) * Math.PI * 2, r = i % 2 ? .3 : .5; p.push([.5 + Math.cos(a) * r, .5 + Math.sin(a) * r]); } return p; }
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
  let editItem = null; // BOX から「へんしゅう」している charm(null なら新しく作る)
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
  /* ---------- 撮影した場所(config.js の RECORD_PLACE) ---------- */
  //  ・カメラで撮ったとき:いまの位置を記録
  //  ・ライブラリの写真:写真に位置情報(EXIF)が入っていればそれを使う
  //  ・写真そのものはどこにも送らない。地名を調べるときだけ、緯度経度を OpenStreetMap に送る
  let shotLoc = null; // Promise<{lat,lng}|null>
  const placeOn = () => window.RECORD_PLACE !== false;
  function hereLoc() {
    if (!placeOn() || !navigator.geolocation) return Promise.resolve(null);
    return new Promise(res => {
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) }),
        () => res(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
    });
  }
  // JPEG の EXIF から GPS を読む(無ければ null)
  async function exifLoc(file) {
    try {
      if (!placeOn()) return null;
      const b = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
      if (b.getUint16(0) !== 0xFFD8) return null;
      let o = 2;
      while (o + 4 < b.byteLength) {
        const mk = b.getUint16(o), len = b.getUint16(o + 2);
        if (mk === 0xFFE1 && b.getUint32(o + 4) === 0x45786966) {
          const t = o + 10, le = b.getUint16(t) === 0x4949;
          const u16 = x => b.getUint16(t + x, le), u32 = x => b.getUint32(t + x, le);
          const ifd = (x, want) => { const n = u16(x); for (let i = 0; i < n; i++) { const e = x + 2 + i * 12; if (u16(e) === want) return e; } return -1; };
          const g = ifd(u32(4), 0x8825); if (g < 0) return null;
          const gp = u32(g + 8);
          const rat = (e) => { const off = u32(e + 8); const r = k => u32(off + k * 8) / u32(off + k * 8 + 4); return r(0) + r(1) / 60 + r(2) / 3600; };
          const la = ifd(gp, 2), lo = ifd(gp, 4), laR = ifd(gp, 1), loR = ifd(gp, 3);
          if (la < 0 || lo < 0) return null;
          let lat = rat(la), lng = rat(lo);
          if (laR >= 0 && b.getUint8(laR + 8 + t) === 83) lat = -lat;
          if (loR >= 0 && b.getUint8(loR + 8 + t) === 87) lng = -lng;
          if (!isFinite(lat) || !isFinite(lng) || (!lat && !lng)) return null;
          return { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
        }
        if ((mk & 0xFF00) !== 0xFF00) break;
        o += 2 + len;
      }
    } catch (er) { /* 読めなければ場所なし */ }
    return null;
  }

  function snap() {
    const v = document.getElementById('camVideo');
    if (!camStream || !v.videoWidth) { document.getElementById('fileCam').click(); return; }
    shotLoc = hereLoc();
    // 枠に見えている範囲だけを切り出す(映像は枠いっぱいに拡大して表示している)
    const a = document.getElementById('camArea');
    const vw = v.videoWidth, vh = v.videoHeight, aw = a.clientWidth, ah = a.clientHeight;
    const k = Math.max(aw / vw, ah / vh), sw = aw / k, sh = ah / k;
    const c = document.createElement('canvas'); c.width = Math.round(sw); c.height = Math.round(sh);
    c.getContext('2d').drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    c.toBlob(b => { if (b) { stopCam(); loadForCrop(b); } }, 'image/jpeg', 0.92);
  }

  function loadForCrop(file) {
    editItem = null;
    const url = URL.createObjectURL(file);
    img.onload = () => {
      show('crop');
      $('#dateOut').textContent = todayLong();
      $('#titleIn').value = '';
      requestAnimationFrame(initCrop);
    };
    img.src = url;
  }

  // BOX の charm を、もとの写真から切り抜きなおす
  function editCharm(it) {
    editItem = it;
    img.onload = () => {
      show('crop');
      $('#dateOut').textContent = longDate(it.date);
      $('#titleIn').value = it.notice || '';
      requestAnimationFrame(() => { initCrop(); if (it.shape && SHAPES[it.shape] || it.shape === 'free') setMode(it.shape); });
    };
    img.src = it.orig || it.img;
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
    chosenBoxes = !editItem && fromStudio && st.box !== 'all' ? new Set([st.box]) : editItem ? new Set((editItem.boxes && editItem.boxes.length ? editItem.boxes : [editItem.box || 'main']).filter(id => boxes.some(b => b.id === id))) : new Set([curBox === 'all' || isAuto(curBox) ? 'main' : curBox]);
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
      setTimeout(() => { m.textContent = '( ほぞんする )'; }, 1400);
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

    if (editItem) {
      // へんしゅう:同じ charm を上書き(日付・時間・もとの写真はそのまま)
      Object.assign(editItem, { img: c.toDataURL('image/png'), shape: mode, box: chosenBox, boxes: picked, notice: $('#titleIn').value.trim() });
      if (!editItem.orig) editItem.orig = img.src;
      await put('items', editItem);
      editItem = null; g = null;
      show('box');
      return;
    }
    // 元画像(アルバム用)も保存
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const oc = document.createElement('canvas');
    oc.width = Math.round(img.naturalWidth * k); oc.height = Math.round(img.naturalHeight * k);
    oc.getContext('2d').drawImage(img, 0, 0, oc.width, oc.height);

    const now = new Date();
    const newIt = {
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
    };
    // 場所(調べている途中なら少しだけ待つ。間に合わなければ場所なし)
    const loc = shotLoc ? await Promise.race([shotLoc, sleep(4000).then(() => null)]) : null;
    shotLoc = null;
    if (loc) newIt.loc = loc;
    await put('items', newIt);
    if (loc) lookupPlace(newIt); // 地名はあとから(待たない)
    g = null;
    if (fromStudio) {
      // studio から来たときは studio にもどって、作った charm をそのまま置く
      fromStudio = false;
      if (!picked.includes(st.box) && st.box !== 'all') st.box = chosenBox;
      show('studio'); addPiece(newIt);
      return;
    }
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
    const pl = it.place ? (it.place.name || it.place.area) : '';
    $('#bcDate').textContent = longDate(it.date) + (pl ? ` ・ ${pl}` : '');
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
  // charm を へんしゅう(切り抜きの形・title・box をやりなおす)
  on('#bcEdit', () => { if (!cardItem) return; const it = cardItem; closeCard(false); editCharm(it); });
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
    if (isAuto(curBox) || !autoList.length) await buildAuto(all);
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
    const go = id => { curBox = id; saveCur(); pick.hidden = true; renderBox(); };
    const list = $('#pickList');
    renderRows(list, curBox, go, go);
    // じどうで分けた box
    if (!autoList.length) return;
    const h = document.createElement('div'); h.className = 'mpHead'; h.textContent = 'じどうで分けた box';
    list.appendChild(h);
    const top = autoList.find(a => a.kind === 'place');
    if (top) { const s = document.createElement('div'); s.className = 'mpNote'; s.textContent = `よく集めている場所は「${top.name.slice(3)}」`; list.appendChild(s); }
    autoList.forEach(a => {
      const r = document.createElement('div');
      r.className = 'mpRow auto' + (a.id === curBox ? ' on' : '');
      r.textContent = `${a.name} (${a.n})`;
      r.onclick = e => { e.stopPropagation(); go(a.id); };
      list.appendChild(r);
    });
  }
  $('#boxSel').onclick = async e => {
    e.stopPropagation();
    if (!pick.hidden) { pick.hidden = true; return; }
    await loadBoxes(); await buildAuto(); renderPick(); pick.hidden = false;
  };
  $('#box').addEventListener('pointerdown', e => { if (!pick.hidden && !e.target.closest('#boxPick') && !e.target.closest('#boxSel')) pick.hidden = true; });

  /* ---------- 詳細 ---------- */
  let current = null; // {type:'item'|'char', obj}
  function openDetailX(type, obj) {
    current = { type, obj };
    // ほぞん用の画像を先に作っておく(タップした瞬間に共有シートを開けるように)
    { const cur = current;
      if (type === 'work' && window.PRINT_LOOK !== false) {
        loadImg(obj.img).then(im => { const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; c.getContext('2d').drawImage(im, 0, 0); return new Promise(r => printLook(c).toBlob(r, 'image/png')); }).then(b => { if (b) cur.blob = b; }).catch(() => {});
      } else fetch(obj.img).then(r => r.blob()).then(b => { cur.blob = b; }).catch(() => {});
    }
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
    $('#dEdit').hidden = type !== 'work'; // 作品はいつでも編集しなおせる
    // ARCHIVE から開いたときは、BOX と同じ下から出るカードで見せる
    const asCard = $('.screen.active') && $('.screen.active').id === 'archive' && type !== 'char';
    $('#detail').classList.toggle('asCard', !!asCard);
    if (asCard) { $('#dNotice').textContent = obj.notice || ''; $('#dDate').textContent = longDate(obj.date); }
    $('#dDel').textContent = asCard ? '( けす )' : 'けす'; $('#dDl').textContent = asCard ? '( ほぞん )' : 'ほぞん'; $('#dEdit').textContent = asCard ? '( へんしゅう )' : 'へんしゅう';
    $('#detail').hidden = false;
  }
  on('#dEdit', () => { if (current && current.type === 'work') { $('#detail').hidden = true; editWork(current.obj); } });
  on('#dClose', () => { $('#detail').hidden = true; });
  $('#detail').onclick = e => { if (e.target.id === 'detail') $('#detail').hidden = true; };
  on('#dDel', async () => {
    if (!current || !confirm('これを削除しますか?')) return;
    await del(current.type === 'item' ? 'items' : current.type === 'work' ? 'works' : 'chars', current.obj.id);
    $('#detail').hidden = true;
    const active = $('.screen.active').id;
    if (active === 'box') renderBox(); else if (active === 'calendar') renderCalendar(); else if (active === 'chars') renderChars(); else if (active === 'archive') renderArchive();
  });
  // ほぞん:アルバムと同じ(iPhone は共有シート →「画像を保存」で写真アプリへ)
  on('#dDl', async () => {
    if (!current) return;
    const cur = current, kind = cur.type === 'work' ? 'collage' : cur.type === 'item' ? 'charm' : cur.type;
    const blob = cur.blob || await fetch(cur.obj.img).then(r => r.blob());
    const ext = /jpe?g/.test(blob.type) ? 'jpg' : 'png';
    saveBlobs([{ blob, name: `${kind}_${cur.obj.date || cur.obj.id}.${ext}` }]);
  });

  /* ---------- ダウンロード ---------- */
  function downloadURL(url, name) {
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  // iPhone では共有シートを開く →「画像を保存」で写真アプリに入る。使えない端末では今までどおりダウンロード
  async function saveBlobs(files) {
    const fs = files.map(f => new File([f.blob], f.name, { type: f.blob.type || 'image/png' }));
    if (navigator.canShare && navigator.share) {
      let ok = false;
      try { ok = navigator.canShare({ files: fs }); } catch (e) { ok = false; }
      if (ok) {
        try { await navigator.share({ files: fs }); }
        catch (e) { if (!e || e.name !== 'AbortError') alert('うまくほぞんできませんでした。\nもう一度ためすか、1まいずつほぞんしてね。'); }
        return;
      }
      if (files.length > 1) { alert('まとめてほぞんできませんでした。\n1まいずつほぞんしてね。'); return; }
    }
    for (const f of files) {
      const u = URL.createObjectURL(f.blob);
      downloadURL(u, f.name);
      setTimeout(() => URL.revokeObjectURL(u), 3000);
      await sleep(400);
    }
  }
  const canvasJpeg = cv => new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92));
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
        ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="dow">${d}</div>`).join('');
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
    const tm = ctx.getTransform ? ctx.getTransform() : null, sc = (tm && Math.hypot(tm.a, tm.b)) || 1, tw = dw * sc, th = dh * sc; // 実際に描かれるピクセル数(回転していても正しく)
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

  // 作品に使った charm の元写真(なければ切り抜いた charm)
  async function workOrigins(w) {
    const ids = w.used || (w.collage ? [...new Set(w.collage.pieces.map(p => p.itemId).filter(Boolean))] : []);
    if (!ids.length) return [];
    const items = await getAll('items'), out = [];
    for (const id of ids.slice(0, 12)) {
      const it = items.find(i => i.id === id); if (!it) continue;
      try { out.push(await loadImg(it.orig || it.img)); } catch (er) { /* 読めないものはとばす */ }
    }
    return out;
  }
  // 画像を枠の中にできるだけ大きく、きれいにならべる
  function drawGrid(ctx, ims, X, Y, W, H) {
    const n = ims.length, gap = 14;
    let best = { c: 1, s: 0 };
    for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), s = Math.min((W - gap * (c - 1)) / c, (H - gap * (r - 1)) / r); if (s > best.s) best = { c, s }; }
    const c = best.c, r = Math.ceil(n / c), cw = (W - gap * (c - 1)) / c, chh = (H - gap * (r - 1)) / r;
    const cell = Math.min(cw, chh), gw = c * cell + gap * (c - 1), gh = r * cell + gap * (r - 1);
    const ox = X + (W - gw) / 2, oy = Y + (H - gh) / 2;
    ims.forEach((im, i) => {
      const cx = ox + (i % c) * (cell + gap), cy = oy + Math.floor(i / c) * (cell + gap);
      const k = Math.min(cell / im.width, cell / im.height), w = im.width * k, h = im.height * k;
      drawFit(ctx, im, cx + (cell - w) / 2, cy + (cell - h) / 2, w, h);
    });
  }

  // 写真を枠の中にバランスよくちらす(ふち・影なし、できるだけ重ならないように)
  function drawScatter(ctx, ims, X, Y, W, H) {
    const n = ims.length; if (!n) return;
    if (n === 1) {
      const im = ims[0], k = Math.min(W * .92 / im.width, H * .92 / im.height), w = im.width * k, h = im.height * k;
      ctx.save(); ctx.translate(X + W / 2, Y + H / 2);
      drawFit(ctx, im, -w / 2, -h / 2, w, h); ctx.restore();
      return;
    }
    // マス目の分け方は、写真がいちばん大きく入るものをえらぶ
    let best = { c: 1, r: n, s: -1 };
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c), cw = W / c, ch = H / r;
      const s = ims.reduce((t, im) => { const k = Math.min(cw / im.width, ch / im.height); return t + im.width * im.height * k * k; }, 0);
      if (s > best.s) best = { c, r, s };
    }
    const { c, r } = best, cw = W / c, ch = H / r, G = 10; // G = 写真どうしのすきま
    const cells = shuffle(Array.from({ length: c * r }, (_, i) => i)).slice(0, n);
    ims.forEach((im, i) => {
      const cell = cells[i], col = cell % c, row = Math.floor(cell / c);
      const a = 0, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
      // 回したときの大きさがマスにおさまる大きさ(× ばらつき)
      const kFit = Math.min((cw - G) / (im.width * ca + im.height * sa), (ch - G) / (im.width * sa + im.height * ca));
      const k = kFit * rnd(.8, 1), w = im.width * k, h = im.height * k;
      const bw = w * ca + h * sa, bh = w * sa + h * ca;
      // マスの中のあまりの分だけ、ずらしてランダムに
      const cx = X + cw * col + G / 2 + bw / 2 + Math.random() * Math.max(0, cw - G - bw);
      const cy = Y + ch * row + G / 2 + bh / 2 + Math.random() * Math.max(0, ch - G - bh);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
      drawFit(ctx, im, -w / 2, -h / 2, w, h); ctx.restore();
    });
  }

  // 印刷ずれ風の加工(リソグラフっぽく):色の版を少しずらす + 紙の色み + こまかい粒
  //  ・緑の版はずらさないので、charm の形や細かい模様はくずれない
  //  ・config.js の PRINT_LOOK = false で切れる / PRINT_SHIFT・PRINT_GRAIN で強さを変えられる
  // 端末に保存するときだけ使う:もとのキャンバスはそのままにして、加工したコピーを返す
  function printed(src) {
    if (window.PRINT_LOOK === false || !src || !src.width) return src;
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    return printLook(c);
  }
  function printLook(c) {
    if (window.PRINT_LOOK === false || !c || !c.width) return c;
    const W = c.width, H = c.height, x = c.getContext('2d', { willReadFrequently: true });
    const src = x.getImageData(0, 0, W, H), a = src.data, out = x.createImageData(W, H), o = out.data;
    const d = Math.max(1, Math.round(W / 450 * (window.PRINT_SHIFT == null ? .5 : window.PRINT_SHIFT))); // ずれの大きさ
    const rx = -d, ry = Math.round(-d * .5), bx = d, by = Math.round(d * .6); // 赤の版は左上へ、青の版は右下へ
    const G = 7 * (window.PRINT_GRAIN == null ? .5 : window.PRINT_GRAIN); // 粒の強さ
    for (let y = 0; y < H; y++) {
      const yr = Math.min(H - 1, Math.max(0, y + ry)), yb = Math.min(H - 1, Math.max(0, y + by));
      for (let xx = 0; xx < W; xx++) {
        const i = (y * W + xx) * 4;
        const ir = (yr * W + Math.min(W - 1, Math.max(0, xx + rx))) * 4, ib = (yb * W + Math.min(W - 1, Math.max(0, xx + bx))) * 4;
        const n = (Math.random() - .5) * G;
        // 紙の色み:白いところほど少しクリームに
        o[i] = a[ir] + n;
        o[i + 1] = a[i + 1] * .996 + n;
        o[i + 2] = a[ib + 2] * .978 + n;
        o[i + 3] = a[i + 3];
      }
    }
    x.putImageData(out, 0, 0);
    return c;
  }

  // 1ページ=1つ(charm か 作品)
  async function drawPage(e, from, to) {
    const TXT = alTxt === 'random' ? AL_TXT[Math.floor(Math.random() * AL_TXT.length)] : alTxt; // 文字の色(「color」で選んだ色)
    const W = 1196, H = 848, S = 2; // 2倍の解像度で描く(ほぞんした画像もくっきり)
    const c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    c._txt = TXT; // 画面に出すときの枠も同じ色にする
    const x = c.getContext('2d'); x.scale(S, S);
    // 背景は白・枠はなし
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);

    const setFont = (px, ls = 2) => { x.font = `500 ${px}px ${FONT}`; try { x.letterSpacing = ls + 'px'; } catch (er) { /* 未対応は無視 */ } };
    // ことばを左はしから右はしまで、同じすき間でならべる
    const spread = (words, x0, x1, y) => {
      x.textAlign = 'left';
      const ws = words.map(t => x.measureText(t).width), gap = (x1 - x0 - ws.reduce((a, b) => a + b, 0)) / Math.max(1, words.length - 1);
      let cx = x0; words.forEach((t, i) => { x.fillText(t, cx, y); cx += ws[i] + gap; });
    };
    x.fillStyle = TXT; x.textBaseline = 'alphabetic';
    // 上:the everyday discovery & creation app(横いっぱいに)
    setFont(18); spread(['the', 'everyday', 'discovery', '&', 'creation', 'app'], 35, 1171, 41);

    // 左:元写真(作品のときは、使った charm の元写真をランダムに重ねる)
    const bx0 = 48, by0 = 128, bw = 496, bh = 596;
    if (e.kind === 'work') {
      const ims = await workOrigins(e);
      if (ims.length) drawScatter(x, ims, bx0, by0, bw, bh);
    } else {
      const photo = await loadImg(e.orig || e.img);
      // 写真のわくの中で、たて・よこ ともに真ん中にそろえる
      const k = Math.min(bw / photo.width, bh / photo.height), pw = photo.width * k, ph = photo.height * k;
      drawFit(x, photo, bx0 + (bw - pw) / 2, by0 + (bh - ph) / 2, pw, ph);
    }

    // 右:title と charm(作品のときは完成したコラージュ)
    setFont(18); x.fillStyle = TXT; x.textAlign = 'left';
    x.fillText('title:', 634, 141); // 写真の上のはしにそろえる
    const lx = 634 + x.measureText('title:').width + 14;
    wrapText(x, e.notice || '', 1160 - lx, 3).forEach((l, i) => x.fillText(l, lx, 141 + i * 28));
    if (e.kind === 'work') {
      const wk = await loadImg(e.img), wk2 = Math.min(420 / wk.width, 440 / wk.height);
      const ww = wk.width * wk2, wh = wk.height * wk2;
      drawFit(x, wk, 884 - ww / 2, 467 - wh / 2, ww, wh);
    } else {
      const cut = await loadImg(e.img), ck = Math.min(330 / cut.width, 330 / cut.height);
      const cw = cut.width * ck, ch = cut.height * ck;
      drawFit(x, cut, 884 - cw / 2, 467 - ch / 2, cw, ch);
    }
    // 下:charm box archive / 日付
    setFont(18); x.fillStyle = TXT;
    spread(['charm', 'box', 'archive'], 35, 555, 820);
    x.textAlign = 'right'; x.fillText(longDate(e.date), 1151, 822);
    try { x.letterSpacing = '0px'; } catch (er) { /* noop */ }
    return c;
  }

  // 何を入れるか(charm / 作品 / どちらも)
  let alKind = 'both';
  $$('#alKinds button').forEach(b => { b.onclick = () => { alKind = b.dataset.k; $$('#alKinds button').forEach(x => x.classList.toggle('on', x === b)); if (alMode !== 'album' && cdSrc === 'pick') renderCdPick(); }; });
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
    if (alMode !== 'album') return makeCards(); // ポストカード / シール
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
        const name = `album_${from}_${to}_${i + 1}.jpg`;
        const blob = await canvasJpeg(cv); // アルバムは加工しない
        alPages.push({ blob, name });
        const wrap = document.createElement('div'); wrap.className = 'outCard';
        const pv = previewCanvas(cv, out.clientWidth || 330);
        pv.style.borderColor = cv._txt; // 枠は文字と同じ色
        wrap.appendChild(pv);
        cv.width = cv.height = 0; // 大きいキャンバスはもう使わない(メモリをあける)
        const sv = document.createElement('button'); sv.className = 'gSave'; sv.textContent = 'このページをほぞん';
        sv.onclick = () => saveBlobs([{ blob, name }]);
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
     ふりかえる:ポストカード / シール(charm をちらして、下に日付の数字)
     ===================================================================== */
  const AL_TXT = ['#D3A236', '#e5435d', '#ed553e', '#ff91c7', '#7a9dff', '#12a6e2', '#74DFB2', '#8fd63c', '#55A14B', '#8A5BB5', '#000000']; // アルバムの文字の色
  let alTxt = '#D3A236';
  const CD_COLORS = ['#e6f4ff', '#f9ffe6', '#ffe6f1', '#caffe4', '#fff6d6', '#ffffff', '#7a9dff', '#ff91c7', '#74DFB2', '#f9eb5c', '#ed553e', '#000000'];
  let alMode = 'album', cdSrc = 'range', cdColor = '#e6f4ff', cdLay = 'random', cdLast = null;
  const cdPicked = new Set();
  const lum = hex => { const [r, g, b] = [1, 3, 5].map(o => parseInt(hex.slice(o, o + 2), 16) / 255); return .299 * r + .587 * g + .114 * b; };
  // 色を1つの色にぬりかえた画像(暗い背景のときのロゴなど)
  function tinted(im, sx, sy, sw, sh, color) {
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const x = c.getContext('2d'); x.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, sw, sh);
    return c;
  }
  // 重ならないように、ちらしておく
  function cardLayout(ims, RX, RY, RW, RH, mode, avoid = []) {
    const n = ims.length, LBL = 62, M = 22;
    const ar = im => im.height / im.width;
    if (mode === 'neat') {
      // ジグザグにならべる(2〜3列)
      const c = n <= 4 ? 2 : n <= 9 ? 3 : 4, r = Math.ceil(n / c), cw = RW / c, ch = RH / r;
      return ims.map((im, i) => {
        const row = Math.floor(i / c), col = i % c, a = ar(im);
        const sz = Math.min(cw * .78, (ch - LBL) * .86) * rnd(.82, 1);
        const w = a > 1 ? sz / a : sz, h = w * a;
        const shift = (row % 2 ? 1 : -1) * cw * .12;
        return { im, w, h, x: RX + cw * (col + .5) + shift + rnd(-10, 10), y: RY + ch * (row + .5) - LBL / 2 + rnd(-10, 10), r: rnd(-4, 4) };
      });
    }
    // ランダム:大きさはほぼ一定で、全体にまんべんなく(ゆるいマス目 + 少しのゆらぎ)
    if (!n) return [];
    // 行の数は、charm がいちばん大きく入るものをえらぶ
    let best = null;
    for (let r = 1; r <= n; r++) {
      const c = Math.ceil(n / r), sz = Math.min(RW / c, RH / r - LBL) * .8;
      if (!best || sz > best.sz) best = { r, c, sz };
    }
    const { r } = best, rowH = RH / r, order = shuffle(ims.map((im, i) => i)), out = [];
    let k = 0;
    for (let row = 0; row < r; row++) {
      const m = Math.floor(n / r) + (row < n % r ? 1 : 0), cw = RW / m; // 行ごとの数をそろえて、横いっぱいに
      for (let j = 0; j < m; j++, k++) {
        const i = order[k], im = ims[i], a = ar(im);
        // 面積がそろうように(たて長・よこ長でも見た目の大きさが同じ)
        let w = best.sz / Math.sqrt(a), h = w * a;
        const f = Math.min(1, cw * .86 / w, (rowH - LBL) * .86 / h); w *= f; h *= f;
        const jx = Math.max(0, cw - w) * .28, jy = Math.max(0, rowH - LBL - h) * .28;
        out[i] = { im, w, h, x: RX + cw * (j + .5) + rnd(-jx, jx), y: RY + rowH * (row + .5) - LBL / 2 + rnd(-jy, jy), r: rnd(-6, 6) };
      }
    }
    return out;
  }
  // 背景の色に合う文字の色(同じ色みで、こくした色。白など色みがないときはグレー)
  function inkFor(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < .02) return '#555555';
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
    // 黄色〜緑は明るく見えやすいので少しこいめに
    const L = h > 40 && h < 170 ? .32 : .42, S = Math.min(.75, Math.max(.45, d / (1 - Math.abs(mx + mn - 1)) * .7));
    return `hsl(${Math.round(h)},${Math.round(S * 100)}%,${Math.round(L * 100)}%)`;
  }
  async function drawCard(items, from, to, bg, sticker) {
    const W = 1000, H = 1480, S = 1.2; // ポストカード(100×148mm)・約300dpi
    const c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    const x = c.getContext('2d'); x.scale(S, S);
    const dark = lum(bg) < .5, ink = dark ? '#ffffff' : inkFor(bg), letter = lum(bg) > .95 ? '#e6f4ff' : dark ? 'rgba(255,255,255,.9)' : '#ffffff';
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const setFont = (px, w = 700, ls = 0) => { x.font = `${w} ${px}px ${FONT}`; try { x.letterSpacing = ls + 'px'; } catch (er) { /* 未対応は無視 */ } };
    // ロゴ(左上)
    const logo = await assetImg('homeLogo');
    if (logo) {
      const lb = opaqueBounds(logo) || { x: 0, y: 0, w: logo.width, h: logo.height }, lw = 222, lh = lw * lb.h / lb.w;
      x.drawImage(tinted(logo, lb.x, lb.y, lb.w, lb.h, ink), 58, 40, lw, lh); // ロゴも文字と同じ色
    } else {
      setFont(30, 500, 2); x.fillStyle = ink; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      ['the everyday', 'discovery', '& creation app'].forEach((t, i) => x.fillText(t, 48, 76 + i * 38));
    }
    // 上の見出し:charm / box / archive、その下に はじまりの日 ― 手描きの線 ― おわりの日
    { x.fillStyle = ink; x.textBaseline = 'middle';
      setFont(21, 500, 3); x.textAlign = 'center';
      [['charm', 415], ['box', 655], ['archive', 898]].forEach(([t, px]) => x.fillText(t, px, 56));
      setFont(15, 500, 2); const yb = 102, a = longDate(from), b = longDate(to);
      x.textAlign = 'left'; x.fillText(a, 365, yb);
      if (from !== to) {
        x.textAlign = 'right'; x.fillText(b, W - 50, yb);
        const l0 = 552, l1 = 765, ly = yb;
        x.strokeStyle = ink; x.globalAlpha = .8; x.lineWidth = 1.5; x.lineCap = 'round'; x.beginPath();
        for (let k = 0; k <= 20; k++) { const xx = l0 + (l1 - l0) * k / 20, yy = ly + Math.sin(k * .8 + rnd(0, .6)) * 1.4 + rnd(-.6, .6); k ? x.lineTo(xx, yy) : x.moveTo(xx, yy); }
        x.stroke(); x.globalAlpha = 1;
      } }
    // charm をちらす
    const ims = [];
    for (const it of items) {
      try {
        // まわりの透明な余白は切り落とす(数字が charm のすぐ下に来るように)
        const im = await loadImg(it.img), b = opaqueBounds(im);
        if (b && (b.w < im.width - 2 || b.h < im.height - 2)) { const t = document.createElement('canvas'); t.width = b.w; t.height = b.h; t.getContext('2d').drawImage(im, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h); ims.push(t); }
        else ims.push(im);
      } catch (er) { ims.push(null); }
    }
    const ok = items.map((it, i) => ({ it, im: ims[i] })).filter(o => o.im);
    const lay = cardLayout(ok.map(o => o.im), 36, 195, W - 72, H - 225, cdLay);
    lay.forEach((p, i) => {
      const it = ok[i].it;
      x.save(); x.translate(p.x, p.y); x.rotate(p.r * Math.PI / 180);
      if (sticker) {
        // シール:まわりに白いふち+うすい切り取り線
        const rr = Math.max(7, p.w * .035);
        const cut = outlined(p.im, p.w, p.h, 'rgba(0,0,0,.28)', rr + 1.6), wt = outlined(p.im, p.w, p.h, '#ffffff', rr);
        x.drawImage(cut, -p.w / 2 - rr - 1.6, -p.h / 2 - rr - 1.6);
        x.drawImage(wt, -p.w / 2 - rr, -p.h / 2 - rr);
      }
      drawHQ(x, p.im, 0, 0, p.im.width, p.im.height, -p.w / 2, -p.h / 2, p.w, p.h);
      x.restore();
      // 日付の数字
      setFont(29, 400, 1); x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'top';
      x.fillText(String(+it.date.slice(8, 10)), p.x + rnd(-12, 12), p.y + p.h / 2 + (sticker ? 20 : 12));
    });
    try { x.letterSpacing = '0px'; } catch (er) { /* noop */ }
    return c;
  }
  // 使う charm
  // ポストカードに入れるもの:charm / コラージュ / りょうほう(「charm・collage・both」でえらぶ)
  async function cardPool() {
    const a = alKind !== 'work' ? await getAll('items') : [], b = alKind !== 'charm' ? await getAll('works') : [];
    return [...a, ...b];
  }
  async function cardItems() {
    const bx = $('#alBox').value || 'all';
    if (cdSrc === 'pick') {
      const items = (await cardPool()).filter(i => cdPicked.has(i.id)).sort(byTime);
      return { items, from: items[0] && items[0].date, to: items.length && items.at(-1).date };
    }
    let from = $('#alFrom').value, to = $('#alTo').value;
    if (from > to) [from, to] = [to, from];
    const items = (await cardPool()).filter(i => i.date >= from && i.date <= to && inBox(i, bx)).sort(byTime);
    return { items, from, to };
  }
  async function renderCdPick() {
    const g = $('#cdPick'); g.innerHTML = '';
    const bx = $('#alBox').value || 'all';
    const items = (await cardPool()).filter(i => inBox(i, bx)).sort(byTime).reverse().slice(0, 120);
    if (!items.length) { g.innerHTML = `<p class="note">まだ ${alKind === 'work' ? 'コラージュ' : 'charm'} がないよ</p>`; return; }
    items.forEach(it => {
      const b = document.createElement('button'); b.className = 'cdCell' + (cdPicked.has(it.id) ? ' on' : '');
      b.innerHTML = `<img src="${it.img}" alt=""><span>${+it.date.slice(8, 10)}</span>`;
      b.onclick = () => { cdPicked.has(it.id) ? cdPicked.delete(it.id) : cdPicked.add(it.id); b.classList.toggle('on'); $('#cdCount').textContent = cdPicked.size ? `${cdPicked.size} こ えらんだ` : ''; };
      g.appendChild(b);
    });
  }
  async function makeCards(reuse) {
    const out = $('#alOut'), btn = $('#alGo');
    out.innerHTML = ''; $('#alTools').hidden = true;
    const src = reuse && cdLast ? cdLast : await cardItems();
    const { items, from, to } = src;
    if (!items.length) { out.innerHTML = `<p class="note">${cdSrc === 'pick' ? '下からえらんでね' : 'この期間にはまだないよ'}</p>`; return; }
    cdLast = src;
    btn.disabled = true;
    try {
      await fontsReady();
      // 1まいに 10こまで。多いときは何まいかにわける
      const pages = Math.ceil(items.length / 10), per = Math.ceil(items.length / pages);
      alPages = [];
      for (let pi = 0; pi < pages; pi++) {
        const part = items.slice(pi * per, (pi + 1) * per);
        const bg = cdColor === 'random' ? CD_COLORS[Math.floor(Math.random() * CD_COLORS.length)] : cdColor;
        const cv = await drawCard(part, part[0].date, part.at(-1).date, bg, alMode === 'sticker');
        const name = `${alMode === 'sticker' ? 'sticker' : 'postcard'}_${from}_${to}_${pi + 1}.jpg`;
        const blob = await canvasJpeg(cv); // ポストカードも加工しない
        alPages.push({ blob, name });
        const wrap = document.createElement('div'); wrap.className = 'outCard';
        wrap.appendChild(previewCanvas(cv, out.clientWidth || 330));
        cv.width = cv.height = 0; // 大きいキャンバスはもう使わない(メモリをあける)
        const sv = document.createElement('button'); sv.className = 'gSave'; sv.textContent = 'このカードをほぞん';
        sv.onclick = () => saveBlobs([{ blob, name }]);
        wrap.appendChild(sv);
        out.appendChild(wrap);
      }
      $('#alTools').hidden = false;
    } catch (er) {
      console.warn(er);
      out.innerHTML = '<p class="note">うまく作れませんでした。もう一度ためしてね。</p>';
    }
    btn.disabled = false;
  }
  // 種類(アルバム / ポストカード / シール)
  $$('#alModes button').forEach(b => { b.onclick = () => {
    alMode = b.dataset.m; $$('#alModes button').forEach(x => x.classList.toggle('on', x === b));
    $('#album').classList.toggle('cardMode', alMode !== 'album');
    $('#alOut').innerHTML = ''; $('#alTools').hidden = true; cdLast = null;
    renderSws();
  }; });
  $$('#cdSrc button').forEach(b => { b.onclick = () => {
    cdSrc = b.dataset.s; $$('#cdSrc button').forEach(x => x.classList.toggle('on', x === b));
    $('#album').classList.toggle('pickMode', cdSrc === 'pick');
    $('#cdPickWrap').hidden = cdSrc !== 'pick';
    if (cdSrc === 'pick') renderCdPick();
  }; });
  $$('#cdLay button').forEach(b => { b.onclick = () => { cdLay = b.dataset.l; $$('#cdLay button').forEach(x => x.classList.toggle('on', x === b)); }; });
  function renderSws() {
    const sw = $('#cdSws'), album = alMode === 'album', list = album ? AL_TXT : CD_COLORS, cur = album ? alTxt : cdColor;
    sw.innerHTML = '';
    $('#cdColorLabel').textContent = album ? 'text' : 'color';
    [...list, 'random'].forEach(col => {
      const b = document.createElement('button'); b.className = 'cdSw' + (col === cur ? ' on' : '') + (col === 'random' ? ' rnd' : '');
      if (col !== 'random') b.style.background = col; else b.textContent = '?';
      b.setAttribute('aria-label', col === 'random' ? 'ランダム' : col);
      b.onclick = () => { if (alMode === 'album') alTxt = col; else cdColor = col; $$('#cdSws .cdSw').forEach(x => x.classList.toggle('on', x === b)); };
      sw.appendChild(b);
    });
  }
  renderSws();
  $('#alBox').addEventListener('change', () => { if (alMode !== 'album' && cdSrc === 'pick') renderCdPick(); });
  on('#cdShuffle', () => makeCards(true));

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
      el.style.transform = `translateX(calc(var(--u) * ${d * 190})) scale(${d === 0 ? 1 : .69})`;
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
      b.querySelector('.acTitle').textContent = e.notice || ''; // 一覧では「title:」は出さない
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
     - charm タブ:box の charm をタップして黒い枠(正方形)の中に置く
     - 置いた charm はドラッグで移動、ハンドルや二本指で 大きさ / 縦横 / 角度 を変える
     - effect タブ:えらんだ charm に なみなみ・せん など
     - background タブ:背景の色、または端末の画像を背景にする
     - かんせい:title を確認して ARCHIVE に保存(あとから何度でも編集できる)
     ===================================================================== */
  const CW = 1080; let CH = 1080; // 書き出すときの大きさ(横はいつも 1080、たては「size」で変わる)
  const ST_SIZES = [['1:1', 1], ['4:5', 1.25], ['3:4', 4 / 3], ['9:16', 16 / 9], ['4:3', .75], ['16:9', 9 / 16]];
  const sizeRatio = k => (ST_SIZES.find(z => z[0] === k) || ST_SIZES[0])[1];
  // 枠の中に、えらんだ大きさのキャンバスをまん中に出す
  function applySize() {
    const r = sizeRatio(st.size);
    CH = Math.round(CW * r);
    col.style.position = 'absolute'; col.style.left = '50%'; col.style.top = '50%'; col.style.transform = 'translate(-50%,-50%)';
    col.style.width = (r >= 1 ? 100 / r : 100) + '%'; col.style.height = (r >= 1 ? 100 : 100 * r) + '%';
    $$('#stSizes .stChip').forEach(b => b.classList.toggle('on', b.dataset.k === st.size));
  }
  // 背景の画像を、いまの大きさいっぱいに敷く(はみ出た分は切る)
  async function setBgFrom(im) {
    const c = document.createElement('canvas'); c.width = CW; c.height = CH;
    const kk = Math.max(CW / im.width, CH / im.height);
    drawHQ(c.getContext('2d'), im, 0, 0, im.width, im.height, (CW - im.width * kk) / 2, (CH - im.height * kk) / 2, im.width * kk, im.height * kk);
    st.bgImg = c.toDataURL('image/jpeg', 0.9); st.bgIm = await loadImg(st.bgImg);
  }
  const ST_BGS = ['#ffffff', '#e6f4ff', '#caffe4', '#74DFB2', '#8fd63c', '#f9eb5c', '#ed553e', '#e5435d', '#ff91c7', '#7a9dff', '#12a6e2', '#1b1b1b']; // これまでアプリで使ってきた色
  const ST_INKS = ['#1b1b1b', '#ffffff', '#B03A5A', '#D96F3C', '#D2D44A', '#55A14B', '#6BB5D3', '#E79AB4', '#8A5BB5'];
  const FX = [['none', 'なし'], ['wave', 'なみなみ'], ['rough', 'ラフ'], ['line', 'せん'], ['mono', 'モノクロ'], ['poster', 'ポスター']];
  const newStudio = () => ({ size: '1:1', src: 'charm', pieces: [], ink: [], sel: null, bg: '#ffffff', bgImg: null, bgIm: null, bgOrig: null, title: '', editId: null, editDate: null, box: isAuto(curBox) ? 'main' : curBox });
  let st = newStudio();
  const col = $('#collage');

  /* ---------- effect をかけた画像を作る ---------- */
  function fxCanvas(im, fx) {
    const c = fxCanvas0(im, fx);
    const k = Math.min(1, 720 / Math.max(im.width, im.height));
    if (!c._bw) { c._bw = Math.max(1, Math.round(im.width * k)); c._bh = Math.max(1, Math.round(im.height * k)); }
    return c;
  }
  function fxCanvas0(im, fx) {
    const M = 720, k = Math.min(1, M / Math.max(im.width, im.height));
    const w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
    const base = document.createElement('canvas'); base.width = w; base.height = h;
    const bx = base.getContext('2d', { willReadFrequently: true }); bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high'; bx.drawImage(im, 0, 0, w, h);
    const t = fx.type;
    if (t === 'wave') {
      // 横にゆらゆら波打たせる
      const A = Math.round(h * 0.07 * (fx.amt || 1)), L = h / (2 + (fx.amt || 1));
      const c = document.createElement('canvas'); c.width = w + A * 2; c.height = h;
      const x = c.getContext('2d');
      for (let y = 0; y < h; y++) x.drawImage(base, 0, y, w, 1, A + Math.sin(y / L * Math.PI * 2) * A, y, w, 1);
      return c;
    }
    if (t === 'rough') {
      // ふちをゆがませて、手でちぎったような ラフなふちにする(中の絵はそのまま)
      const amt = fx.amt || 1, S = Math.max(w, h), A = S * .028 * amt, P = Math.ceil(A * 1.6);
      const W2 = w + P * 2, H2 = h + P * 2;
      const sd = bx.getImageData(0, 0, w, h).data;
      // なめらかなノイズ(大きなゆがみ + こまかいギザギザ)
      const seed = fx.seed || (fx.seed = Math.floor(Math.random() * 1e6));
      const hash = (i, j, k) => { let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683) + Math.imul(seed, 1013)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295 * 2 - 1; };
      const sm = t => t * t * (3 - 2 * t);
      const noise = (x, y, f, k) => { x *= f; y *= f; const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j);
        const a = hash(i, j, k), b = hash(i + 1, j, k), c = hash(i, j + 1, k), d = hash(i + 1, j + 1, k);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
      const f1 = 5 / S, f2 = 22 / S, f3 = 70 / S;
      const out = bx.createImageData(W2, H2), o = out.data;
      const px = (x, y) => { // となりの4点からなめらかに取る
        if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return null;
        const xi = Math.min(w - 2, x | 0), yi = Math.min(h - 2, y | 0), fx2 = x - xi, fy = y - yi, r = [0, 0, 0, 0];
        for (let c = 0; c < 4; c++) { const i = (yi * w + xi) * 4 + c;
          const top = sd[i] + (sd[i + 4] - sd[i]) * fx2, bot = sd[i + w * 4] + (sd[i + w * 4 + 4] - sd[i + w * 4]) * fx2; r[c] = top + (bot - top) * fy; }
        return r; };
      for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
        const ox = x - P, oy = y - P;
        const dx = (noise(ox, oy, f1, 1) * .6 + noise(ox, oy, f2, 2) * .3 + noise(ox, oy, f3, 3) * .12) * A;
        const dy = (noise(ox, oy, f1, 4) * .6 + noise(ox, oy, f2, 5) * .3 + noise(ox, oy, f3, 6) * .12) * A;
        const q = px(ox + dx, oy + dy); if (!q || q[3] < 1) continue; // ゆがめた先の かたち(透明度)
        const own = px(ox, oy), i = (y * W2 + x) * 4;
        const col = own && own[3] > 200 ? own : q; // 色は もとの場所の色(中の絵はずらさない)
        o[i] = col[0]; o[i + 1] = col[1]; o[i + 2] = col[2]; o[i + 3] = q[3];
      }
      const c = document.createElement('canvas'); c.width = W2; c.height = H2;
      c.getContext('2d').putImageData(out, 0, 0);
      return c;
    }
    if (t === 'edge') {
      // まわりを好きな色でふちどる(シールのように)
      const r = Math.max(3, Math.round(Math.max(w, h) * 0.035 * (fx.amt || 1)));
      const c = document.createElement('canvas'); c.width = w + r * 2; c.height = h + r * 2;
      const x = c.getContext('2d');
      const sil = document.createElement('canvas'); sil.width = w; sil.height = h;
      const sx = sil.getContext('2d'); sx.drawImage(base, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = fx.color; sx.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.drawImage(sil, r + Math.cos(a) * r, r + Math.sin(a) * r); }
      x.drawImage(base, r, r);
      return c;
    }
    const d = bx.getImageData(0, 0, w, h), p = d.data;
    if (t === 'mono') {
      for (let i = 0; i < p.length; i += 4) { const g = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; p[i] = p[i + 1] = p[i + 2] = g; }
    } else if (t === 'poster') {
      const n = 4, s = 255 / (n - 1);
      for (let i = 0; i < p.length; i += 4) for (let j = 0; j < 3; j++) p[i + j] = Math.round(Math.round(p[i + j] / s) * s);
    } else if (t === 'line') {
      // 線だけをぬき出して、好きな色にする
      const L = new Float32Array(w * h);
      const AL = new Uint8Array(w * h);
      for (let i = 0, q = 0; q < L.length; i += 4, q++) { L[q] = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; AL[q] = p[i + 3]; }
      const E = Math.max(2, Math.round(Math.max(w, h) / 160)); // ふちから少し内側だけを見る(切り抜いた形のふちに線が出ないように)
      const inside = q => { const y = (q / w) | 0, x = q - y * w; if (x < E || y < E || x >= w - E || y >= h - E) return false;
        return AL[q] > 200 && AL[q - E] > 200 && AL[q + E] > 200 && AL[q - E * w] > 200 && AL[q + E * w] > 200 && AL[q - E - E * w] > 200 && AL[q + E + E * w] > 200 && AL[q + E - E * w] > 200 && AL[q - E + E * w] > 200; };
      const th = 60 / (fx.amt || 1);
      // ほんの少しぼかして、ざらつきが線にならないようにする
      { const T = new Float32Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 1; x < w - 1; x++) { const q = y * w + x; T[q] = (L[q - 1] + 2 * L[q] + L[q + 1]) / 4; }
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const q = y * w + x; L[q] = (T[q - w] + 2 * T[q] + T[q + w]) / 4; } }
      // 線の強さと向きを調べる
      const M = new Float32Array(w * h), DIR = new Uint8Array(w * h);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const q = y * w + x;
        const gx = -L[q - w - 1] - 2 * L[q - 1] - L[q + w - 1] + L[q - w + 1] + 2 * L[q + 1] + L[q + w + 1];
        const gy = -L[q - w - 1] - 2 * L[q - w] - L[q - w + 1] + L[q + w - 1] + 2 * L[q + w] + L[q + w + 1];
        M[q] = Math.hypot(gx, gy);
        const an = ((Math.atan2(gy, gx) * 180 / Math.PI) + 180) % 180;
        DIR[q] = an < 22.5 || an >= 157.5 ? 0 : an < 67.5 ? 1 : an < 112.5 ? 2 : 3;
      }
      // 線のまん中だけを残して、1本の細い線にする(太いにじんだ線にならないように)
      const NB = [[1, -1], [w + 1, -w - 1], [w, -w], [w - 1, -w + 1]], A = new Float32Array(w * h);
      for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
        const q = y * w + x, m = M[q];
        if (m <= th || !inside(q)) continue;
        const [n1, n2] = NB[DIR[q]];
        if (m < M[q + n1] || m < M[q + n2]) continue;
        A[q] = Math.min(1, (150 + (m - th) * 3) / 255);
      }
      // 大きいキャンバスに、となりあう点どうしを細い線でつないでえがく(ギザギザのない、なめらかな線)
      const S = Math.max(2, Math.min(4, 1800 / Math.max(w, h)));
      const c = document.createElement('canvas'); c.width = Math.round(w * S); c.height = Math.round(h * S);
      const cx = c.getContext('2d');
      cx.strokeStyle = fx.color; cx.fillStyle = fx.color; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.lineWidth = S * 1.15;
      const NX = [[1, 0], [0, 1], [1, 1], [-1, 1]];
      [[.55, .8], [.8, 1.01]].forEach(([lo, hi]) => { // こさを2だんかいに分けてえがく
        cx.globalAlpha = (lo + Math.min(1, hi)) / 2; cx.beginPath();
        for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
          const q = y * w + x, a = A[q]; if (!a || a < lo || a >= hi) continue;
          const px = (x + .5) * S, py = (y + .5) * S; let lone = true;
          for (const [dx, dy] of NX) if (A[q + dy * w + dx]) { cx.moveTo(px, py); cx.lineTo(px + dx * S, py + dy * S); lone = false; }
          if (lone) { cx.moveTo(px + S * .5, py); cx.arc(px, py, S * .5, 0, Math.PI * 2); }
        }
        cx.stroke();
      });
      c._bw = c.width; c._bh = c.height; // 大きさはそのまま(広がりなし)
      return c;
    }
    bx.putImageData(d, 0, 0);
    return base;
  }
  async function applyFx(p) {
    if (!p.fx || p.fx.type === 'none') { p.out = p.im; p.view = p.src; p.exW = p.exH = 1; return; }
    const c = fxCanvas(p.im, p.fx);
    p.out = c; p.view = c.toDataURL('image/png');
    // ふちどり・なみなみで画像が広がった分、置く大きさも広げる(charm 本体の大きさは変えない)
    p.exW = c.width / c._bw; p.exH = c.height / c._bh;
  }

  /* ---------- 画面に並べる ---------- */
  const ratio = () => CH / CW;
  // 見た目の幅・高さ(枠の幅に対する割合)。effect で広がった分も入れる
  const pieceBox = p => ({ w: p.w * (p.exW || 1), h: p.h * (p.exH || 1) });
  function placeEl(el, p) {
    if (!el) return;
    const b = pieceBox(p);
    el.style.left = p.x * 100 + '%'; el.style.top = p.y * 100 + '%';
    el.style.width = b.w * 100 + '%'; el.style.height = (b.h / ratio()) * 100 + '%';
    el.style.transform = `translate(-50%,-50%) rotate(${p.r}deg)`; el.style.zIndex = p.z;
    const im = el.querySelector('img'); if (im) im.style.opacity = p.fx && p.fx.op != null ? p.fx.op : 1; // はんとうめい
  }
  function renderStudio() {
    applySize();
    $$('.stPiece', col).forEach(e => e.remove());
    st.pieces.forEach(p => {
      const el = document.createElement('div');
      el.className = 'stPiece' + (p.id === st.sel ? ' sel' : ''); el.dataset.id = p.id;
      el.innerHTML = `<img src="${p.view}" alt="" draggable="false"><i class="hd del" data-h="del"></i><i class="hd rot" data-h="rot"></i><i class="hd sc" data-h="sc"></i><i class="hd hw" data-h="w"></i><i class="hd hh" data-h="h"></i><i class="hd front" data-h="front"></i>`;
      placeEl(el, p); col.appendChild(el);
    });
    $('#stEmpty').hidden = !!st.pieces.length || !!(st.ink || []).length;
    renderBg(); renderFxPane(); renderInk();
  }
  function selectPiece(id) {
    st.sel = id;
    $$('.stPiece', col).forEach(e => e.classList.toggle('sel', e.dataset.id === id));
    renderFxPane();
  }
  const topZ = () => Math.max(0, ...st.pieces.map(q => q.z)) + 1;
  const pieceEl = p => $(`.stPiece[data-id="${p.id}"]`, col);

  // charm を置く
  async function addPiece(it) {
    const im = await loadImg(it.img), ar = im.height / im.width;
    const w = ar > 1 ? 0.36 / ar : 0.36;
    const p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), itemId: it.id, src: it.img, im, ar, w, h: w * ar, x: .5 + rnd(-.12, .12), y: .5 + rnd(-.12, .12), r: rnd(-8, 8), z: topZ(), fx: { type: 'none', color: '#1b1b1b', amt: 1 } };
    await applyFx(p);
    st.pieces.push(p); st.sel = p.id;
    renderStudio();
    const el = pieceEl(p); if (el) el.classList.add('pop');
  }

  // 動かす・大きさ・縦横・角度(1本指)/ 二本指で拡大・縮小
  const ptrs = new Map(); let gest = null;
  const twoDist = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  col.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { col.setPointerCapture(e.pointerId); } catch (er) { /* noop */ }
    if (ptrs.size === 2) {
      // 二本指になったら、選んでいる charm をピンチで拡大・縮小
      const p = st.pieces.find(x => x.id === st.sel);
      gest = p ? { type: 'pinch', p, el: pieceEl(p), d0: twoDist(), w: p.w, h: p.h } : null;
      e.preventDefault(); return;
    }
    if (ptrs.size > 2) return;
    const el = e.target.closest('.stPiece');
    if (!el) { selectPiece(null); gest = null; return; }
    e.preventDefault();
    const p = st.pieces.find(x => x.id === el.dataset.id); if (!p) return;
    const h = e.target.dataset.h;
    if (p.id !== st.sel) selectPiece(p.id);
    if (h === 'del') { st.pieces = st.pieces.filter(q => q !== p); st.sel = null; gest = null; renderStudio(); return; }
    if (h === 'front') { p.z = topZ(); placeEl(el, p); gest = null; return; }
    const r = col.getBoundingClientRect();
    const cx = r.left + p.x * r.width, cy = r.top + p.y * r.height;
    gest = { type: h || 'move', p, el, r, cx, cy, a0: p.r * Math.PI / 180, sx: e.clientX, sy: e.clientY, px: p.x, py: p.y, w: p.w, h: p.h, d: Math.hypot(e.clientX - cx, e.clientY - cy) || 1 };
  });
  col.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gest; if (!g) return;
    const p = g.p;
    if (g.type === 'pinch') {
      if (ptrs.size < 2) return;
      const k = clamp(twoDist() / g.d0, .15, 6);
      p.w = clamp(g.w * k, .04, 1.6); p.h = p.w * g.h / g.w;
      placeEl(g.el, p); return;
    }
    const { r } = g, W = r.width, dx = e.clientX - g.cx, dy = e.clientY - g.cy;
    if (g.type === 'move') {
      p.x = clamp(g.px + (e.clientX - g.sx) / r.width, 0, 1); p.y = clamp(g.py + (e.clientY - g.sy) / r.height, 0, 1);
    } else if (g.type === 'rot') {
      let deg = Math.atan2(dy, dx) * 180 / Math.PI + 90;
      deg = ((deg % 360) + 540) % 360 - 180;
      const near = Math.round(deg / 45) * 45; if (Math.abs(deg - near) < 4) deg = near; // 45°ごとにぴたっと止まる
      p.r = deg;
    } else if (g.type === 'sc') {
      const k = clamp(Math.hypot(dx, dy) / g.d, .15, 6);
      p.w = clamp(g.w * k, .04, 1.6); p.h = p.w * g.h / g.w;
    } else if (g.type === 'w') {
      p.w = clamp(Math.abs(dx * Math.cos(g.a0) + dy * Math.sin(g.a0)) * 2 / W, .04, 1.6);
    } else if (g.type === 'h') {
      p.h = clamp(Math.abs(-dx * Math.sin(g.a0) + dy * Math.cos(g.a0)) * 2 / W, .04, 2);
    }
    placeEl(g.el, p);
  });
  const ptrEnd = e => {
    ptrs.delete(e.pointerId);
    // ピンチが終わったら、残った指で急に動かないように一度止める
    if (gest && gest.type === 'pinch') { if (ptrs.size < 2) gest = null; }
    else if (!ptrs.size) gest = null;
  };
  col.addEventListener('pointerup', ptrEnd); col.addEventListener('pointercancel', ptrEnd);
  // ダブルタップで角度をまっすぐに戻す
  col.addEventListener('dblclick', e => {
    if (e.target.dataset.h !== 'rot') return;
    const p = st.pieces.find(x => x.id === st.sel); if (!p) return;
    p.r = 0; placeEl(pieceEl(p), p);
  });

  /* ---------- タブ・パネル ---------- */
  $$('.stTab').forEach(t => {
    t.onclick = () => {
      const panel = $('#stPanel');
      panel.classList.remove('min'); // しまっているときにタブを押すと、また出てくる
      $$('.stTab').forEach(x => x.classList.toggle('on', x === t));
      $$('.stPane').forEach(x => { x.hidden = x.dataset.p !== t.dataset.t; });
      setPen(t.dataset.t === 'pen'); // pen タブのあいだだけ描ける
    };
  });
  /* ---------- ペン(pen タブのあいだだけ、紙の上に手で描ける) ---------- */
  const PEN_COLORS = ['#1b1b1b', '#ffffff', '#ed553e', '#e5435d', '#ff91c7', '#f9eb5c', '#74DFB2', '#7a9dff', '#12a6e2', '#8fd63c'];
  const pen = { on: false, color: '#1b1b1b', size: 8, erase: false, cur: null };
  const ink = document.createElement('canvas'); ink.id = 'stInk'; col.appendChild(ink);
  // 1本の線を描く(座標は 0〜1、太さは 1080 のときのピクセル)
  function drawStroke(x, s, W, H) {
    const p = s.p; if (!p.length) return;
    x.save();
    x.globalCompositeOperation = s.e ? 'destination-out' : 'source-over';
    x.strokeStyle = s.c; x.fillStyle = s.c; x.lineCap = 'round'; x.lineJoin = 'round';
    x.lineWidth = s.w * W / CW;
    if (p.length === 1) { x.beginPath(); x.arc(p[0][0] * W, p[0][1] * H, x.lineWidth / 2, 0, Math.PI * 2); x.fill(); x.restore(); return; }
    x.beginPath(); x.moveTo(p[0][0] * W, p[0][1] * H);
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
      x.quadraticCurveTo(p[i][0] * W, p[i][1] * H, mx * W, my * H);
    }
    const l = p[p.length - 1]; x.lineTo(l[0] * W, l[1] * H); x.stroke();
    x.restore();
  }
  // ぜんぶの線を描いた絵(書き出し用にも使う)
  function inkCanvas(W, H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    (st.ink || []).forEach(s => drawStroke(x, s, W, H));
    return c;
  }
  function renderInk() {
    const r = col.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width * d)), H = Math.max(1, Math.round(r.height * d));
    if (ink.width !== W || ink.height !== H) { ink.width = W; ink.height = H; }
    const x = ink.getContext('2d'); x.clearRect(0, 0, W, H);
    (st.ink || []).forEach(s => drawStroke(x, s, W, H));
    $('#penUndo').disabled = !(st.ink || []).length; $('#penClear').disabled = !(st.ink || []).length;
  }
  function setPen(on) {
    pen.on = on; col.classList.toggle('penMode', on);
    if (on) selectPiece(null);
  }
  const inkPt = e => { const r = ink.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]; };
  ink.addEventListener('pointerdown', e => {
    if (!pen.on || pen.cur) return;
    e.preventDefault(); e.stopPropagation();
    try { ink.setPointerCapture(e.pointerId); } catch (er) { /* noop */ }
    st.ink = st.ink || [];
    pen.cur = { id: e.pointerId, s: { c: pen.color, w: pen.erase ? pen.size * 2.5 : pen.size, e: pen.erase ? 1 : 0, p: [inkPt(e)] } };
    st.ink.push(pen.cur.s); renderInk(); $('#stEmpty').hidden = true;
  });
  ink.addEventListener('pointermove', e => {
    if (!pen.cur || e.pointerId !== pen.cur.id) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    (evs.length ? evs : [e]).forEach(ev => pen.cur.s.p.push(inkPt(ev)));
    renderInk();
  });
  const inkEnd = e => { if (pen.cur && e.pointerId === pen.cur.id) { pen.cur = null; renderInk(); } };
  ink.addEventListener('pointerup', inkEnd); ink.addEventListener('pointercancel', inkEnd);
  // パネル:色・太さ・ペン/けしゴム・もどす・ぜんぶけす
  PEN_COLORS.forEach(c => {
    const b = document.createElement('button'); b.className = 'stSw' + (c === pen.color ? ' on' : ''); b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', c);
    b.onclick = () => { pen.color = c; pen.erase = false; syncPenUI(); };
    $('#penColors').appendChild(b);
  });
  function syncPenUI() {
    $$('#penColors .stSw').forEach(b => b.classList.toggle('on', !pen.erase && b.dataset.c === pen.color));
    $('#penDraw').classList.toggle('on', !pen.erase); $('#penErase').classList.toggle('on', pen.erase);
    $('#penDot').style.width = $('#penDot').style.height = `calc(var(--u) * ${Math.max(3, pen.size * .9)})`;
    $('#penDot').style.background = pen.erase ? '#fff' : pen.color;
  }
  $('#penSize').oninput = e => { pen.size = +e.target.value; syncPenUI(); };
  on('#penDraw', () => { pen.erase = false; syncPenUI(); });
  on('#penErase', () => { pen.erase = true; syncPenUI(); });
  on('#penUndo', () => { if (st.ink && st.ink.length) { st.ink.pop(); renderInk(); } });
  on('#penClear', () => { if (st.ink && st.ink.length && confirm('かいた線をぜんぶけしますか?')) { st.ink = []; renderInk(); } });
  window.addEventListener('resize', () => { if ($('#studio').classList.contains('active')) renderInk(); });
  syncPenUI();

  // パネルを下にスワイプするとしまう / 上にスワイプすると出てくる
  { const panel = $('#stPanel'), body = $('.stBody', panel); let sy = null, sx = 0, top0 = true;
    panel.addEventListener('touchstart', e => { const t = e.touches[0]; sy = t.clientY; sx = t.clientX; top0 = body.scrollTop <= 0; }, { passive: true });
    panel.addEventListener('touchend', e => {
      if (sy === null) return;
      const t = e.changedTouches[0], dy = t.clientY - sy, dx = Math.abs(t.clientX - sx); sy = null;
      if (dx > Math.abs(dy)) return;
      if (dy > 45 && (top0 || panel.classList.contains('min'))) panel.classList.add('min');
      else if (dy < -30 && panel.classList.contains('min')) panel.classList.remove('min');
    }, { passive: true });
    // パソコンのマウス用(つまんで下へ)
    let my = null;
    $('.stTabs', panel).addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') my = e.clientY; });
    window.addEventListener('pointerup', e => { if (my === null) return; const dy = e.clientY - my; my = null; if (dy > 40) panel.classList.add('min'); else if (dy < -30) panel.classList.remove('min'); });
  }

  // charm タブ:box の charm 一覧
  $$('#stSrc .stChip').forEach(b => { b.onclick = () => { st.src = b.dataset.s; renderStGrid(); }; });
  async function renderStGrid() {
    await loadBoxes();
    if (!boxes.some(b => b.id === st.box)) st.box = 'main';
    $('#stBoxName').textContent = boxLabel(st.box);
    const isWork = st.src === 'work';
    $$('#stSrc .stChip').forEach(b => b.classList.toggle('on', b.dataset.s === st.src));
    // collage のときは、作ったコラージュを部品として使う(いま へんしゅう中の作品はのぞく)
    const items = isWork
      ? (await getAll('works')).filter(w => w.id !== st.editId && inBox(w, st.box)).sort(byTime).map(w => ({ ...w, id: 'w:' + w.id }))
      : (await getAll('items')).filter(i => inBox(i, st.box)).sort(byTime);
    const g = $('#stGrid'); g.innerHTML = '';
    // さいしょのマス:「+」で その場で charm を作って追加
    const add = document.createElement('button'); add.className = 'stCell stAdd'; add.setAttribute('aria-label', 'charm をつくって追加');
    add.innerHTML = '<span>+</span><small>charm</small>';
    add.onclick = () => { fromStudio = true; show('shoot'); };
    if (!isWork) g.appendChild(add);
    const total = isWork ? Math.max(8, Math.ceil(items.length / 4) * 4) : Math.max(7, Math.ceil((items.length + 1) / 4) * 4 - 1);
    for (let i = 0; i < total; i++) {
      const c = document.createElement('button'); c.className = 'stCell';
      const it = items[i];
      if (it) { c.classList.add('has'); c.innerHTML = `<img src="${it.img}" alt="">`; c.onclick = () => { c.classList.add('tap'); setTimeout(() => c.classList.remove('tap'), 300); addPiece(it); }; }
      else c.disabled = true;
      g.appendChild(c);
    }
    $('#stGridEmpty').hidden = !!items.length;
    $('#stGridEmpty').textContent = isWork ? 'この box にはまだ コラージュ がないよ' : 'この box にはまだ charm がないよ';
  }
  const stPick = $('#stPick');
  $('#stBoxSel').onclick = async e => {
    e.stopPropagation();
    if (!stPick.hidden) { stPick.hidden = true; return; }
    await loadBoxes();
    renderRows($('#stPickList'), st.box, id => { st.box = id; stPick.hidden = true; renderStGrid(); }, id => { st.box = id; stPick.hidden = true; renderStGrid(); });
    // 「▼ main」のすぐ下から、charm のマス目の幅で下に広げる
    const sr = $('#studio').getBoundingClientRect(), br = $('#stBoxSel').getBoundingClientRect(), gr = $('#stGrid').getBoundingClientRect();
    const top = br.bottom + 6 - sr.top;
    Object.assign(stPick.style, { left: (gr.left - sr.left) + 'px', width: (gr.width / 2) + 'px', top: top + 'px', height: Math.max(160, window.innerHeight - 24 - br.bottom) + 'px' });
    stPick.hidden = false;
  };
  $('#studio').addEventListener('pointerdown', e => { if (!stPick.hidden && !e.target.closest('#stPick') && !e.target.closest('#stBoxSel')) stPick.hidden = true; });

  // effect タブ
  FX.forEach(([k, n]) => {
    const b = document.createElement('button'); b.className = 'stChip'; b.dataset.k = k; b.textContent = n;
    b.onclick = () => setFx({ type: k });
    $('#stFxList').appendChild(b);
  });
  ST_INKS.forEach(c => {
    const b = document.createElement('button'); b.className = 'stSw'; b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', c);
    b.onclick = () => setFx({ color: c });
    $('#stFxColors').appendChild(b);
  });
  $('#stFxAmt').oninput = e => setFx({ amt: +e.target.value }, true);
  // はんとうめい(どのeffectとも いっしょに使える。画像は作りなおさない)
  $('#stFxOp').oninput = e => {
    const p = st.pieces.find(x => x.id === st.sel); if (!p) return;
    p.fx.op = Math.round((1 - +e.target.value) * 100) / 100; placeEl(pieceEl(p), p);
  };
  let fxTimer = null;
  function setFx(ch, slow) {
    const p = st.pieces.find(x => x.id === st.sel); if (!p) return;
    Object.assign(p.fx, ch);
    renderFxPane();
    const run = async () => {
      await applyFx(p);
      const el = pieceEl(p);
      if (el) { el.querySelector('img').src = p.view; placeEl(el, p); }
    };
    clearTimeout(fxTimer);
    if (slow) fxTimer = setTimeout(run, 120); else run();
  }
  function renderFxPane() {
    const p = st.pieces.find(x => x.id === st.sel);
    $('#stFxNote').hidden = !!p; $('#stFxBody').hidden = !p;
    if (!p) return;
    $$('#stFxList .stChip').forEach(b => b.classList.toggle('on', b.dataset.k === p.fx.type));
    const needColor = p.fx.type === 'line' || p.fx.type === 'edge', needAmt = ['wave', 'rough', 'line', 'edge'].includes(p.fx.type);
    $('#stFxColorRow').hidden = !needColor; $('#stFxAmtRow').hidden = !needAmt;
    $$('#stFxColors .stSw').forEach(b => b.classList.toggle('on', b.dataset.c === p.fx.color));
    $('#stFxAmt').value = p.fx.amt || 1;
    $('#stFxOp').value = 1 - (p.fx.op != null ? p.fx.op : 1);
  }

  // background タブ:色 / 端末の画像
  ST_BGS.forEach(c => {
    const b = document.createElement('button'); b.className = 'stSw'; b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', c);
    b.onclick = () => { st.bg = c; st.bgImg = null; st.bgIm = null; renderBg(); };
    $('#stBgs').appendChild(b);
  });
  $('#stBgPick').oninput = e => { st.bg = e.target.value; st.bgImg = null; st.bgIm = null; renderBg(); };
  $('#stBgFile').onchange = async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    // 大きすぎる写真は、書き出す大きさ(1080)に合わせて小さくしてから使う
    const url = URL.createObjectURL(f);
    try {
      const im = await loadImg(url);
      // もとの画像も(小さくして)持っておく:あとで大きさを変えたときに、敷きなおせるように
      const k0 = Math.min(1, 2200 / Math.max(im.width, im.height)), o = document.createElement('canvas');
      o.width = Math.round(im.width * k0); o.height = Math.round(im.height * k0);
      drawHQ(o.getContext('2d'), im, 0, 0, im.width, im.height, 0, 0, o.width, o.height);
      st.bgOrig = o;
      await setBgFrom(o);
      renderBg();
    } catch (er) { alert('この画像はつかえませんでした'); }
    URL.revokeObjectURL(url);
  };
  on('#stBgClear', () => { st.bgImg = null; st.bgIm = null; st.bgOrig = null; renderBg(); });
  // size:キャンバスの たて・よこ の比率
  ST_SIZES.forEach(([k]) => {
    const b = document.createElement('button'); b.className = 'stChip'; b.dataset.k = k; b.textContent = k;
    b.onclick = async () => {
      if (st.size === k) return;
      st.size = k; applySize();
      if (st.bgOrig || st.bgIm) await setBgFrom(st.bgOrig || st.bgIm);
      renderStudio();
    };
    $('#stSizes').appendChild(b);
  });
  function renderBg() {
    col.style.backgroundColor = st.bg;
    col.style.backgroundImage = st.bgImg ? `url("${st.bgImg}")` : 'none';
    col.style.backgroundSize = '100% 100%';
    $$('#stBgs .stSw').forEach(b => b.classList.toggle('on', !st.bgImg && b.dataset.c === st.bg));
    $('#stBgImgBtn').classList.toggle('on', !!st.bgImg);
    $('#stBgClear').hidden = !st.bgImg;
  }

  /* ---------- 書き出し ---------- */
  function collageCanvas() {
    const c = document.createElement('canvas'); c.width = CW; c.height = CH;
    const x = c.getContext('2d');
    x.fillStyle = st.bg; x.fillRect(0, 0, CW, CH);
    if (st.bgIm) drawHQ(x, st.bgIm, 0, 0, st.bgIm.width, st.bgIm.height, 0, 0, CW, CH);
    [...st.pieces].sort((a, b) => a.z - b.z).forEach(p => {
      const b = pieceBox(p), pw = b.w * CW, ph = b.h * CW;
      x.save(); x.translate(p.x * CW, p.y * CH); x.rotate(p.r * Math.PI / 180); x.globalAlpha = p.fx && p.fx.op != null ? p.fx.op : 1;
      drawHQ(x, p.out, 0, 0, p.out.width, p.out.height, -pw / 2, -ph / 2, pw, ph); x.restore();
    });
    if ((st.ink || []).length) x.drawImage(inkCanvas(CW, CH), 0, 0); // ペンで描いた線はいちばん上
    return c;
  }

  // かんせい → title の確認 → ARCHIVE に保存(同じ作品を編集していたら上書き)
  let cfImg = null;
  on('#stDone', () => {
    if (!st.pieces.length && !(st.ink || []).length) { alert('まず charm を置いてね'); return; }
    const s = document.createElement('canvas'); s.width = 900; s.height = Math.round(900 * CH / CW); // えらんだ大きさ(たて・よこ)のまま
    drawHQ(s.getContext('2d'), collageCanvas(), 0, 0, CW, CH, 0, 0, s.width, s.height);
    cfImg = s.toDataURL('image/jpeg', 0.9);
    $('#stCfImg').src = cfImg;
    $('#stCfTitle').value = st.title || '';
    $('#stCfDate').textContent = todayLong(st.editDate ? new Date(st.editDate + 'T00:00') : new Date());
    $('#stConfirm').hidden = false;
  });
  on('#stCfBack', () => { $('#stConfirm').hidden = true; });
  $('#stCfTitle').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  on('#stCfSave', async () => {
    if (!cfImg) return;
    st.title = $('#stCfTitle').value.trim();
    const now = new Date();
    const id = st.editId || 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    await put('works', {
      id, img: cfImg,
      notice: st.title,
      date: st.editDate || ymd(now), time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
      box: st.box,
      used: [...new Set(st.pieces.map(p => p.itemId).filter(id => id && !String(id).startsWith('w:')))], // charm だけ(コラージュの部品はのぞく)
      collage: {
        v: 2, size: st.size, bg: st.bg, bgImg: st.bgImg, ink: (st.ink || []).filter(s => s.p.length),
        pieces: st.pieces.map(p => ({ itemId: p.itemId, src: p.src, x: p.x, y: p.y, w: p.w, h: p.h, r: p.r, z: p.z, fx: { ...p.fx } }))
      }
    });
    st.editId = id; st.editDate = st.editDate || ymd(now);
    $('#stConfirm').hidden = true;
    show('archive'); // ARCHIVE に追加されたのを見せる
  });

  // ARCHIVE の作品をもう一度編集する
  async function editWork(w) {
    st = newStudio();
    st.editId = w.id; st.editDate = w.date; st.title = w.notice || ''; st.box = w.box && w.box !== 'all' ? w.box : curBox;
    const cd = w.collage;
    if (cd) {
      st.bg = cd.bg || '#ffffff'; st.size = cd.size || '1:1'; CH = Math.round(CW * sizeRatio(st.size));
      st.ink = (cd.ink || []).map(s => ({ ...s, p: s.p.map(q => q.slice()) }));
      if (cd.bgImg) { try { st.bgImg = cd.bgImg; st.bgIm = await loadImg(cd.bgImg); } catch (e) { st.bgImg = null; } }
      const items = await getAll('items'), works = await getAll('works');
      for (const q of cd.pieces) {
        const it = String(q.itemId || '').startsWith('w:') ? works.find(w => 'w:' + w.id === q.itemId) : items.find(i => i.id === q.itemId);
        const src = (it && it.img) || q.src;
        try {
          const im = await loadImg(src);
          const p = { ...q, id: 'p' + Math.random().toString(36).slice(2, 9), src, im, ar: im.height / im.width, fx: { type: 'none', color: '#1b1b1b', amt: 1, ...(q.fx || {}) } };
          // 前の 4:5 の作品は、正方形に合わせて位置をつめる
          if (cd.v === 1) { p.y = .5 + (p.y - .5) * 1.25; }
          await applyFx(p); st.pieces.push(p);
        } catch (e) { /* 読めない charm はとばす */ }
      }
    } else {
      // 前の作り方の作品:1枚の絵として置いて、その上に足していけるようにする
      const im = await loadImg(w.img), ar = im.height / im.width;
      const ww = ar > 1 ? 1 / ar : 1;
      const p = { id: 'p0', itemId: null, src: w.img, im, ar, w: ww, h: ww * ar, x: .5, y: .5, r: 0, z: 1, fx: { type: 'none', color: '#1b1b1b', amt: 1 } };
      await applyFx(p); st.pieces.push(p);
    }
    show('studio');
  }
  function openStudio() {
    if (st.editId) st = newStudio(); // 前の作品を保存したあとは、あたらしい紙から
    show('studio');
  }

  async function initStudio() {
    $('#stPanel').classList.remove('min'); $('#stConfirm').hidden = true;
    renderStudio(); await renderStGrid();
  }

  // ===== 効果音 =====
  // config.js の SOUNDS にファイル名があればその音、なければここで作った音を鳴らす
  const sfx = (() => {
    let ctx = null, master = null;
    const bufs = {};
    const ac = () => {
      if (window.SFX_ON === false) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        // iPhone のマナーモードでは鳴らさない
        try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = window.SFX_VOLUME == null ? .6 : window.SFX_VOLUME;
        master.connect(ctx.destination);
        const S = window.SOUNDS || {};
        Object.keys(S).forEach(k => {
          if (!S[k]) return;
          fetch(S[k] + '?v=' + (window.ASSET_VER || 1)).then(r => r.ok ? r.arrayBuffer() : Promise.reject())
            .then(b => new Promise((ok, ng) => ctx.decodeAudioData(b, ok, ng))).then(b => { bufs[k] = b; }).catch(() => {});
        });
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    };
    const tone = (t0, f0, f1, dur, vol, type) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * .6);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + .008);
      g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + .02);
    };
    const noise = (t0, dur, vol, f0, f1, q) => {
      const n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = b; f.type = 'bandpass'; f.Q.value = q || 1;
      f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(master); s.start(t0);
    };
    const synth = {
      tap:     t => { tone(t, 520, 980, .16, .32); },
      soft:    t => { tone(t, 1100, 1500, .08, .16); },
      back:    t => { tone(t, 760, 420, .16, .28); },
      menu:    t => { noise(t, .22, .35, 600, 3200, .8); tone(t + .02, 660, 880, .12, .1, 'triangle'); },
      shutter: t => { noise(t, .05, .9, 2500, 1800, .6); noise(t + .07, .06, .7, 1800, 1200, .6); },
      save:    t => { [1046.5, 1318.5, 1568].forEach((f, i) => tone(t + i * .085, f, f, .32, .2, 'triangle')); }
    };
    return name => {
      if (!ac()) return;
      const t = ctx.currentTime + .005;
      if (bufs[name]) { const s = ctx.createBufferSource(); s.buffer = bufs[name]; s.connect(master); s.start(t); return; }
      if (synth[name]) synth[name](t);
    };
  })();
  window.sfx = sfx;
  // どこをタップしたかで音を選ぶ(上から順にあてはまったもの)
  const SFX_MAP = [
    ['shutter', '#shutter,#camArea'],
    ['save', '#boxConfirm,#stCfSave,#dDl,#alSaveAll,#shDl'],
    ['back', '.backBtn,.xbtn,#cropClose,#shootClose,#shootBlob,#stCfBack,#calBack,#dClose'],
    ['menu', '#hamburger,#menuClose'],
    ['soft', '.stTab,.stChip,.stSws *,.chips2 button,.gKinds button,.mpRow,.cell,.acCard,.carItem,.shp,.mTag,.gPill,#alAll,.gf,#boxSel,#stBoxSel,#dDel,#dEdit,.bcDel'],
    ['tap', 'button,[role=button],.blob,a']
  ];
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t || !t.closest) return;
    for (const [name, sel] of SFX_MAP) {
      const el = t.closest(sel);
      if (el && !el.disabled) { sfx(name); return; }
    }
  }, true);

  // はじめて来た人に、最初から charm を入れておく(config.js の STARTER_CHARMS)
  //  ・charm が1つもないときだけ。1回入れたら、消しても二度と入れない
  async function seedStarters() {
    const list = window.STARTER_CHARMS || [];
    if (!list.length || localStorage.getItem('charmStarters')) return;
    try {
      if ((await getAll('items')).length) { localStorage.setItem('charmStarters', '1'); return; }
      const toUrl = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
      const now = new Date(); let n = 0;
      for (let i = 0; i < list.length; i++) {
        const s = typeof list[i] === 'string' ? { img: list[i] } : list[i];
        const res = await fetch(s.img + '?v=' + (window.ASSET_VER || 1));
        if (!res.ok) continue;
        const url = await toUrl(await res.blob());
        // 日付は 今日から1日ずつさかのぼる(カレンダーやふりかえるでも見えるように)
        const d = new Date(now); d.setDate(d.getDate() - (list.length - 1 - i));
        await put('items', {
          id: 'starter' + i + '-' + Date.now().toString(36),
          img: url, orig: url, shape: 'free', box: 'main', boxes: ['main'],
          notice: s.title || '', date: ymd(d), time: s.time || '12:00',
          size: 74 + Math.round(Math.random() * 42), rot: Math.round((Math.random() - .5) * 50)
        });
        n++;
      }
      if (n) localStorage.setItem('charmStarters', '1');
    } catch (er) { /* 入れられなくてもアプリはそのまま使える */ }
  }

  // 起動したらすぐ撮影画面(config.js の START_SCREEN で変えられる)
  show(window.START_SCREEN || 'shoot');
  loadBoxes();
  seedStarters();
})();