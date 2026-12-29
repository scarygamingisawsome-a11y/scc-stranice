'use strict';
(() => {
  const $ = (s, k = document) => k.querySelector(s);
  const $$ = (s, k = document) => [...k.querySelectorAll(s)];
  const siroko = matchMedia('(min-width: 900px)');
  const ogr = (v, a, b) => Math.min(b, Math.max(a, v));
  const mek = (t) => t * t * (3 - 2 * t);
  const el = (tag, svojstva, ...djeca) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(svojstva || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v);
    }
    n.append(...djeca.flat().filter(Boolean));
    return n;
  };
  const broj = (n) => n.toFixed(2).replace('.', ',');
  const bez = (s) => s.toLocaleLowerCase('bs').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ|dj/g, 'd');

  /* ---------- podaci ---------- */
  const jela = MENU_GROUPS.flatMap((g) => g.items.map(([ime, cijena, sastav]) => {
    const [f, w, h, sast] = SLIKE[ime] || SLIKE['*'];
    return { ime, cijena, sastav, grupa: g.title, vrsta: g.filter, slika: f === 'brod' ? 'assets/brod.webp' : `assets/jela/${f}.webp`, velika: f === 'brod' ? 'assets/brod.webp' : `assets/velike/${f}.webp`, w, h, sast, prazan: f === 'prazan', t: bez(`${ime} ${sastav} ${g.title}`) };
  }));
  const poImenu = (i) => jela.find((j) => j.ime === i);
  /* "10 kom · Losos" se u rečenici čita kao "10 kom, losos" */
  const opis = (j) => j.sastav.split(' · ').join(', ').replace(/^(\d+ kom, )(\p{Lu})(?=\p{Ll})/u, (_, a, z) => a + z.toLocaleLowerCase('bs')).replace(/^\p{Ll}/u, (z) => z.toLocaleUpperCase('bs'));
  /* jela/ je za kartice u meniju, velike/ za pokretnu traku i otvoreno jelo, gdje se slika vidi preko cijelog ekrana */
  const slika = (j, lijeno = true, velika = false) => el('img', { src: velika ? j.velika : j.slika, width: j.w, height: j.h, alt: '', loading: lijeno && 'lazy', decoding: 'async', draggable: 'false' });

  /* ---------- brojčanik ---------- */
  const SIRINE = [0.93, 0.6, 0.85, 0.89, 0.94, 0.9, 0.87, 0.79, 0.89, 0.87];
  function brojcanik(mjesto, vrijednost, jedinica = 'KM') {
    const tekst = broj(vrijednost);
    const oblik = tekst.replace(/\d/g, '0');
    if (mjesto.dataset.oblik !== oblik) {
      mjesto.dataset.oblik = oblik;
      mjesto.replaceChildren(el('span', { class: 'sr' }), ...[...tekst].map((z) => (z === ','
        ? el('span', { 'aria-hidden': 'true', text: ',' })
        : el('span', { class: 'cifra', 'aria-hidden': 'true' }, el('span', {}, [...'0123456789'].map((b) => el('b', { text: b })))))), el('small', { text: jedinica, 'aria-hidden': 'true' }));
      mjesto.offsetWidth;
    }
    $('.sr', mjesto).textContent = `${tekst} ${jedinica}`;
    let i = 0;
    const cifre = $$('.cifra > span', mjesto);
    for (const z of tekst) if (z !== ',') { const c = cifre[i]; c.style.transitionDelay = `${i * 28}ms`; c.style.transform = `translateY(${-z}em)`; c.parentNode.style.width = `${SIRINE[z]}em`; i++; }
  }

  /* ---------- 1. kaiten traka ---------- */
  const TRAKA = ['Philadelphia Roll', 'Deluxe Sushi Platter', 'California Roll', 'Gyoze vegan', 'Gold Sushi Platter', 'Spicy Tuna Roll', 'Mongol Beef', 'Tataki Tuna', 'Tempura shrimp roll', 'Stone Grilled Steak', 'Nigiri mix', 'Beef Teriyaki', 'Small Maki', 'Ramen sous vide beef'].map(poImenu).filter(Boolean);
  const traka = (() => {
    const dio = $('#ponuda'), platno = $('.traka-platno'), g = platno.getContext('2d'), sto = $('#tanjiri'), sunce = $('.traka-sunce');
    const ime = $('#t-ime'), sastav = $('#t-sastav'), cijena = $('#t-cijena'), stanje = $('#t-stanje');
    const N = TRAKA.length;
    let W = 0, H = 0, dpr = 1, geo = {}, plocica = null, kriva = null;
    let poz = 0, brz = 0, cilj = 0, radi = false, zadnje = 0, aktivno = -1, vidljivo = true, vuce = false;
    const tanjiri = TRAKA.map((j, i) => {
      const b = el('button', { type: 'button', class: 'tanjir', tabindex: '-1', 'aria-label': j.ime }, slika(j, i > 2 && i < N - 2, true));
      sto.append(b);
      return b;
    });

    function mjere() {
      W = dio.clientWidth; H = dio.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2);
      platno.width = W * dpr; platno.height = H * dpr;
      const m = W < 900;
      geo = m
        ? { cx: W / 2, cy: Math.min(H * 0.37, 292), A: 104, sir: 118, korak: 196, veliki: Math.min(W * 0.94, H * 0.56, 470), mali: 0.36, guraj: 58 }
        : { cx: W / 2, cy: H * 0.415, A: H * 0.24, sir: 168, korak: 270, veliki: Math.min(H * 0.74, W * 0.44, 640), mali: 0.34, guraj: 150 };
      /* luk trake: spušta se do sredine pa opet diže; tabela dužine luka daje ravnomjeran hod */
      const pola = W / 2 + 320, y = (x) => geo.cy - geo.A * Math.pow(Math.abs(x) / (W / 2), 1.9);
      kriva = []; let s = 0, px = 0, py = y(0);
      for (let x = 0; x <= pola; x += 4) { const yy = y(x); s += Math.hypot(x - px, yy - py); kriva.push([s, x, yy]); px = x; py = yy; }
      plocica = napraviPlocicu(geo.sir);
      const ss = m ? geo.veliki * 0.98 : geo.veliki * 0.98;
      sunce.style.width = `${ss * 1.12}px`;
      geo.sunceX = geo.cx - ss * 0.53; geo.sunceY = geo.cy - ss * 0.5;
    }
    function tacka(u) {
      const a = Math.abs(u); let l = 0, d = kriva.length - 1;
      while (d - l > 1) { const s = (l + d) >> 1; if (kriva[s][0] < a) l = s; else d = s; }
      const [s0, x0, y0] = kriva[l], [s1, x1, y1] = kriva[d], t = ogr((a - s0) / (s1 - s0 || 1), 0, 1.5), z = Math.sign(u) || 1;
      return [geo.cx + z * (x0 + (x1 - x0) * t), y0 + (y1 - y0) * t, Math.atan2((y1 - y0) * z, x1 - x0)];
    }
    /* jedna pločica kaiten trake: polumjesec koji prelazi preko sljedećeg */
    function napraviPlocicu(w) {
      const c = document.createElement('canvas'), k = 2, r = w * 0.62, sir = w * 0.62;
      c.width = sir * k; c.height = (w + 8) * k;
      const x = c.getContext('2d'); x.scale(k, k); x.translate(4, 4);
      const luk = (o) => { x.moveTo(o, 0); x.quadraticCurveTo(o + r * 0.52, w / 2, o, w); };
      x.beginPath(); luk(sir * 0.36); x.lineTo(0, w); x.quadraticCurveTo(r * 0.52, w / 2, 0, 0); x.closePath();
      const p = x.createLinearGradient(0, 0, sir * 0.8, 0);
      p.addColorStop(0, '#1b1819'); p.addColorStop(0.55, '#2d292a'); p.addColorStop(1, '#4b4546');
      x.fillStyle = p; x.fill();
      x.beginPath(); luk(sir * 0.36); x.strokeStyle = 'rgba(238,234,216,.34)'; x.lineWidth = 1.5; x.stroke();
      return { c, w: sir, h: w + 8, korak: sir * 0.36 };
    }
    function crtajTraku() {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const max = kriva[kriva.length - 1][0] - 60, w = geo.sir;
      const ivica = (o) => { g.beginPath(); for (let u = -max; u <= max; u += 22) { const [x, y, a] = tacka(u); g[u === -max ? 'moveTo' : 'lineTo'](x - Math.sin(a) * o, y + Math.cos(a) * o); } };
      g.lineJoin = 'round';
      g.save(); g.shadowColor = 'rgba(40,38,20,.45)'; g.shadowBlur = 26 * dpr; g.shadowOffsetY = 16 * dpr; ivica(0); g.lineWidth = w + 14; g.strokeStyle = '#1d1a1b'; g.stroke(); g.restore();
      const pk = plocica.korak, put = -poz * geo.korak, faza = ((put % pk) + pk) % pk;
      for (let u = -max + faza; u <= max; u += pk) {
        const [x, y, a] = tacka(u); if (x < -130 || x > W + 130) continue;
        g.save(); g.translate(x, y); g.rotate(a); g.drawImage(plocica.c, -4, -w / 2 - 4, plocica.w, plocica.h); g.restore();
      }
      for (const o of [-w / 2 - 3, w / 2 + 3]) { ivica(o); g.lineWidth = 8; g.strokeStyle = '#8d8a7b'; g.stroke(); ivica(o - 1.5); g.lineWidth = 2.5; g.strokeStyle = '#f1eedd'; g.stroke(); }
    }
    function postavi() {
      const S = geo.veliki;
      for (let i = 0; i < N; i++) {
        let r = (((i - poz) % N) + N) % N; if (r > N / 2) r -= N;
        const a = Math.abs(r), t = tanjiri[i];
        if (a > 5) { if (t.style.visibility !== 'hidden') t.style.visibility = 'hidden'; continue; }
        const e = mek(ogr(a, 0, 1)), u = r * geo.korak + Math.sign(r) * geo.guraj * e;
        const [x, y, k] = tacka(u), s = 1 + (geo.mali - 1) * e;
        t.style.visibility = x < -170 || x > W + 170 ? 'hidden' : 'visible';
        t.style.width = t.style.height = `${S}px`;
        t.style.zIndex = String(20 - Math.round(a * 3));
        t.style.transform = `translate3d(${x - S / 2}px,${y - S / 2 - (1 - e) * S * 0.015}px,0) rotate(${k * 0.7 + r * 0.34}rad) scale(${s})`;
      }
      sunce.style.transform = `translate3d(${geo.sunceX}px,${geo.sunceY}px,0) rotate(${poz * 9}deg)`;
      const n = ((Math.round(poz) % N) + N) % N;
      if (n !== aktivno) { const smjer = Math.sign(brz) || 1; aktivno = n; natpis(smjer); }
    }
    function natpis(smjer) {
      const j = TRAKA[aktivno], prvi = !ime.childElementCount;
      ime.replaceChildren(...j.ime.split(' ').flatMap((r) => [el('span', { class: 'r' }, el('span', { text: r })), ' ']));
      sastav.textContent = opis(j);
      brojcanik(cijena, j.cijena);
      tanjiri.forEach((t, i) => t.classList.toggle('na', i === aktivno));
      for (let s = -4; s <= 4; s++) $('img', tanjiri[(aktivno + s + N) % N]).loading = 'eager';
      if (!prvi) {
        $$('.r > span', ime).forEach((s, i) => s.animate([{ transform: `translate(${smjer * 34}%,105%) rotate(${smjer * 6}deg)` }, { transform: 'none' }], { duration: 460, delay: i * 45, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
        sastav.animate([{ opacity: 0, transform: `translateX(${smjer * 16}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
      }
    }
    function korak(sad) {
      const dt = Math.min(0.032, (sad - zadnje) / 1000 || 0.016); zadnje = sad;
      if (!vuce) {
        for (let k = 0; k < 2; k++) { const f = (cilj - poz) * 95 - brz * 15.5; brz += (f * dt) / 2; poz += (brz * dt) / 2; }
        if (Math.abs(cilj - poz) < 0.0006 && Math.abs(brz) < 0.004) { poz = cilj; brz = 0; radi = false; stanje.textContent = `${TRAKA[aktivno].ime}, ${broj(TRAKA[aktivno].cijena)} KM`; }
      }
      crtajTraku(); postavi();
      if (radi && vidljivo) requestAnimationFrame(korak); else radi = false;
    }
    function kreni() { if (!radi && vidljivo) { radi = true; zadnje = performance.now(); requestAnimationFrame(korak); } }
    function idi(n) { cilj = n; kreni(); }

    let x0 = 0, y0 = 0, p0 = 0, zx = 0, zt = 0, pomaknuto = false, pid = null, meta = null;
    sto.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      pid = e.pointerId; x0 = zx = e.clientX; y0 = e.clientY; zt = e.timeStamp; p0 = poz; pomaknuto = false; meta = e.target.closest('.tanjir');
      if (radi) { cilj = poz; brz = 0; }
    });
    sto.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      const dx = e.clientX - x0;
      if (!pomaknuto && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - y0)) { pomaknuto = true; vuce = true; x0 = e.clientX; p0 = poz; sto.setPointerCapture(pid); sto.classList.add('vuce'); kreni(); return; }
      if (!pomaknuto) return;
      const dt = Math.max(1, e.timeStamp - zt), v = (-(e.clientX - zx) / geo.korak / dt) * 1000;
      brz = brz * 0.55 + v * 0.45; zx = e.clientX; zt = e.timeStamp;
      poz = p0 - (e.clientX - x0) / geo.korak;
    });
    const pusti = (e) => {
      if (e.pointerId !== pid) return;
      pid = null; vuce = false; sto.classList.remove('vuce');
      if (pomaknuto) {
        if (e.timeStamp - zt > 90) brz = 0;
        brz = ogr(brz, -11, 11);
        cilj = Math.round(poz + ogr(brz * 0.2, -3, 3)); kreni();
      } else if (e.type === 'pointerup' && meta) {
        const i = tanjiri.indexOf(meta);
        if (i === aktivno && Math.abs(poz - Math.round(poz)) < 0.2) detalj.otvori(TRAKA[i], $('img', meta), TRAKA);
        else { let r = (((i - poz) % N) + N) % N; if (r > N / 2) r -= N; idi(Math.round(poz + r)); }
      } else if (!radi) idi(Math.round(poz));
    };
    sto.addEventListener('pointerup', pusti); sto.addEventListener('pointercancel', pusti);
    sto.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); idi(Math.round(cilj) + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); idi(Math.round(cilj) - 1); }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); detalj.otvori(TRAKA[aktivno], $('img', tanjiri[aktivno]), TRAKA); }
    });
    let kotac = 0;
    sto.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); const s = performance.now(); if (s - kotac < 260 || Math.abs(e.deltaX) < 12) return; kotac = s; idi(Math.round(cilj) + Math.sign(e.deltaX)); }, { passive: false });
    $('#t-lijevo').onclick = () => idi(Math.round(cilj) - 1);
    $('#t-desno').onclick = () => idi(Math.round(cilj) + 1);
    $('#t-otvori').onclick = () => detalj.otvori(TRAKA[aktivno], $('img', tanjiri[aktivno]), TRAKA);
    /* tanjir se blago nagne prema mišu */
    if (matchMedia('(hover:hover)').matches) dio.addEventListener('pointermove', (e) => {
      if (vuce || radi) return;
      const im = $('img', tanjiri[aktivno]), r = dio.getBoundingClientRect();
      im.style.transition = 'transform .5s cubic-bezier(.16,1,.3,1)';
      im.style.transform = `perspective(900px) rotateX(${(-(e.clientY - r.top) / r.height + 0.42) * 16}deg) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 20}deg)`;
    });
    new IntersectionObserver((z) => { vidljivo = z.at(-1).isIntersecting; if (vidljivo && poz !== cilj) kreni(); }).observe(dio);
    new ResizeObserver(() => { mjere(); crtajTraku(); postavi(); }).observe(dio);
    mjere();
    if (document.querySelector('#pocetak')) { crtajTraku(); postavi(); } else { poz = -3.2; brz = 5; aktivno = 0; natpis(1); aktivno = -1; cilj = 0; crtajTraku(); postavi(); kreni(); }
    /* hero scena slijeće na prvi tanjir, pa joj treba njegovo tačno mjesto na ekranu */
    const prvi = tanjiri[0];
    window.KIMONO = { traka: {
      mjesto() { const r = dio.getBoundingClientRect(), w = parseFloat(sunce.style.width); return { x: r.left + geo.cx, y: r.top + geo.cy - geo.veliki * 0.015, S: geo.veliki, sw: w, sx: r.left + geo.sunceX + w / 2, sy: r.top + geo.sunceY + (w * 804) / 900 / 2 }; },
      pokazi(da) { prvi.style.opacity = da ? '' : '0'; sto.style.pointerEvents = da ? '' : 'none'; if (!da && (aktivno !== 0 || radi)) { let r = ((-poz % N) + N) % N; if (r > N / 2) r -= N; poz = cilj = Math.round(poz + r); brz = 0; crtajTraku(); postavi(); } },
    } };
    return { idi };
  })();

  /* ---------- potezi kista koji oboje sljedeći odjeljak ---------- */
  const papir = new Image(); papir.src = 'assets/papir.webp';
  const kistovi = $$('.kist').map((c, n) => {
    let s = 977 + n * 131; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    /* šum u tri veličine: cijeli potez, snop dlaka, jedna dlaka */
    const L = 96, sum = (k) => { const a = Array.from({ length: Math.ceil(L / k) + 2 }, r); return (i) => { const t = i / k, j = Math.floor(t), f = mek(t - j); return a[j] * (1 - f) + a[j + 1] * f; }; };
    const potez = sum(26), snop = sum(6), linije = [];
    for (let i = 0; i < L; i++) linije.push({ d: potez(i) * 0.5 + snop(i) * 0.32 + r() * 0.18, rep: 0.05 + r() * 0.16, suho: r(), strana: Math.floor((i + 7) / 24) % 2 });
    return { c, linije, p: -1 };
  });
  papir.onload = () => { kistovi.forEach((k) => { k.p = -1; }); zakazi(); };
  function uzorakPapira(k, g, r, d) {
    if (k.c.dataset.boja !== '--boja-pozadina' || !papir.naturalWidth) return null;
    /* papir mora nastaviti isti uzorak kao pozadina stranice; hero.js ga pomjeri kad skrati hero */
    const py = (window.KIMONO && window.KIMONO.papirY) || 0, w = papir.naturalWidth, h = papir.naturalHeight, u = g.createPattern(papir, 'repeat');
    u.setTransform(new DOMMatrix([d, 0, 0, d, -((r.left + scrollX) % w) * d, -((r.top + scrollY - py) % h) * d]));
    return u;
  }
  function crtajKist(k) {
    const r = k.c.getBoundingClientRect(), vh = innerHeight;
    if (r.bottom < -80 || r.top > vh + 80 || !r.width) return;
    const p = ogr((vh * 1.02 - r.top) / (vh * 0.66), 0, 1);
    if (Math.abs(p - k.p) < 0.002) return;
    k.p = p;
    const d = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(r.width * d), H = Math.round(r.height * d), g = k.c.getContext('2d');
    if (k.c.width !== W || k.c.height !== H) { k.c.width = W; k.c.height = H; }
    g.clearRect(0, 0, W, H);
    const n = k.linije.length, h = H / n, uzorak = uzorakPapira(k, g, r, d);
    for (const strana of [0, 1]) {
    g.beginPath();
    k.linije.forEach((l, i) => {
      if (l.strana !== strana) return;
      const dub = i / n; /* 0 na vrhu, 1 uz odjeljak */
      const kraj = dub > 0.86 ? 1.3 : Math.pow(dub, 0.8) * 1.25 + (l.d - 0.5) * 1.5;
      const tok = mek(ogr((p * 1.9 - (1 - dub) * 0.62 - l.d * 0.2) / 0.9, 0, 1));
      const x = W * kraj * tok; if (x < 4) return;
      const y = i * h, rep = Math.min(x * 0.7, W * l.rep), X = (v) => (l.strana ? W - v : v), y2 = y + h + 0.7;
      g.moveTo(X(0), y); g.lineTo(X(x - rep), y); g.lineTo(X(x), y + h * 0.5); g.lineTo(X(x - rep), y2); g.lineTo(X(0), y2); g.closePath();
      if (l.suho > 0.45 && kraj < 1.05) { const o = x + W * 0.008, q = o + W * l.rep * 0.8 * tok; g.moveTo(X(o), y + h * 0.5); g.lineTo(X((o + q) / 2), y + h * 0.1); g.lineTo(X(q), y + h * 0.5); g.lineTo(X((o + q) / 2), y + h * 0.75); g.closePath(); }
    });
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(k.c.dataset.boja).trim(); g.fill();
    if (uzorak) { g.fillStyle = uzorak; g.fill(); }
    }
  }

  /* ---------- 2. brod: 27 komada na 2, 3 ili 4 tanjira ---------- */
  const brod = (() => {
    const sto = $('#sto'), okvir = $('#b-tanjiri'), sloj = $('#komadi'), brodEl = $('#brod-slika'), brodImg = $('img', brodEl), zbir = $('#po-osobi');
    /* 8 uramakija, 2 kocke, 7 nigirija i 10 makija; [slika, x, y na fotografiji broda u %] */
    const K = [['u1', 48, 29], ['n1', 51, 42], ['m1', 41, 53], ['u2', 54, 31], ['n3', 74, 66], ['u7', 81, 54], ['m1', 45, 57], ['u3', 60, 36], ['n4', 63, 55], ['k1', 46, 36], ['u4', 65, 41], ['n6', 69, 64], ['m1', 49, 61], ['u5', 71, 46], ['n5', 66, 61], ['m1', 52, 64], ['u6', 76, 51], ['n2', 55, 48], ['m1', 56, 67], ['k2', 46, 43], ['m1', 59, 70], ['n3', 60, 52], ['m1', 62, 73], ['m1', 65, 76], ['u4', 68, 43], ['m1', 69, 79], ['m1', 43, 49]];
    const DUZINA = { n: 1.62, u: 1.06, m: 0.98, k: 0.92 };
    const komadi = K.map(([k, bx, by], i) => { const im = el('img', { src: `assets/komadi/${k}.webp`, alt: '', loading: 'lazy' }); im.style.opacity = 0; sloj.append(im); return { im, k, bx, by, i, x: 0, y: 0, r: 0, s: 1, vx: 0, vy: 0, vr: 0, cx: 0, cy: 0, cr: 0, ceka: 0, put: 1 }; });
    const tanjiri = [0, 1, 2, 3, 4].map((i) => { const n = el('div', { class: `keramika${i === 4 ? ' mala' : ''}` }); okvir.append(n); return { n, x: 0, y: 0, s: 0, vx: 0, vy: 0, vs: 0, cx: 0, cy: 0, cs: 0 }; });
    let n = 2, W = 0, pokrenut = false, radi = false, zadnje = 0, vel = 34;

    function raspored() {
      W = sto.clientWidth; const o = okvir.offsetTop, oh = okvir.clientHeight, ox = okvir.offsetLeft, ow = okvir.clientWidth, m = !siroko.matches;
      let P;
      if (m) {
        const d2 = Math.min(ow * 0.485, 200), d4 = Math.min(ow * 0.44, 168);
        P = n === 2 ? [[ow * 0.245, oh * 0.4, d2], [ow * 0.755, oh * 0.4, d2]]
          : n === 3 ? [[ow * 0.235, oh * 0.25, d4 * 1.02], [ow * 0.765, oh * 0.25, d4 * 1.02], [ow * 0.5, oh * 0.74, d4 * 1.02]]
          : [[ow * 0.22, oh * 0.24, d4], [ow * 0.78, oh * 0.24, d4], [ow * 0.22, oh * 0.755, d4], [ow * 0.78, oh * 0.755, d4]];
      } else {
        const d = n === 2 ? 322 : n === 3 ? 300 : 262, raz = Math.min(ow / n, d * 1.24);
        P = Array.from({ length: n }, (_, i) => [ow / 2 + (i - (n - 1) / 2) * raz * (n === 2 ? 1.36 : 1), oh / 2, d]);
      }
      const po = Math.floor(27 / n), visak = 27 - po * n;
      const mala = m ? [ow * 0.5, n === 2 ? oh * 0.83 : oh * 0.5, visak ? (visak === 1 ? 62 : 92) : 0] : [ow / 2 + (n === 4 ? 0 : 0), n === 4 ? oh * 0.5 : oh / 2, visak ? (visak === 1 ? 92 : 0) : 0];
      if (!m && n === 4) { /* tri komada za dogovor idu na mali tanjir desno od sredine */ mala[0] = ow / 2; mala[1] = oh - 34; mala[2] = 104; P.forEach((p) => { p[1] = oh / 2 - 34; }); }
      tanjiri.forEach((t, i) => { const p = i === 4 ? mala : P[i]; if (p) { t.cx = p[0]; t.cy = p[1]; t.cs = p[2] / 100; } else { t.cs = 0; t.cx = ow / 2; t.cy = oh / 2; } });
      vel = P[0][2] * (n === 2 ? 0.178 : n === 3 ? 0.205 : 0.232);
      const red = [...komadi].sort((a, b) => (b.k[0] === 'n') - (a.k[0] === 'n') || a.i - b.i);
      const na = Array.from({ length: n + 1 }, () => ({ n: [], r: [] }));
      red.forEach((k, i) => { (i >= po * n ? na[n] : na[i % n])[k.k[0] === 'n' ? 'n' : 'r'].push(k); });
      na.forEach((sk, ti) => {
        const t = ti === n ? mala : P[ti]; if (!sk.n.length && !sk.r.length) return;
        const R = t[2] / 2, nag = -24 + ti * 9, rad = (nag * Math.PI) / 180, sirN = vel * 0.71, X = ox + t[0], Y = o + t[1];
        const mjesto = (k, dx, dy, r) => {
          const d = vel * DUZINA[k.k[0]], uz = k.k[0] === 'n';
          k.cx = X + dx; k.cy = Y + dy; k.cr = r; k.hw = uz ? d * 0.2 : d / 2; k.hh = d / 2;
          k.im.style.width = `${uz ? d * 0.4 : d}px`; k.im.style.zIndex = uz ? 2 : 1;
        };
        sk.n.forEach((k, j) => { const q = (j - (sk.n.length - 1) / 2) * sirN; mjesto(k, Math.cos(rad) * q, Math.sin(rad) * q, nag + (j % 2 ? 3 : -3)); });
        const m = sk.r.length, krug = ti === n ? (m > 1 ? R * 0.42 : 0) : R * (n === 2 ? 0.735 : n === 3 ? 0.68 : 0.64);
        sk.r.forEach((k, j) => { const a = (j / m) * Math.PI * 2 + rad - 0.4; mjesto(k, Math.cos(a) * krug, Math.sin(a) * krug, ti === n && m === 1 ? 12 : (a * 180) / Math.PI + 90); });
      });      
      const ostatak = visak ? (visak === 1 ? ', jedan ostaje za dogovor' : ', tri ostaju za dogovor') : '';
      zbir.firstElementChild || zbir.append(el('span'), el('span', { class: 'cijena' }));
      zbir.firstElementChild.textContent = `${po} komada po osobi${ostatak}`;
      brojcanik(zbir.lastElementChild, 50 / n);
    }
    const nacrtaj = () => {
      tanjiri.forEach((t) => { t.n.style.transform = `translate3d(${t.x - 50 * t.s}px,${t.y - 50 * t.s}px,0) scale(${Math.max(0, t.s)})`; });
      komadi.forEach((k) => { const d = Math.hypot(k.cx - k.x, k.cy - k.y), z = 1 + 0.75 * Math.sin(Math.PI * ogr(d / (k.put || 1), 0, 1)) * ogr(k.put / 260, 0, 1); k.im.style.transform = `translate3d(${k.x - k.hw}px,${k.y - k.hh}px,0) rotate(${k.r}deg) scale(${z})`; });
    };
    const sjedi = () => { tanjiri.forEach((t) => { t.x = t.cx; t.y = t.cy; t.s = t.cs; }); komadi.forEach((k) => { k.x = k.cx; k.y = k.cy; k.r = k.cr; k.im.style.opacity = 1; }); nacrtaj(); };
    function korak(sad) {
      const dt = Math.min(0.03, (sad - zadnje) / 1000 || 0.016); zadnje = sad; let zivo = false;
      const op = (o, p, v, c, k, d) => { o[v] += ((o[c] - o[p]) * k - o[v] * d) * dt; o[p] += o[v] * dt; if (Math.abs(o[c] - o[p]) > 0.004 * (p === 's' ? 1 : 60) || Math.abs(o[v]) > (p === 's' ? 0.02 : 2)) zivo = true; };
      tanjiri.forEach((t) => { op(t, 'x', 'vx', 'cx', 130, 17); op(t, 'y', 'vy', 'cy', 130, 17); op(t, 's', 'vs', 'cs', 150, 17); });
      komadi.forEach((k) => { if (k.ceka > 0) { k.ceka -= dt; zivo = true; return; } if (k.im.style.opacity !== '1') k.im.style.opacity = 1; op(k, 'x', 'vx', 'cx', 105, 16.5); op(k, 'y', 'vy', 'cy', 105, 16.5); op(k, 'r', 'vr', 'cr', 80, 13); });
      nacrtaj();
      if (zivo) requestAnimationFrame(korak); else { radi = false; sjedi(); }
    }
    const kreni = () => { komadi.forEach((k) => { k.put = Math.hypot(k.cx - k.x, k.cy - k.y); }); if (!radi) { radi = true; zadnje = performance.now(); requestAnimationFrame(korak); } };
    function podijeli(v) { n = v; raspored(); if (!pokrenut) return; komadi.forEach((k) => { k.ceka = (k.i % 9) * 0.018; k.vr += k.i % 2 ? 260 : -260; }); kreni(); }
    function isplovi() {
      if (pokrenut) return; pokrenut = true;
      const bw = brodImg.offsetWidth, bh = brodImg.offsetHeight, bx = brodEl.offsetLeft, by = brodEl.offsetTop;
      tanjiri.forEach((t) => { t.x = t.cx; t.y = t.cy + 70; t.s = 0; });
      komadi.forEach((k) => { k.x = bx + (bw * k.bx) / 100; k.y = by + (bh * k.by) / 100; k.r = 34; k.ceka = 0.18 + k.i * 0.034; });
      kreni();
    }
    const klizac = $('#dijeli');
    klizac.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', klizac).forEach((o, i) => { o.setAttribute('aria-pressed', String(o === b)); if (o === b) klizac.style.setProperty('--k', i); }); isplovi(); podijeli(+b.dataset.v); });
    raspored();
    new IntersectionObserver((z, o) => { if (z.some((u) => u.isIntersecting)) { o.disconnect(); Promise.all(komadi.map((k) => k.im.decode().catch(() => {}))).then(isplovi); } }, { threshold: 0.45 }).observe(okvir);
    new ResizeObserver(() => { if (sto.clientWidth === W) return; raspored(); if (pokrenut) sjedi(); }).observe(sto);

    /* brod se ljulja na vodi i prati prst */
    let ug = 0, vu = 0, cu = 0, px = 0, vx = 0, cx = 0, dodir = null, t0 = 0, plovi = false;
    const ljuljaj = (sad) => {
      if (!plovi) return; const dt = Math.min(0.03, (sad - t0) / 1000 || 0.016); t0 = sad;
      const val = dodir == null ? Math.sin(sad / 1150) * 1.5 : 0, valY = Math.sin(sad / 900) * 5;
      vu += ((cu + val - ug) * 46 - vu * 5) * dt; ug += vu * dt; vx += ((cx - px) * 60 - vx * 6.5) * dt; px += vx * dt;
      brodImg.style.transform = `translate3d(${px}px,${valY}px,0) rotate(${ug}deg)`; requestAnimationFrame(ljuljaj);
    };
    new IntersectionObserver((z) => { const v = z.at(-1).isIntersecting; if (v && !plovi) { plovi = true; t0 = performance.now(); requestAnimationFrame(ljuljaj); } if (!v) plovi = false; }).observe(brodEl);
    brodEl.addEventListener('pointerdown', (e) => { dodir = [e.clientX, e.clientY]; brodEl.setPointerCapture(e.pointerId); });
    brodEl.addEventListener('pointermove', (e) => { if (!dodir) return; const dx = e.clientX - dodir[0]; cx = ogr(dx * 0.35, -70, 70); cu = ogr(dx * 0.055, -13, 13); });
    const kraj = () => { dodir = null; cx = cu = 0; };
    brodEl.addEventListener('pointerup', kraj); brodEl.addEventListener('pointercancel', kraj);
  })();

  /* ---------- 3. meni ---------- */
  const SIROKO = new Set(['Rainbow roll', 'Tempura Roll', 'Deluxe Sushi Platter', 'Samurai Platter', 'Beef Wok', 'Ramen sous vide beef', 'Red curry shrimp soup', 'Black hokaido roll', 'Katsu Chicken', 'Mongol Beef', 'Pad thai chicken', 'Tempura kozice', 'Stone Grilled Steak', 'Fresh start', 'Peanut Butter Banana Sushi', 'Američki Palačinci', 'Losos salata', 'Kimono pasta']);
  const KAT = [['sushi', 'Sushi', 'gold-sushi-platter'], ['topla', 'Wok i topla jela', 'pileci-wok'], ['supe', 'Ramen i supe', 'red-curry-shrimp-soup'], ['dorucak', 'Doručak', 'fresh-start'], ['deserti', 'Deserti', 'americki-palacinci'], ['posebno', 'Posebna ponuda', 'black-hokaido-roll'], ['ostalo', 'Salate i prilozi', 'losos-salata'], ['pice', 'Piće', 'pice-narandza'], ['sve', 'Sve', 'deluxe-sushi-platter']];
  const lista = $('#lista'), upit = $('#trazi'), vrste = $('#vrste'), mrlja = $('.vrste-mrlja'), objava = $('#stanje');
  let kat = 'sushi', prikazano = [];
  const pad = new IntersectionObserver((u) => {
    let i = 0;
    u.forEach((x) => { if (!x.isIntersecting) return; const b = x.target; pad.unobserve(b); b.style.setProperty('--d', `${Math.min(i++, 7) * 55}ms`); const im = $('img', b), pusti = () => b.classList.replace('ceka', 'pada'); if (im.complete) pusti(); else im.onload = im.onerror = pusti; });
  }, { rootMargin: '0px 0px -6% 0px' });
  vrste.append(...KAT.map(([v, t, s]) => el('button', { type: 'button', 'data-v': v, 'aria-pressed': String(v === kat) }, el('img', { src: `assets/jela/${s}.webp`, alt: '', width: 46, height: 42 }), el('span', { text: t }))));
  function pomjeriMrlju() { const b = $('[aria-pressed=true]', vrste); if (!b) return; mrlja.style.width = `${b.offsetWidth}px`; mrlja.style.transform = `translateX(${b.offsetLeft}px)`; }

  function stavka(j) {
    const b = el('button', { type: 'button', class: 'jelo ceka', onclick: () => detalj.otvori(j, $('.jelo-slika img', b), prikazano) },
      el('span', { class: 'jelo-slika' }, slika(j), j.sast ? el('u', { text: 'sastojci' }) : null),
      el('b', { text: j.ime }), j.sastav ? el('i', { text: opis(j) }) : null, el('em', { text: broj(j.cijena) }, el('small', { text: 'KM' })));
    j.dugme = b; pad.observe(b);
    return el('li', { class: SIROKO.has(j.ime) ? (j.w / j.h < 1.4 ? 'siroko uz' : 'siroko') : null }, b);
  }
  function crtaj() {
    const q = bez(upit.value.trim()).split(/\s+/).filter(Boolean);
    prikazano = jela.filter((j) => (q.length ? q.every((w) => j.t.includes(w)) : kat === 'sve' || j.vrsta === kat));
    const grupe = new Map();
    prikazano.forEach((j) => { if (!grupe.has(j.grupa)) grupe.set(j.grupa, []); grupe.get(j.grupa).push(j); });
    pad.disconnect();
    lista.replaceChildren(...[...grupe].map(([g, js]) => el('div', { class: 'grupa' }, el('h3', { text: g }), el('ul', { class: 'jela' }, js.map(stavka)))));
    if (!prikazano.length) lista.append(el('p', { class: 'prazno', text: 'Nema takvog jela. Probaj drugi sastojak.' }));
    objava.textContent = `Prikazano: ${prikazano.length}`;
    vrste.classList.toggle('trazi-se', q.length > 0);
  }
  vrste.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    kat = b.dataset.v; upit.value = '';
    $$('button', vrste).forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    pomjeriMrlju(); crtaj();
    vrste.scrollTo({ left: b.offsetLeft - (vrste.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
    const vrh = lista.getBoundingClientRect().top + scrollY - 64 - 72;
    if (scrollY > vrh) scrollTo({ top: vrh, behavior: 'instant' });
  });
  let odgoda; upit.addEventListener('input', () => { clearTimeout(odgoda); odgoda = setTimeout(crtaj, 90); });
  crtaj(); pomjeriMrlju();
  document.fonts.ready.then(pomjeriMrlju); addEventListener('resize', pomjeriMrlju);

  /* ---------- detalj jela ---------- */
  const detalj = (() => {
    const d = $('#detalj'), list = $('.detalj-list', d), scena = $('.detalj-scena', d), im = $('#d-slika'), sunce = $('.detalj-sunce', d);
    let niz = [], idx = 0, izvor = null, let_ = [];
    const stani = () => { let_.forEach((a) => a.cancel()); let_ = []; };
    const an = (n, k, o) => { const a = n.animate(k, o); let_.push(a); return a; };
    function puni(j) {
      im.src = j.slika; im.alt = j.ime; { const v = new Image(); v.src = j.velika; im.dataset.jelo = j.ime; v.decode().then(() => { if (im.dataset.jelo === j.ime) im.src = v.src; }).catch(() => {}); } /* prvo mala koja je već tu, pa oštra */ $('#d-ime').textContent = j.ime; $('#d-grupa').textContent = j.grupa;
      brojcanik($('#d-cijena'), j.cijena);
      $('#d-sastav').replaceChildren(...j.sastav.split(' · ').filter(Boolean).map((s) => el('li', { text: s })));
      $('#d-napomena').textContent = `${j.sast ? 'Na slici su sastojci, ne gotovo jelo. ' : ''}Cijena je iz ponude za dostavu. Za alergene i cijenu u restoranu pitaj osoblje.`;
      $('.detalj-tekst', d).scrollTop = 0;
      sunce.style.transform = `rotate(${idx * 31}deg)`;
    }
    function otvori(j, odakle, sve) {
      stani(); niz = sve; idx = Math.max(0, sve.indexOf(j)); izvor = odakle; list.style.transform = ''; d.style.removeProperty('--zastor');
      puni(j); if (!d.open) d.showModal(); document.documentElement.style.overflow = 'hidden';
      const a = odakle && odakle.getBoundingClientRect(), b = im.getBoundingClientRect();
      an(d, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      an(list, siroko.matches ? [{ transform: 'scale(.94)' }, { transform: 'none' }] : [{ transform: 'translateY(46%)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
      if (a && a.width) {
        const s = Math.max(0.15, Math.min(a.width / b.width, a.height / b.height));
        an(im, [{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2 - (siroko.matches ? 0 : list.offsetHeight * 0.46)}px) scale(${s}) rotate(-14deg)` }, { transform: 'none' }], { duration: 720, easing: getComputedStyle(document.documentElement).getPropertyValue('--opruga') || 'ease-out' });
      }
      an(sunce, [{ transform: 'scale(.2) rotate(-80deg)', opacity: 0 }, { transform: sunce.style.transform, opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' });
      $$('.detalj-tekst > *', d).forEach((n, i) => an(n, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: 90 + i * 38, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
    }
    function zatvori() {
      if (!d.open) return; const kraj = () => { d.close(); stani(); list.style.transform = ''; d.style.removeProperty('--zastor'); document.documentElement.style.overflow = ''; const j = niz[idx], n = j && j.dugme && niz !== TRAKA && j.dugme.isConnected ? j.dugme : null; if (n) { n.focus({ preventScroll: true }); const r = n.getBoundingClientRect(); if (r.top < 130 || r.bottom > innerHeight) n.scrollIntoView({ block: 'center', behavior: 'instant' }); } };
      const od = getComputedStyle(list).transform; stani();
      d.style.setProperty('--zastor', 0);
      an(list, [{ transform: od, opacity: 1 }, siroko.matches ? { transform: 'scale(.95)', opacity: 0 } : { transform: 'translateY(104%)', opacity: 1 }], { duration: 230, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' }).onfinish = kraj;
    }
    function pomak(s) {
      stani(); idx = (idx + s + niz.length) % niz.length;
      const duh = im.cloneNode(); duh.removeAttribute('id'); duh.style.transform = getComputedStyle(im).transform; scena.append(duh);
      duh.animate([{ transform: im.style.transform || 'none', opacity: 1 }, { transform: `translateX(${-s * 115}%) rotate(${-s * 34}deg) scale(.7)`, opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.4,0,.7,.4)' }).onfinish = () => duh.remove();
      im.style.transform = ''; puni(niz[idx]);
      an(im, [{ transform: `translateX(${s * 115}%) rotate(${s * 40}deg) scale(.7)` }, { transform: 'none' }], { duration: 620, delay: 60, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
      ['#d-ime', '#d-sastav', '#d-grupa'].forEach((q, i) => an($(q), [{ opacity: 0, transform: `translateX(${s * 26}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, delay: i * 25, easing: 'ease-out', fill: 'backwards' }));
    }
    $('#d-zatvori').onclick = zatvori; $('#d-lijevo').onclick = () => pomak(-1); $('#d-desno').onclick = () => pomak(1);
    d.addEventListener('cancel', (e) => { e.preventDefault(); zatvori(); });
    d.addEventListener('click', (e) => { if (e.target === d) zatvori(); });
    d.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') pomak(1); if (e.key === 'ArrowLeft') pomak(-1); });
    /* prst vodi list: dolje zatvara, u stranu mijenja jelo */
    let p = null;
    scena.addEventListener('pointerdown', (e) => { if (e.button) return; stani(); p = { x: e.clientX, y: e.clientY, t: e.timeStamp, os: null, dx: 0, dy: 0 }; scena.setPointerCapture(e.pointerId); });
    scena.addEventListener('pointermove', (e) => {
      if (!p) return; p.dx = e.clientX - p.x; p.dy = e.clientY - p.y;
      if (!p.os && Math.hypot(p.dx, p.dy) > 7) p.os = Math.abs(p.dx) > Math.abs(p.dy) || siroko.matches ? 'x' : 'y';
      if (p.os === 'y') { const y = p.dy > 0 ? p.dy : p.dy * 0.12; list.style.transform = `translateY(${y}px)`; d.style.setProperty('--zastor', ogr(1 - y / 420, 0, 1)); }
      if (p.os === 'x') im.style.transform = `translateX(${p.dx}px) rotate(${p.dx * 0.07}deg)`;
    });
    const pusti = (e) => {
      if (!p) return; const q = p; p = null; const v = 1 / Math.max(1, e.timeStamp - q.t);
      if (q.os === 'y') { if (q.dy > 130 || (q.dy > 36 && q.dy * v > 0.55)) return zatvori(); const od = list.style.transform; list.style.transform = ''; d.style.removeProperty('--zastor'); an(list, [{ transform: od }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' }); }
      if (q.os === 'x') { if (Math.abs(q.dx) > 70 || Math.abs(q.dx * v) > 0.5) return pomak(q.dx < 0 ? 1 : -1); const od = im.style.transform; im.style.transform = ''; an(im, [{ transform: od }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.16,1,.3,1)' }); }
    };
    scena.addEventListener('pointerup', pusti); scena.addEventListener('pointercancel', pusti);
    return { otvori, zatvori };
  })();

  /* ---------- 4. i 5. štapići, zalazak, navigacija: vezani za skrol ---------- */
  const hvat = $('#hvat'), stapici = $$('.stap', hvat), zalogaj = $('img', hvat), zalazak = $('#zalazak'), figura = $('.posjeta figure'), linkovi = $$('.vrh nav a');
  const odjeljci = linkovi.map((a) => $(a.getAttribute('href')));
  let zakazano = false, stisak = 0;
  function naSkrol() {
    zakazano = false; const vh = innerHeight;
    kistovi.forEach(crtajKist);
    let r = hvat.getBoundingClientRect();
    if (r.top < vh + 60 && r.bottom > -60) {
      const p = ogr((vh - r.top) / (vh * 0.62), 0, 1), st = mek(ogr(p * 1.7, 0, 1)), diz = mek(ogr((p - 0.5) * 2, 0, 1));
      const W = r.width, H = r.height, iw = zalogaj.offsetWidth, ih = zalogaj.offsetHeight;
      const kut = -0.4 + (1 - diz) * 0.09, ux = Math.cos(kut), uy = Math.sin(kut), nx = uy, ny = -ux;
      const sx = W * 0.36, sy = H * (0.6 + (1 - diz) * 0.16), gap = iw * (0.47 - stisak * 0.05) + (1 - st) * H * 0.2, D = W * 1.05;
      stapici.forEach((s, i) => {
        const z = i ? -1 : 1, bok = H * 0.1 + (1 - st) * H * 0.16;
        const ax = sx - ux * ih * 0.2 + nx * gap * z, ay = sy - uy * ih * 0.2 + ny * gap * z, bx = sx + ux * D + nx * bok * z, by = sy + uy * D + ny * bok * z;
        s.style.width = `${Math.hypot(bx - ax, by - ay)}px`; s.style.transform = `translate(${ax}px,${ay - s.offsetHeight / 2}px) rotate(${Math.atan2(by - ay, bx - ax)}rad)`;
      });
      zalogaj.style.transform = `translate(${sx - iw / 2}px,${sy - ih / 2}px) rotate(${kut + Math.PI / 2 + (1 - st) * -0.16}rad) scale(${1 - stisak * 0.05},${1 + stisak * 0.03})`;
    }    r = zalazak.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0) zalazak.style.setProperty('--zalaz', `${(ogr((vh - r.top) / (vh * 0.35 + r.height * 0.75), 0, 1) * 0.42 - 0.04) * 100}%`);
    r = figura.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0) figura.style.setProperty('--pomak', `${((r.top + r.height / 2) / vh - 0.5) * -9}%`);
    let na = -1; odjeljci.forEach((o, i) => { if (o.getBoundingClientRect().top < vh * 0.4) na = i; });
    linkovi.forEach((a, i) => (i === na ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  }
  const zakazi = () => { if (!zakazano) { zakazano = true; requestAnimationFrame(naSkrol); } };
  addEventListener('scroll', zakazi, { passive: true });
  addEventListener('resize', () => { kistovi.forEach((k) => { k.p = -1; }); zakazi(); });
  new ResizeObserver(() => { kistovi.forEach((k) => { k.p = -1; }); zakazi(); }).observe(document.body);
  $$('.dostava .dugme').forEach((b) => { const s = (v) => () => { stisak = v; naSkrol(); }; b.addEventListener('pointerenter', s(1)); b.addEventListener('pointerleave', s(0)); });
  const vidi = new IntersectionObserver((u) => u.forEach((x) => x.target.classList.toggle('vidi', x.isIntersecting)), { rootMargin: '80px' });
  vidi.observe($('#brod')); vidi.observe($('#posjeta'));
  naSkrol();
  /* Pregledač svaki novi stil (preliv, sjenu, elipsu) prevodi za grafičku tek kad ga prvi put crta i tada zastane 150 do 300 ms.
     Zato se dijelovi ispod heroja jednom nacrtaju odmah pri otvaranju, sitni i nevidljivi, pa skrol kasnije nema šta čekati. */
  (() => {
    const g = el('div', { class: 'grijanje', 'aria-hidden': 'true' }); g.inert = true;
    for (const [s, kl] of [['.vrh', 'vrh nad-scenom na-suncu'], ['#brod', 'brod vidi'], ['#meni', 'meni'], ['.dostava', ''], ['#posjeta', 'posjeta vidi']]) {
      const n = $(s).cloneNode(true); if (kl) n.className = kl;
      for (const x of [n, ...$$('[id]', n)]) x.removeAttribute('id');
      $$('canvas', n).forEach((x) => x.remove()); $$('.grupa ~ .grupa, .grupa .jelo ~ .jelo, .grupa li ~ li', n).forEach((x) => x.remove()); if (s !== '#brod' && s !== '#meni') $$('img', n).forEach((x) => x.remove());
      $$('img', n).forEach((x) => { x.loading = 'eager'; x.style.opacity = 1; });
      g.append(n);
    }
    const tanjir = $('.keramika').cloneNode(); tanjir.style.transform = 'scale(20)'; g.append(tanjir); /* poništi umanjenje: sitan se crta drugačije */
    document.body.append(g);
    const kraj = () => setTimeout(() => g.remove(), 900); if (document.readyState === 'complete') kraj(); else addEventListener('load', kraj, { once: true });
  })();
})();
