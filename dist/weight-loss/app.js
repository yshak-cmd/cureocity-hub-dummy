(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // Phones never pin: no held sheets, scrubbed scan or turning ring. Upright phones get their own page that
  // moves with the thumb (see "the page answers the thumb" below); a phone on its side (a short touch screen)
  // gets the still layout, which fits there. Read once, at load.
  const phone = matchMedia('(max-width: 760px)').matches;
  const sideways = matchMedia('(max-height: 500px) and (pointer: coarse)').matches;
  const calm = reducedMotion.matches || phone || sideways;
  if (phone) document.documentElement.classList.add('wl-mob');

  // Keep the referral context in WhatsApp enquiries without collecting visitor health data.
  const query = new URLSearchParams(location.search);
  const sourceLabels = { orb: 'Orb', healthscape: 'Healthscape', instagram: 'Instagram', facebook: 'Facebook', google: 'Google' };
  const source = sourceLabels[query.get('utm_source')?.toLowerCase()];
  const withSource = (href) => {
    if (!source || !href.startsWith('https://wa.me/')) return href;
    const url = new URL(href);
    url.searchParams.set('text', `${url.searchParams.get('text')} I came from ${source}.`);
    return url.href;
  };
  $$('[data-enquiry]').forEach((link) => { link.href = withSource(link.href); });
  const keepUtm = (link) => {
    const url = new URL(link.getAttribute('href'), location.origin);
    if (url.origin !== location.origin || url.pathname === location.pathname) return;
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach((key) => {
      const value = query.get(key);
      if (value && value.length <= 120) url.searchParams.set(key, value);
    });
    link.href = url.pathname + url.search + url.hash;
  };
  $$('a[href^="/"]').forEach(keepUtm);

  // Header, as on the Orb site: the bar tightens once you scroll, takes its tone from the section
  // under it, the glass capsule marks where you are, and on phones the links fold into a menu.
  const nav = $('.wl-nav');
  if (nav) {
    const pillLinks = $$('.wl-nav-pill a', nav);
    const ind = $('.wl-nav-ind', nav);
    const targets = pillLinks.map((a) => $(a.hash));
    // Sections that set the bar's tone. Where two overlap (a sheet sliding over another), the later one is on top.
    const toneSecs = $$('[data-nav]');
    let on = -2;
    const placeInd = (k) => {
      if (!ind) return;
      if (k < 0) { ind.style.opacity = 0; return; }
      const a = pillLinks[k];
      ind.style.opacity = 1;
      ind.style.width = `${a.offsetWidth}px`;
      ind.style.transform = `translateX(${a.offsetLeft}px)`;
    };
    const syncNav = () => {
      nav.classList.toggle('is-scrolled', scrollY > 30);
      // At the hero only the logo and the menu show. The opening scene drives this while it is live.
      if (!document.querySelector('.wl-scene.is-live')) nav.classList.toggle('is-hero', scrollY < 30);
      const probe = nav.offsetHeight / 2;
      let tone = 'light';
      toneSecs.forEach((sec) => { const r = sec.getBoundingClientRect(); if (r.top <= probe && r.bottom > probe) tone = sec.dataset.nav; });
      nav.dataset.tone = tone === 'dark' ? 'dark' : 'light';
      let k = -1;
      targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top < innerHeight * .45) k = i; });
      if (k !== on) {
        on = k;
        pillLinks.forEach((a, i) => a.classList.toggle('is-on', i === k));
        placeInd(k);
      }
    };
    let navRaf = 0;
    addEventListener('scroll', () => { if (!navRaf) navRaf = requestAnimationFrame(() => { navRaf = 0; syncNav(); }); }, { passive: true });
    addEventListener('resize', () => { placeInd(on); });
    syncNav();

    const menu = $('.wl-nav-menu', nav);
    const sheet = $('#wl-nav-sheet');
    if (menu && sheet) {
      const sheetLinks = $$('.wl-ns-links a', sheet);
      let shut = 0;
      let openY = 0;
      const isOpen = () => nav.classList.contains('is-open');
      const setMenu = (open, focusBack) => {
        if (open === isOpen()) return;
        clearTimeout(shut);
        if (open) {
          let cur = null;
          sheetLinks.forEach((a) => { const t = $(a.hash); if (t && t.getBoundingClientRect().top < innerHeight * .45) cur = a; });
          sheetLinks.forEach((a) => (a === cur ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
          sheet.hidden = false;
          void sheet.offsetWidth;
          nav.classList.add('is-open');
          openY = scrollY;
          menu.setAttribute('aria-expanded', 'true');
          menu.setAttribute('aria-label', 'Close menu');
          sheetLinks[0].focus({ preventScroll: true });
        } else {
          nav.classList.remove('is-open');
          menu.setAttribute('aria-expanded', 'false');
          menu.setAttribute('aria-label', 'Open menu');
          shut = setTimeout(() => { sheet.hidden = true; }, 420);
          if (focusBack) menu.focus({ preventScroll: true });
        }
      };
      menu.addEventListener('click', () => setMenu(!isOpen()));
      sheet.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
      document.addEventListener('click', (e) => { if (isOpen() && !sheet.contains(e.target) && !menu.contains(e.target)) setMenu(false); });
      addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setMenu(false, true); });
      addEventListener('scroll', () => { if (isOpen() && Math.abs(scrollY - openY) > 80) setMenu(false); }, { passive: true });
      matchMedia('(min-width: 961px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
    }
  }

  // Opening scene. At the top she is still, under the headline. As you scroll she rises into place,
  // a scan reads her (she holds still for it), then her clip plays through the last three steps.
  // Cards float near her and never point at her.
  const scene = $('.wl-scene');
  if (scene) {
    const track = $('.wl-scene-track', scene);
    const canvas = $('.wl-scene-canvas', scene);
    const status = $('[data-status]', scene);
    const steps = $$('.wl-step', scene);
    const rail = $$('.wl-rail i', scene);
    const inEls = $$('[data-in]', scene);
    const STEPS = ['measure', 'review', 'plan', 'keep'];
    const FRAMES = 121;
    const KEY = [0, 0, 40, 80, 120]; // frame at the start of each step; she holds still while the scan runs
    const HERO = .1;                  // share of the scroll used to bring her up into place
    const SCAN = .7;                  // share of the measure step the scan takes
    const live = !calm;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    let state = '';
    let scan = -1;
    const counted = new Set();

    // Fill the 75+ marker grid (80 cells, 75 light up).
    $$('.wl-grid', scene).forEach((g) => { g.innerHTML = '<i></i>'.repeat(80); });

    // Numbers count up, rings and bars fill, the grid lights cell by cell.
    const count = (card, instant) => {
      card.classList.add('is-counted');
      const cells = $$('.wl-grid i', card).slice(0, 75);
      $$('[data-count]', card).forEach((el) => {
        const to = Number(el.dataset.count), dp = Number(el.dataset.dp);
        if (instant) { el.textContent = to.toFixed(dp); return; }
        const t0 = performance.now();
        const tick = (now) => {
          const t = clamp((now - t0) / 1100, 0, 1);
          el.textContent = (to * ease(t)).toFixed(dp);
          cells.forEach((c, i) => c.classList.toggle('is-on', i < Math.round(75 * ease(t))));
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      if (instant) cells.forEach((c) => c.classList.add('is-on'));
    };

    // Which cards float in: the ones for this step; while measuring, each waits for the scan to reach it.
    const paintIn = () => {
      inEls.forEach((el) => {
        let on = el.dataset.in.split(' ').includes(state);
        if (on && el.dataset.at) on = scan >= Number(el.dataset.at);
        el.classList.toggle('is-in', on);
        if (on && !counted.has(el) && el.querySelector('[data-count]')) { counted.add(el); count(el, !live); }
      });
    };
    const setScan = (s) => {
      if (s === scan) return;
      scan = s;
      scene.style.setProperty('--scan', `${(4 + 92 * s).toFixed(2)}%`);
      scene.classList.toggle('is-scanning', state === 'measure' && s > 0 && s < 1);
      scene.classList.toggle('is-scanned', s >= 1);
      status.textContent = s >= 1 ? 'Ready for your doctor' : 'Measuring';
    };
    const setState = (next) => {
      if (next === state) return;
      state = next;
      scene.dataset.state = next;
      if (live) $('.wl-nav')?.classList.toggle('is-hero', next === 'hero');
      steps.forEach((s) => s.classList.toggle('is-active', s.dataset.step === next));
    };

    // Her frames: 121 stills from clip A, drawn to a canvas as the page scrolls.
    const set = matchMedia('(max-width: 900px)').matches ? 'seq-m' : 'seq-d';
    const imgs = new Array(FRAMES);
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.height = set === 'seq-m' ? 720 : 1200;
    let want = 0, drawn = -1;
    const nearest = (i) => {
      for (let d = 0; d < FRAMES; d++) {
        if (imgs[i - d]) return i - d;
        if (imgs[i + d]) return i + d;
      }
      return -1;
    };
    const draw = () => {
      const k = nearest(want);
      if (k < 0 || k === drawn) return;
      ctx.drawImage(imgs[k], 0, 0, canvas.width, canvas.height);
      drawn = k;
      canvas.classList.add('is-ready');
    };
    const load = (i) => new Promise((done) => {
      if (imgs[i]) { done(); return; }
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { imgs[i] = im; done(); if (Math.abs(i - want) < Math.abs(drawn - want) || drawn < 0) draw(); };
      im.onerror = done;
      im.src = `/assets/wl-scan/${set}/${String(i + 1).padStart(3, '0')}.webp`;
    });
    const loadAll = async () => {
      if (navigator.connection && navigator.connection.saveData) return;
      const order = [];
      [8, 4, 2, 1].forEach((step) => { for (let i = 0; i < FRAMES; i += step) if (!order.includes(i)) order.push(i); });
      if (!order.includes(FRAMES - 1)) order.splice(1, 0, FRAMES - 1);
      let next = 0;
      const worker = async () => { while (next < order.length) await load(order[next++]); };
      await Promise.all([worker(), worker(), worker(), worker()]);
    };


    // Body scan: a fine mesh of light dots wraps her body, the way a projected grid curves round a
    // face. A soft light glides over her and lights the mesh beneath it, with a glow running down her
    // sides as it goes. The pointer takes the light wherever it moves and a tap sends a ripple across
    // the mesh. As the light passes a part of her, a progress reading surfaces beside her and fades.
    // The mesh is shaped from the cut-out's own outline (hair counts as outside, so it curves at the
    // hairline and stays on skin and clothes). Runs only while the hero is on screen.
    const makeMesh = () => {
      const pin = $('.wl-scene-pin', scene);
      const media = $('.wl-scene-media', scene);
      const cut = $('.wl-hero-cut', scene);
      const cv = $('.wl-skin', scene);
      const readsEl = $('.wl-reads', scene);
      if (!pin || !media || !cut || !cv || !readsEl) return null;
      const g = cv.getContext('2d');
      const small = innerWidth <= 900;
      const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
      const sprite = (stops) => {
        const n = 64;
        const c = document.createElement('canvas');
        c.width = c.height = n;
        const x = c.getContext('2d');
        const gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
        stops.forEach(([o, col]) => gr.addColorStop(o, col));
        x.fillStyle = gr;
        x.fillRect(0, 0, n, n);
        return c;
      };
      const CORE = sprite([[0, 'rgba(255,255,255,1)'], [.34, 'rgba(255,242,247,1)'], [.62, 'rgba(255,190,210,.5)'], [1, 'rgba(255,170,198,0)']]);
      const HALO = sprite([[0, 'rgba(255,160,190,.95)'], [.28, 'rgba(244,112,152,.45)'], [1, 'rgba(236,94,128,0)']]);

      // Her outline, read from the cut-out's alpha at low resolution.
      const MW = 152;
      let M = null;
      const readMask = () => {
        if (M || !cut.naturalWidth) return;
        const MH = Math.round((MW * cut.naturalHeight) / cut.naturalWidth);
        const oc = document.createElement('canvas');
        oc.width = MW;
        oc.height = MH;
        const oc2 = oc.getContext('2d', { willReadFrequently: true });
        oc2.drawImage(cut, 0, 0, MW, MH);
        let px;
        try { px = oc2.getImageData(0, 0, MW, MH).data; } catch (e) { return; }
        const N = MW * MH;
        const her = new Uint8Array(N), body = new Uint8Array(N), lum = new Float32Array(N);
        for (let i = 0; i < N; i++) {
          const a = px[i * 4 + 3];
          lum[i] = a > 12 ? (.2126 * px[i * 4] + .7152 * px[i * 4 + 1] + .0722 * px[i * 4 + 2]) / 255 : 0;
          her[i] = a > 127 ? 1 : 0;
          body[i] = her[i] && lum[i] > .17 ? 1 : 0;
        }
        // Chamfer distance to the nearest seed cell. The picture's own edges don't count as an edge,
        // so where she runs off the crop the mesh carries on flat.
        const dist = (seed) => {
          const d = new Float32Array(N);
          const S2 = Math.SQRT2;
          for (let i = 0; i < N; i++) d[i] = seed[i] ? 0 : 1e6;
          for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
            const i = y * MW + x;
            let v = d[i];
            if (!v) continue;
            if (x > 0) v = Math.min(v, d[i - 1] + 1);
            if (y > 0) {
              v = Math.min(v, d[i - MW] + 1);
              if (x > 0) v = Math.min(v, d[i - MW - 1] + S2);
              if (x < MW - 1) v = Math.min(v, d[i - MW + 1] + S2);
            }
            d[i] = v;
          }
          for (let y = MH - 1; y >= 0; y--) for (let x = MW - 1; x >= 0; x--) {
            const i = y * MW + x;
            let v = d[i];
            if (!v) continue;
            if (x < MW - 1) v = Math.min(v, d[i + 1] + 1);
            if (y < MH - 1) {
              v = Math.min(v, d[i + MW] + 1);
              if (x < MW - 1) v = Math.min(v, d[i + MW + 1] + S2);
              if (x > 0) v = Math.min(v, d[i + MW - 1] + S2);
            }
            d[i] = v;
          }
          return d;
        };
        // Close small holes (eyes, brows, shadows) so the mesh doesn't fold round them.
        const near = dist(body);
        const grown = new Uint8Array(N);
        for (let i = 0; i < N; i++) grown[i] = near[i] <= 2.5 ? 0 : 1;
        const inner = dist(grown);
        for (let i = 0; i < N; i++) body[i] = inner[i] > 2.5 ? 1 : 0;
        const out = new Uint8Array(N);
        for (let i = 0; i < N; i++) out[i] = 1 - body[i];
        const din = dist(out), dout = dist(body);
        const sd = new Float32Array(N);
        for (let i = 0; i < N; i++) sd[i] = body[i] ? din[i] - .5 : .5 - dout[i];
        const sm = new Float32Array(N);
        for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
          let s = 0, c = 0;
          for (let v = -2; v <= 2; v++) {
            const yy = y + v;
            if (yy < 0 || yy >= MH) continue;
            for (let u = -2; u <= 2; u++) {
              const xx = x + u;
              if (xx < 0 || xx >= MW) continue;
              s += sd[yy * MW + xx];
              c++;
            }
          }
          sm[y * MW + x] = s / c;
        }
        const gx = new Float32Array(N), gy = new Float32Array(N);
        for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
          const i = y * MW + x;
          gx[i] = (sm[y * MW + Math.min(MW - 1, x + 1)] - sm[y * MW + Math.max(0, x - 1)]) / 2;
          gy[i] = (sm[Math.min(MH - 1, y + 1) * MW + x] - sm[Math.max(0, y - 1) * MW + x]) / 2;
        }
        // Per row: where her body sits (for the light's path) and where her whole outline ends,
        // hair included (for placing readings clear of her).
        const bodyL = new Float32Array(MH), bodyR = new Float32Array(MH), herL = new Float32Array(MH), herR = new Float32Array(MH);
        for (let y = 0; y < MH; y++) {
          let bl = -1, br = -1, hl = -1, hr = -1;
          for (let x = 0; x < MW; x++) {
            const i = y * MW + x;
            if (din[i] >= 1.5 && body[i]) { if (bl < 0) bl = x; br = x; }
            if (her[i]) { if (hl < 0) hl = x; hr = x; }
          }
          bodyL[y] = bl < 0 ? MW * .3 : bl;
          bodyR[y] = br < 0 ? MW * .7 : br;
          herL[y] = hl < 0 ? MW * .3 : hl;
          herR[y] = hr < 0 ? MW * .7 : hr;
        }
        // A clip for each frame: her cut-out with the hair taken out, soft at the hairline, so light
        // lands only on skin and clothes and never spills onto the background.
        const soft = document.createElement('canvas');
        soft.width = MW;
        soft.height = MH;
        const sc = soft.getContext('2d');
        const sdat = sc.createImageData(MW, MH);
        for (let i = 0; i < N; i++) { sdat.data[i * 4 + 3] = Math.round(255 * smooth(-1.6, .5, sd[i])); }
        sc.putImageData(sdat, 0, 0);
        const skin = document.createElement('canvas');
        skin.width = Math.min(760, cut.naturalWidth);
        skin.height = Math.round((skin.width * cut.naturalHeight) / cut.naturalWidth);
        const kc = skin.getContext('2d');
        kc.drawImage(cut, 0, 0, skin.width, skin.height);
        kc.globalCompositeOperation = 'destination-in';
        kc.imageSmoothingQuality = 'high';
        kc.drawImage(soft, 0, 0, skin.width, skin.height);
        M = { MH, sd, gx, gy, lum, bodyL, bodyR, herL, herR, skin };
        needBuild = true;
      };
      const samp = (a, mx, my) => {
        mx = clamp(mx, 0, MW - 1.001);
        my = clamp(my, 0, M.MH - 1.001);
        const x0 = mx | 0, y0 = my | 0, fx = mx - x0, fy = my - y0, i = y0 * MW + x0;
        return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + MW] * (1 - fx) + a[i + MW + 1] * fx) * fy;
      };

      // The mesh: a square grid of dots, bent round her as if laid on a rounded surface, so dots
      // crowd towards her edges and fade where the surface turns away.
      let Wc = 0, Hc = 0, dpr = 1, S = 8, cols = 0, rows = 0, n = 0, needBuild = true;
      let X, Y, NX, NY, NZ, WT, RIM, PH, ON, DX, DY, BV, RG;
      const build = () => {
        const r = cut.getBoundingClientRect();
        if (!M || r.width < 40) return false;
        Wc = r.width;
        Hc = r.height;
        dpr = Math.min(small ? 1.75 : 2, devicePixelRatio || 1);
        cv.width = Math.round(Wc * dpr);
        cv.height = Math.round(Hc * dpr);
        S = clamp(Wc / (small ? 50 : 62), 7, 11);
        cols = Math.ceil(Wc / S) + 1;
        rows = Math.ceil(Hc / S) + 1;
        n = cols * rows;
        X = new Float32Array(n); Y = new Float32Array(n); NX = new Float32Array(n); NY = new Float32Array(n);
        NZ = new Float32Array(n); WT = new Float32Array(n); RIM = new Float32Array(n); PH = new Float32Array(n);
        DX = new Float32Array(n); DY = new Float32Array(n); BV = new Float32Array(n); RG = new Float32Array(n); ON = new Uint8Array(n);
        const fx = Wc / MW, fy = Hc / M.MH;
        const R = clamp(Wc * .14, 24, 110);
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          const x0 = i * S, y0 = j * S, mx = x0 / fx, my = y0 / fy;
          const sd = samp(M.sd, mx, my) * fx;
          if (sd < -R * .57) continue;
          let x = x0, y = y0, nx = 0, ny = 0, nz = 1;
          const a = R - sd;
          if (a > 0) {
            const th = a / R;
            if (th >= 1.52) continue;
            let ux = -samp(M.gx, mx, my), uy = -samp(M.gy, mx, my);
            const l = Math.hypot(ux, uy);
            if (l > 1e-3) { ux /= l; uy /= l; } else { ux = uy = 0; }
            const off = R * Math.sin(th) - a;
            x += ux * off;
            y += uy * off;
            nz = Math.cos(th);
            nx = ux * Math.sin(th);
            ny = uy * Math.sin(th);
          }
          if (samp(M.sd, x / fx, y / fy) < -.7) continue;
          const lm = samp(M.lum, x / fx, y / fy);
          if (lm < .1) continue;
          X[k] = x; Y[k] = y; NX[k] = nx; NY[k] = ny; NZ[k] = nz;
          WT[k] = .4 + .6 * smooth(.12, .38, lm);
          RIM[k] = smooth(.72, .12, nz);
          PH[k] = Math.random() < .06 ? Math.random() * 6.283 : -1;
          ON[k] = 1;
        }
        Lx = Wc * .5;
        Ly = Hc * .3;
        return true;
      };

      // Readings: what a weight-loss programme tracks, shown as progress. Illustrative numbers;
      // the doctors sign off the copy before this goes live.
      const IC = {
        moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
        heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/>',
        ring: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 7.7 10.2"/>',
        weights: '<path d="M6.5 8v8M17.5 8v8M3.5 10v4M20.5 10v4M6.5 12h11"/>',
        ruler: '<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/>',
        layers: '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>',
        scale: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M8.5 10a5 5 0 0 1 7 0M12 10l1.4-1.8"/>',
        gauge: '<path d="M4.6 16.5a8 8 0 1 1 14.8 0"/><path d="M12 15.5l3.2-4.8"/>',
        steps: '<path d="M8.5 4c1.5 0 2.4 1.6 2.4 3.6s-.9 4.4-2.4 4.4-2.4-2.4-2.4-4.4S7 4 8.5 4zM6.6 14.5h3.8v1.8a1.9 1.9 0 0 1-3.8 0zM15.5 8c1.5 0 2.4 1.6 2.4 3.6s-.9 4.4-2.4 4.4-2.4-2.4-2.4-4.4S14 8 15.5 8zM13.6 18.5h3.8v.6a1.9 1.9 0 0 1-3.8 0z"/>',
      };
      const ARROW = {
        down: '<path d="M12 5v14M6.5 13.5L12 19l5.5-5.5"/>',
        up: '<path d="M12 19V5M6.5 10.5L12 5l5.5 5.5"/>',
        kept: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
      };
      const TREND = {
        down: [.12, .2, .16, .34, .42, .58, .66, .84],
        up: [.86, .8, .82, .62, .56, .4, .3, .16],
        kept: [.5, .44, .52, .46, .5, .45, .49, .48],
      };
      const READS = {
        head: [
          { k: 'Sleep', a: 370, b: 425, hm: 1, d: '55 m', t: 'up', ic: 'moon' },
          { k: 'Resting heart rate', a: 78, b: 72, dp: 0, suf: ' bpm', d: '6 bpm', t: 'down', ic: 'heart' },
        ],
        chest: [
          { k: 'Body fat', a: 38, b: 36.2, dp: 1, suf: '%', d: '1.8%', t: 'down', ic: 'ring' },
          { k: 'Muscle mass', a: 23.8, b: 23.8, dp: 1, suf: ' kg', d: 'Kept', t: 'kept', ic: 'weights' },
          { k: 'BMI · Asian scale', a: 27.1, b: 26.2, dp: 1, d: '0.9', t: 'down', ic: 'gauge' },
        ],
        waist: [
          { k: 'Weight', a: 75, b: 72.4, dp: 1, suf: ' kg', d: '2.6 kg', t: 'down', ic: 'scale' },
          { k: 'Waist', a: 94, b: 90, dp: 0, suf: ' cm', d: '4 cm', t: 'down', ic: 'ruler' },
          { k: 'Visceral fat', a: 9, b: 7, dp: 0, pre: 'Level ', d: '2', t: 'down', ic: 'layers' },
          { k: 'Daily steps', a: 5240, b: 8400, dp: 0, d: '3,160', t: 'up', ic: 'steps' },
        ],
      };
      const REGIONS = small
        ? [['chest', .42, .6], ['waist', .6, .86]]
        : [['head', .12, .36], ['chest', .36, .58], ['waist', .58, .86]];
      const fmt = (r, v) => {
        if (r.hm) { const m = Math.round(v); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`; }
        return (r.pre || '') + (r.b >= 1000 ? Math.round(v).toLocaleString('en-IN') : v.toFixed(r.dp)) + (r.suf || '');
      };
      const spark = (t) => TREND[t].map((v, i) => `${(i * 8).toFixed(0)},${(3 + v * 18).toFixed(1)}`).join(' ');
      const cyc = { waist: -1 };
      let shown = [];
      let side = 1;
      let lastSpawn = -9;
      let lastRegion = '';

      const retire = (el) => {
        if (!el.isConnected || el.classList.contains('is-out')) return;
        shown = shown.filter((e) => e !== el);
        el.classList.add('is-out');
        setTimeout(() => el.remove(), 700);
      };
      const spawn = (name, yN, force) => {
        if (!M || (!force && T - lastSpawn < 1.6)) return;
        if (shown.length >= 2) retire(shown[0]);
        lastSpawn = T;
        const list = READS[name];
        cyc[name] = ((cyc[name] ?? -1) + 1) % list.length;
        const r = list[cyc[name]];
        side = -side;
        const el = document.createElement('p');
        el.className = `wl-read wl-glass ${side > 0 ? 'is-right' : 'is-left'}`;
        el.innerHTML = `<span class="wl-read-ic"><svg viewBox="0 0 24 24">${IC[r.ic]}</svg></span>`
          + '<span class="wl-read-tx"><span class="wl-read-k"></span><span class="wl-read-row"><span class="wl-read-v"></span>'
          + `<span class="wl-read-d"><svg viewBox="0 0 24 24">${ARROW[r.t]}</svg><span></span></span></span></span>`
          + `<svg class="wl-read-sp" viewBox="0 0 56 24"><polyline pathLength="1" points="${spark(r.t)}"/><circle cx="56" cy="${(3 + TREND[r.t][7] * 18).toFixed(1)}" r="2.6"/></svg>`;
        $('.wl-read-k', el).textContent = r.k;
        $('.wl-read-d span', el).textContent = r.d;
        const val = $('.wl-read-v', el);
        val.textContent = fmt(r, r.b);
        readsEl.append(el);
        // Beside her outline at the light's height, kept on screen and clear of the heading and strip.
        const w = el.offsetWidth, h = el.offsetHeight;
        const cr = cut.getBoundingClientRect(), mr = media.getBoundingClientRect();
        const vw = document.documentElement.clientWidth;
        const row = clamp(Math.round(yN * M.MH), 0, M.MH - 1);
        const gap = Math.max(14, cr.width * .03);
        let x = side > 0 ? cr.left + (M.herR[row] / MW) * cr.width + gap : cr.left + (M.herL[row] / MW) * cr.width - gap;
        x = side > 0 ? Math.min(x, vw - 12 - w) : Math.max(x, 12 + w);
        const copy = $('.wl-hero-copy', scene), tick = $('.wl-ticker', scene);
        const top = copy ? copy.getBoundingClientRect().bottom + 12 : 0;
        const bot = tick ? tick.getBoundingClientRect().top - 10 : innerHeight;
        let y = cr.top + yN * cr.height - h / 2;
        y = Math.max(top, Math.min(y, bot - h));
        el.style.left = `${(x - mr.left).toFixed(1)}px`;
        el.style.top = `${(y - mr.top).toFixed(1)}px`;
        shown.push(el);
        requestAnimationFrame(() => el.classList.add('is-in'));
        const t0 = performance.now();
        const tick2 = (now) => {
          const t = Math.min(1, (now - t0) / 1100);
          val.textContent = fmt(r, r.a + (r.b - r.a) * ease(t));
          if (t < 1 && el.isConnected) requestAnimationFrame(tick2);
          else el.classList.add('is-done');
        };
        val.textContent = fmt(r, r.a);
        requestAnimationFrame(tick2);
        setTimeout(() => retire(el), 3800);
      };

      let running = false, raf = 0, last = 0, T = 0, Lx = 0, Ly = 0, ps = 0;
      const ptr = { x: 0, y: 0, on: false, seen: -9 };
      const pulses = [];
      const segs = [[], [], [], [], []];
      // With no pointer, the light glides from her face to her waist and back, weaving across her.
      const path = () => {
        const yN = .17 + .62 * (.5 - .5 * Math.cos((T * Math.PI * 2) / 13 + 2.2));
        const row = clamp(Math.round(yN * M.MH), 0, M.MH - 1);
        const l = M.bodyL[row] / MW, r = M.bodyR[row] / MW;
        return [((l + r) / 2 + Math.sin(T * .8) * (r - l) * .26) * Wc, yN * Hc];
      };

      const draw = (dt) => {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, Wc, Hc);
        const live = ptr.on && T - ptr.seen < 2.4;
        ps += ((live ? 1 : 0) - ps) * Math.min(1, dt * 3);
        const [ix, iy] = path();
        const kk = Math.min(1, dt * (live ? 6 : 1.6));
        Lx += ((live ? ptr.x : ix) - Lx) * kk;
        Ly += ((live ? ptr.y : iy) - Ly) * kk;
        const sig = Wc * (small ? .11 : .085), i2s = 1 / (2 * sig * sig);
        const Hl = Wc * .2;
        const bw = Hc * .009, iBand = 1 / (2 * bw * bw);
        const rw = Hc * .09, iRim = 1 / (2 * rw * rw);
        const pr = Wc * .085, iP = 1 / (2 * pr * pr);
        const pw = Wc * .03, iPw = 1 / (2 * pw * pw);
        for (let q = pulses.length - 1; q >= 0; q--) { pulses[q].t += dt; if (pulses[q].t > 1.3) pulses.splice(q, 1); }
        for (let k = 0; k < n; k++) {
          BV[k] = 0;
          if (!ON[k]) continue;
          let x = X[k], y = Y[k];
          // Under the pointer the mesh swells a little, like a lens.
          if (ps > .01) {
            const px = x - ptr.x, py = y - ptr.y;
            const e = Math.exp(-(px * px + py * py) * iP) * ps * .3;
            x += px * e;
            y += py * e;
          }
          const dx = x - Lx, dy = y - Ly, d2 = dx * dx + dy * dy;
          const shade = Math.max(0, (-NX[k] * dx - NY[k] * dy + NZ[k] * Hl) / Math.sqrt(d2 + Hl * Hl));
          let b = 1.45 * Math.exp(-d2 * i2s) * (.3 + .9 * shade);
          const by = y - Ly, band = Math.exp(-by * by * iBand);
          b += band * .34 * (.4 + .6 * NZ[k]);
          const rim = RIM[k] * Math.exp(-by * by * iRim);
          b += rim * 1.25;
          for (const p of pulses) {
            const ex = x - p.x, ey = y - p.y, dd = Math.sqrt(ex * ex + ey * ey) + 1e-3;
            const ring = dd - p.t * Wc * .9;
            const f = Math.exp(-ring * ring * iPw) * (1 - p.t / 1.3);
            b += f * 1.15;
            x += (ex / dd) * f * 4;
            y += (ey / dd) * f * 4;
          }
          if (PH[k] >= 0) b += Math.max(0, Math.sin(T * 1.9 + PH[k])) ** 18 * .9;
          b = (b + .045) * WT[k];
          DX[k] = x; DY[k] = y; BV[k] = b; RG[k] = rim * WT[k];
        }
        // Thin lines join neighbouring lit dots into a grid.
        for (const L of segs) L.length = 0;
        const maxL = S * 2.2;
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const k = j * cols + i, b = BV[k];
          if (b < .1) continue;
          if (i + 1 < cols && BV[k + 1] >= .1 && Math.abs(DX[k + 1] - DX[k]) + Math.abs(DY[k + 1] - DY[k]) < maxL) segs[Math.min(4, (Math.min(b, BV[k + 1]) * 5) | 0)].push(k, k + 1);
          const m = k + cols;
          if (j + 1 < rows && BV[m] >= .1 && Math.abs(DX[m] - DX[k]) + Math.abs(DY[m] - DY[k]) < maxL) segs[Math.min(4, (Math.min(b, BV[m]) * 5) | 0)].push(k, m);
        }
        // A soft bloom where the light sits, as if it were shining on her skin.
        const bl = sig * 2.4;
        g.globalAlpha = .42;
        g.drawImage(HALO, Lx - bl, Ly - bl, bl * 2, bl * 2);
        g.lineWidth = small ? .55 : .65;
        g.strokeStyle = 'rgb(255,214,228)';
        for (let s = 0; s < 5; s++) {
          const L = segs[s];
          if (!L.length) continue;
          g.globalAlpha = .07 + s * .08;
          g.beginPath();
          for (let q = 0; q < L.length; q += 2) { g.moveTo(DX[L[q]], DY[L[q]]); g.lineTo(DX[L[q + 1]], DY[L[q + 1]]); }
          g.stroke();
        }
        for (let k = 0; k < n; k++) {
          const b = BV[k];
          if (b < .05) continue;
          const r = S * (.05 + .16 * Math.min(1, b)) * (.55 + .45 * NZ[k]);
          // Along her sides the glows overlap into one line of light.
          if (RG[k] > .15) {
            const hs = S * 3.4;
            g.globalAlpha = Math.min(.75, RG[k] * .7);
            g.drawImage(HALO, DX[k] - hs / 2, DY[k] - hs / 2, hs, hs);
          }
          if (b > .25) {
            const hs = r * 9;
            g.globalAlpha = Math.min(.6, (b - .25) * .9);
            g.drawImage(HALO, DX[k] - hs / 2, DY[k] - hs / 2, hs, hs);
          }
          const cs = r * 2.8;
          g.globalAlpha = Math.min(1, b ** 1.4 * 1.5);
          g.drawImage(CORE, DX[k] - cs / 2, DY[k] - cs / 2, cs, cs);
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'destination-in';
        g.drawImage(M.skin, 0, 0, Wc, Hc);
        g.globalCompositeOperation = 'source-over';
        const yN = Ly / Hc;
        const reg = REGIONS.find(([, a, b]) => yN >= a && yN < b);
        const name = reg ? reg[0] : '';
        if (name && name !== lastRegion) spawn(name, yN);
        lastRegion = name;
      };

      const frame = (now) => {
        raf = 0;
        if (!running) return;
        const dt = Math.min(.05, (now - (last || now)) / 1000);
        last = now;
        T += dt;
        if (needBuild && build()) needBuild = false;
        if (n) draw(dt);
        raf = requestAnimationFrame(frame);
      };
      const setRun = (on) => {
        on = on && !document.hidden;
        if (on === running) return;
        running = on;
        if (on) { last = 0; raf = requestAnimationFrame(frame); }
        else {
          if (raf) cancelAnimationFrame(raf);
          raf = 0;
          shown.slice().forEach(retire);
        }
      };

      // Pointer position in mesh pixels; only counts over her (with a little margin).
      const toMesh = (e) => {
        if (!n) return null;
        const r = cut.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * Wc, y = ((e.clientY - r.top) / r.height) * Hc;
        if (x < -Wc * .08 || x > Wc * 1.08 || y < -Hc * .04 || y > Hc) return null;
        return { x, y };
      };
      pin.addEventListener('pointermove', (e) => {
        const q = toMesh(e);
        if (!q) { ptr.on = false; return; }
        ptr.x = q.x; ptr.y = q.y; ptr.on = true; ptr.seen = T;
        const reg = REGIONS.find(([, a, b]) => q.y / Hc >= a && q.y / Hc < b);
        if (reg && reg[0] !== lastRegion && T - lastSpawn > 1.4) spawn(reg[0], q.y / Hc);
      }, { passive: true });
      pin.addEventListener('pointerleave', () => { ptr.on = false; }, { passive: true });
      pin.addEventListener('pointerdown', (e) => {
        if (!running || e.target.closest('a, button')) return;
        const q = toMesh(e);
        if (!q) return;
        ptr.x = q.x; ptr.y = q.y; ptr.on = true; ptr.seen = T;
        pulses.push({ x: q.x, y: q.y, t: 0 });
        if (pulses.length > 3) pulses.shift();
        const reg = REGIONS.find(([, a, b]) => q.y / Hc >= a && q.y / Hc < b);
        if (reg) spawn(reg[0], q.y / Hc, true);
      }, { passive: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) setRun(false); });
      addEventListener('resize', () => { needBuild = true; });

      if (cut.complete && cut.naturalWidth) readMask();
      else cut.addEventListener('load', readMask, { once: true });
      // The first reading is the one people come for.
      setTimeout(() => { if (running && M) spawn('waist', .66, true); }, 900);

      return { setRun };
    };

    // After the last step the panel holds still while the metabolic test sheet rises over it.
    const holdEl = $('.wl-scene-hold', scene);
    const testSec = $('.wl-test');
    let holdPx = 0;
    const measureHold = () => { holdPx = scene.classList.contains('has-hold') ? holdEl.offsetHeight : 0; };

    let mesh = null;
    const update = () => {
      const r = track.getBoundingClientRect();
      const dist = Math.max(1, r.height - innerHeight - holdPx);
      const p = clamp(-r.top / dist, 0, 1);
      if (holdPx) {
        const cover = clamp((-r.top - dist) / holdPx, 0, 1).toFixed(4);
        scene.style.setProperty('--cover', cover);
        testSec.style.setProperty('--rise', cover);
      }
      const hp = clamp(p / HERO, 0, 1);
      const sp = clamp((p - HERO) / (1 - HERO), 0, .99999) * 4;
      const k = Math.floor(sp);
      scene.style.setProperty('--hp', hp.toFixed(4));
      if (mesh) mesh.setRun(hp < .55);
      setState(hp < .75 ? 'hero' : STEPS[k]);
      setScan(p <= HERO ? 0 : k > 0 ? 1 : clamp(sp / SCAN, 0, 1));
      paintIn();
      rail.forEach((b, i) => b.style.setProperty('--f', clamp(sp - i, 0, 1).toFixed(3)));
      want = p <= HERO ? 0 : Math.round(KEY[k] + (sp - k) * (KEY[k + 1] - KEY[k]));
      draw();
    };

    if (live) {
      scene.classList.add('is-live');
      if (holdEl && testSec) {
        scene.classList.add('has-hold');
        measureHold();
        addEventListener('resize', measureHold);
      }
      mesh = makeMesh();
      // The points strip: a second copy, hidden from screen readers, makes the sideways drift seamless.
      const tick = $('.wl-ticker-in', scene);
      const tickList = tick && $('.wl-ticker-list', tick);
      if (tickList) {
        const copy = tickList.cloneNode(true);
        copy.setAttribute('aria-hidden', 'true');
        copy.removeAttribute('aria-label');
        tick.append(copy);
        const pace = () => tick.style.setProperty('--dur', `${(tickList.offsetWidth / (innerWidth > 900 ? 58 : 40)).toFixed(1)}s`);
        pace();
        addEventListener('resize', pace);
        tick.classList.add('is-looping');
      }
      document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
      $$('[data-count]', scene).forEach((el) => { el.textContent = (0).toFixed(Number(el.dataset.dp)); });
      update();
      load(0).then(() => {
        draw();
        const go = () => (window.requestIdleCallback ? requestIdleCallback(loadAll, { timeout: 1500 }) : setTimeout(loadAll, 300));
        if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
      });
      let raf = 0;
      addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); }, { passive: true });
      addEventListener('resize', () => { drawn = -1; update(); });
    } else {
      setState('measure');
      setScan(1);
      paintIn();
      // On a phone the points strip still drifts sideways (a light, CSS-only loop), unless motion is reduced.
      const tick = $('.wl-ticker-in', scene);
      const tickList = tick && $('.wl-ticker-list', tick);
      if (phone && !reducedMotion.matches && tickList) {
        const copy = tickList.cloneNode(true);
        copy.setAttribute('aria-hidden', 'true');
        copy.removeAttribute('aria-label');
        tick.append(copy);
        tick.style.setProperty('--dur', `${(tickList.offsetWidth / 40).toFixed(1)}s`);
        tick.classList.add('is-looping');
      }
      // On a phone each step carries its own card under its words, instead of cards crowding her.
      if (phone) {
        const pick = { measure: '.wl-card-blood', review: '.wl-card-doctor', plan: '.wl-card-plan', keep: '.wl-card-chat' };
        steps.forEach((s) => {
          const src = $(pick[s.dataset.step], scene);
          if (!src) return;
          const c = src.cloneNode(true);
          c.removeAttribute('data-in');
          c.removeAttribute('data-at');
          c.classList.add('is-in', 'wl-step-card');
          c.setAttribute('aria-hidden', 'true');
          const vis = document.createElement('div');
          vis.className = 'wl-step-vis';
          vis.append(c);
          s.append(vis);
        });
      }
    }
  }

  // Your options: each card settles into place the first time it comes into view.
  const wayIn = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      wayIn.unobserve(e.target);
    });
  }, { threshold: .25 });
  $$('.wl-way-test, .wl-way-card').forEach((el) => wayIn.observe(el));

  // The test card's marker pills. On a laptop they ride the two rings around her, rising up each side and
  // fading before they reach her. On a phone the same pills slide by in a row (CSS), so they are copied once.
  const wayFig = $('.wl-way-fig');
  const wayList = wayFig && $('.wl-way-pills', wayFig);
  if (wayList) {
    const pills = $$('.wl-way-pill', wayList);
    pills.forEach((p) => { const c = p.cloneNode(true); c.classList.add('is-clone'); wayList.appendChild(c); });
    // Ring centre and radii as parts of the picture's width (measured from the picture). Angles in degrees.
    const CY = .6639;
    const lanes = [[.5006, -176, -146, 6.5], [.3644, -176, -152, 5], [.5006, -4, -34, 6.5], [.3644, -4, -28, 5]];
    const wide = matchMedia('(min-width:1000px)');
    let seen = false, raf = 0, t0 = 0;
    const frame = (now) => {
      raf = 0;
      if (!t0) t0 = now;
      const w = wayFig.clientWidth, t = (now - t0) / 1000;
      pills.forEach((p, k) => {
        const [r, a0, a1, dur] = lanes[k % 4];
        const ph = (t / dur + (k >= 4 ? .5 : 0) + (k % 4) * .13) % 1;
        const a = (a0 + (a1 - a0) * ph) * Math.PI / 180;
        p.style.transform = `translate3d(${(w * (.5 + r * Math.cos(a))).toFixed(1)}px,${(w * (CY + r * Math.sin(a))).toFixed(1)}px,0)`;
        p.style.opacity = Math.max(0, Math.min(1, ph / .18, (1 - ph) / .26)).toFixed(3);
      });
      raf = requestAnimationFrame(frame);
    };
    const sync = () => {
      const go = seen && wide.matches && !reducedMotion.matches && !document.hidden;
      wayList.classList.toggle('is-run', wide.matches && !reducedMotion.matches);
      if (!wide.matches || reducedMotion.matches) pills.forEach((p) => { p.style.transform = ''; p.style.opacity = ''; });
      if (go && !raf) raf = requestAnimationFrame(frame);
      if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }, { rootMargin: '10% 0px' }).observe(wayFig);
    wide.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
  }

  // Ask Orb: the phone plays the app on a loop while it is on screen. One clock drives everything: Orb listens
  // and the question types itself, the question goes up, Orb reads four signals, the answer streams in word by
  // word and the booking lands; then the phone moves through your day, the meal plan and a meal scan.
  const op = $('.wl-op');
  if (op) {
    const scenes = $$('.op-sc', op);
    const ask = $('.op-ask', op), day = $('.op-day', op), meal = $('.op-meal', op), scan = $('.op-scan', op);
    const tabs = $$('.wl-op-tab', op), pause = $('.wl-op-pause', op);
    const pill = $('.op-pill', op), typed = $('.op-typed', op), ph = $('.op-ph', op);
    const chips = $$('.op-chip', op), timeEl = $('[data-op-time]', op);
    const Q = 'Do I need medication to lose weight?';
    const ans = $('.op-ans', op);
    const words = ans.textContent.trim().split(/\s+/);
    ans.innerHTML = words.map((w) => `<span class="op-w">${w}</span>`).join(' ');
    const ws = $$('.op-w', ans);
    const START = [0, 12000, 15800, 20600], END = 24400;
    let t = 0, last = 0, raf = 0, visible = false, paused = false, cur = -1, prev = -1;
    const sceneAt = (x) => (x >= START[3] ? 3 : x >= START[2] ? 2 : x >= START[1] ? 1 : 0);
    const set = (el, cls, on) => { if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on); };
    const go = (i) => {
      if (i === cur) return;
      prev = cur; cur = i;
      scenes.forEach((s, k) => {
        set(s, 'is-on', k === cur);
        set(s, 'is-past', k === prev);
      });
      op.dataset.scene = cur;
      tabs.forEach((b, k) => {
        if (k === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        if (k !== cur) b.style.setProperty('--p', 0);
      });
    };
    // Everything in the Ask screen follows from the clock, so any moment can be drawn straight away.
    const drawAsk = (x) => {
      const listen = x >= 800 && x < 4000;
      set(ask, 'is-listen', listen); set(op, 'is-listen', listen);
      const n = x >= 1200 && x < 4000 ? Math.min(Q.length, Math.floor((x - 1200) / 2300 * Q.length)) : 0;
      if (typed.textContent.length !== n) typed.textContent = Q.slice(0, n);
      set(pill, 'has-typed', n > 0);
      const phText = listen ? 'Listening…' : 'Ask anything…';
      if (ph.textContent !== phText) ph.textContent = phText;
      if (timeEl) {
        const sec = listen ? Math.min(3, Math.floor((x - 800) / 1000)) : 0;
        const tx = `0:0${sec} sec`;
        if (timeEl.textContent !== tx) timeEl.textContent = tx;
      }
      set(ask, 'is-chat', x >= 4000);
      set(ask, 'is-sig', x >= 4700);
      chips.forEach((c, k) => set(c, 'is-on', x >= 5000 + k * 320));
      const w = x >= 6500 ? Math.floor((x - 6500) / 80) + 1 : 0;
      set(ask, 'is-ans', w > 0);
      ws.forEach((el, k) => set(el, 'is-on', k < w));
      set(ask, 'is-card', x >= 6500 + words.length * 80 + 600);
    };
    const draw = () => {
      const s = sceneAt(t);
      go(s);
      // The Ask screen holds its last frame while it slides away, and starts over once it is out of sight.
      drawAsk(t < START[1] ? t : t < START[2] ? START[1] - 1 : 0);
      set(day, 'is-note', t >= START[1] + 700 && t < START[2]);
      meal.style.setProperty('--s', Math.max(0, Math.min(1, (t - START[2] - 700) / 3600)).toFixed(4));
      set(scan, 'is-res', t >= START[3] + 1500);
      const end = s === 3 ? END : START[s + 1];
      tabs[s].style.setProperty('--p', ((t - START[s]) / (end - START[s])).toFixed(4));
    };
    const tick = (now) => {
      raf = 0;
      if (!visible || paused || document.hidden) { last = 0; return; }
      t += last ? Math.min(64, now - last) : 0;
      last = now;
      if (t >= END) t = 0;
      draw();
      raf = requestAnimationFrame(tick);
    };
    const run = () => { if (!raf && visible && !paused && !reducedMotion.matches) { last = 0; raf = requestAnimationFrame(tick); } };
    tabs.forEach((b, k) => b.addEventListener('click', () => {
      t = START[k] + (k === 0 ? 0 : 1);
      if (reducedMotion.matches) t = k === 0 ? START[1] - 1 : START[k] + 4000;
      draw();
      if (reducedMotion.matches) tabs.forEach((x) => x.style.setProperty('--p', 0));
    }));
    pause.addEventListener('click', () => {
      paused = !paused;
      pause.setAttribute('aria-pressed', String(paused));
      pause.textContent = paused ? 'Play' : 'Pause';
      run();
    });
    new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      run();
    }, { threshold: .3 }).observe(op);
    document.addEventListener('visibilitychange', run);
    if (reducedMotion.matches) {
      // No loop: the finished conversation stays on screen, and the tabs switch screens.
      pause.hidden = true;
      t = START[1] - 1;
      draw();
      tabs[0].style.setProperty('--p', 0);
    } else {
      op.classList.add('is-live');
      draw();
      // A little depth: the phone leans towards the pointer and drifts with the scroll.
      const phone = $('.wl-op-phone', op), stage = $('.wl-op-stage', op), floats = $$('.wl-op-float', op);
      stage.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = stage.getBoundingClientRect();
        phone.style.setProperty('--ry', `${(((e.clientX - r.left) / r.width) - .5) * 9}deg`);
        phone.style.setProperty('--rx', `${(.5 - ((e.clientY - r.top) / r.height)) * 6}deg`);
      });
      stage.addEventListener('pointerleave', () => { phone.style.setProperty('--ry', '0deg'); phone.style.setProperty('--rx', '0deg'); });
      let near = false, sraf = 0;
      const drift = () => {
        sraf = 0;
        const r = stage.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight + r.height))) - .5;
        floats[0].style.setProperty('--fy', `${(p * -60).toFixed(1)}px`);
        floats[1].style.setProperty('--fy', `${(p * 46).toFixed(1)}px`);
      };
      new IntersectionObserver((entries) => { near = entries.some((e) => e.isIntersecting); if (near) drift(); }, { rootMargin: '20% 0px' }).observe(stage);
      addEventListener('scroll', () => { if (near && !sraf) sraf = requestAnimationFrame(drift); }, { passive: true });
    }
  }

  // Change you can measure: her figure between glass panes, like a scan report. She changes from day one to
  // month six the first time she is in view (17 morph frames, a dotted line keeps her day-one outline) and
  // every pane follows: weight on the chart, waist, body fat draining from its grid, blood sugar on its gauge.
  // After that the weight chart is the control: point along it, drag it, or use the arrow keys.
  const change = $('.wl-change');
  if (change) {
    const canvas = $('.wl-change-canvas', change);
    const ctx = canvas.getContext('2d');
    const poster = $('.wl-change-poster', change);
    const fig = $('.wl-change-fig', change);
    const chart = $('.wl-chart', change);
    const plot = $('.wl-chart-plot', change);
    const tip = $('.wl-chart-tip b', change);
    const xs = $$('.wl-chart-x li', change);
    const cells = $$('.wl-fat-grid i', change);
    const sugarPane = $('.wl-pane-sugar', change);
    const ringVal = $('.wl-gauge-val', change);
    const ringDot = $('.wl-gauge-dot', change);
    // A phone loads every other frame (9, not 17); the cross-fade between them keeps the change smooth.
    const step = phone ? 2 : 1;
    const N = phone ? 9 : 17;
    const set = matchMedia('(max-width: 900px)').matches ? 'm' : 'd';
    const src = (s, i) => `/assets/wl-change/${s}/${String(i).padStart(2, '0')}.webp`;
    if (set === 'm') { canvas.width = 560; canvas.height = 708; }
    poster.srcset = `${src('m', 0)} 560w, ${src('d', 0)} 900w`;
    poster.src = src('d', 0);
    const still = () => reducedMotion.matches;

    // Rolling digits
    const digitCol = (d) => {
      const col = document.createElement('span');
      col.className = 'wl-dg';
      const strip = document.createElement('span');
      for (let n = 0; n < 10; n++) { const c = document.createElement('span'); c.textContent = n; strip.append(c); }
      strip.style.setProperty('--d', d);
      col.append(strip);
      return col;
    };
    const roll = (el, text) => {
      const shape = text.replace(/\d/g, '#');
      if (el.dataset.shape !== shape) {
        el.dataset.shape = shape;
        el.replaceChildren(...[...text].map((ch) => {
          if (/\d/.test(ch)) return digitCol(ch);
          const c = document.createElement('span'); c.textContent = ch; return c;
        }));
        return;
      }
      let k = 0;
      [...text].forEach((ch) => {
        const node = el.children[k++];
        if (/\d/.test(ch)) node.firstChild.style.setProperty('--d', ch);
      });
    };
    // Each reading reads out once for screen readers, beside its rolling digits.
    const reading = (pane, unit) => {
      const v = $('[data-v]', pane);
      const sr = document.createElement('span');
      sr.className = 'wl-sr';
      v.setAttribute('aria-hidden', 'true');
      v.after(sr);
      return (text) => { roll(v, text); const said = `${text} ${unit}`; if (sr.textContent !== said) sr.textContent = said; };
    };
    const waistPane = $('.wl-pane-waist', change);
    const fatPane = $('.wl-pane-fat', change);
    const setWaist = reading(waistPane, 'cm');
    const setFat = reading(fatPane, '%');
    const setSugar = reading(sugarPane, '% HbA1c');
    const waistD = $('[data-d]', waistPane);

    // Sample numbers, day one to month six. Weight falls faster early; body fat and blood sugar later.
    const early = (x) => 1 - Math.pow(1 - x, 1.3);
    const late = (x) => Math.pow(x, 1.7);
    const kgAt = (x) => 84 - 9 * early(x);
    const yOf = (kg) => ((86 - kg) / 13) * 100; // the chart runs from 86 kg at the top to 73 at the foot
    const G = [4.5, 7, 5.7]; // the gauge runs 4.5 to 7.0; normal is under 5.7
    const month = (x) => Math.round(x * 6);
    const monthName = (m) => (m ? `Month ${m}` : 'Day one');

    const frames = [];
    let t = 0, ready = false, drawn = -1, auto = 0, tween = 0, touched = false, seen = false;
    const draw = () => {
      if (!ready) return;
      const f = t * (N - 1), i = Math.min(N - 2, Math.floor(f)), a = f - i;
      const key = Math.round(f * 64);
      if (key === drawn) return;
      drawn = key;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
      ctx.drawImage(frames[i], 0, 0, canvas.width, canvas.height);
      if (a > .005) {
        ctx.globalAlpha = a;
        ctx.drawImage(frames[i + 1], 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
    };

    let lastOn = -1;
    const setT = (x) => {
      t = Math.min(1, Math.max(0, x));
      change.style.setProperty('--t', t.toFixed(4));
      const kg = kgAt(t);
      chart.style.setProperty('--wy', `${yOf(kg).toFixed(2)}%`);
      const kgText = kg.toFixed(1);
      if (tip.textContent !== kgText) tip.textContent = kgText;
      const m = month(t);
      xs.forEach((li, i) => li.classList.toggle('is-on', i === m));
      chart.setAttribute('aria-valuenow', String(m));
      chart.setAttribute('aria-valuetext', `${monthName(m)}, ${kgAt(m / 6).toFixed(1)} kg`);

      const waist = Math.round(102 - 11 * t);
      setWaist(String(waist));
      const wd = `${102 - waist} cm`;
      if (waistD.textContent !== wd) waistD.textContent = wd;

      const fat = 41 - 7 * late(t);
      setFat(fat.toFixed(1));
      const on = Math.round((fat / 100) * cells.length);
      if (on !== lastOn) {
        lastOn = on;
        const first = cells.length - on;
        cells.forEach((c, i) => { c.classList.toggle('is-on', i >= first); c.classList.toggle('is-now', i === first); });
      }

      const sugar = 6.2 - 0.6 * late(t);
      setSugar(sugar.toFixed(1));
      const f = (sugar - G[0]) / (G[1] - G[0]);
      ringVal.style.strokeDasharray = `${(f * 100).toFixed(2)} 100`;
      const ang = ((135 + f * 270) * Math.PI) / 180;
      ringDot.style.setProperty('--rx', `${(50 + 42 * Math.cos(ang)).toFixed(2)}%`);
      ringDot.style.setProperty('--ry', `${(50 + 42 * Math.sin(ang)).toFixed(2)}%`);
      sugarPane.classList.toggle('is-in', +sugar.toFixed(1) < G[2]);
      draw();
    };
    const cancel = () => {
      if (auto) cancelAnimationFrame(auto);
      if (tween) cancelAnimationFrame(tween);
      auto = tween = 0;
    };
    const glide = (to, dur) => {
      if (tween) cancelAnimationFrame(tween);
      if (still() || dur <= 0) { setT(to); tween = 0; return; }
      const from = t, start = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - start) / dur);
        setT(from + (to - from) * (1 - Math.pow(1 - k, 3)));
        tween = k < 1 ? requestAnimationFrame(step) : 0;
      };
      tween = requestAnimationFrame(step);
    };
    const play = () => {
      if (touched || auto || still() || t > .98) return;
      const start = performance.now() + 450, from = t, dur = 4200;
      const step = (now) => {
        const k = Math.min(1, Math.max(0, (now - start) / dur));
        const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        setT(from + (1 - from) * e);
        auto = k < 1 ? requestAnimationFrame(step) : 0;
      };
      auto = requestAnimationFrame(step);
    };

    change.classList.add('is-live');
    setT(still() ? 1 : 0);

    // Frames load once the section is near; she runs through the months on her own the first time she is in view.
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      Promise.all(Array.from({ length: N }, (_, i) => new Promise((res) => {
        const im = new Image();
        im.decoding = 'async';
        im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(im));
        im.onerror = () => res(null);
        im.src = src(set, i * step);
      }))).then((list) => {
        if (list.some((im) => !im)) return;
        frames.push(...list);
        ready = true;
        drawn = -1;
        draw();
        change.classList.add('is-drawn');
        if (seen) play();
      });
    }, { rootMargin: '120% 0px' });
    near.observe(change);
    const view = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        seen = true;
        view.disconnect();
        if (ready) play();
      });
    }, { threshold: .4 });
    view.observe(fig);

    // The chart: a mouse points along it; a finger drags along it (a tap jumps); arrow keys step a month.
    const at = (e) => { const r = plot.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
    const take = () => { touched = true; cancel(); };
    let drag = null;
    chart.addEventListener('pointermove', (e) => {
      if (drag && e.pointerId === drag.id) {
        if (!drag.on) {
          if (Math.abs(e.clientX - drag.x) < 6) return;
          drag.on = true;
          chart.setPointerCapture(e.pointerId);
        }
        setT(at(e));
        return;
      }
      if (e.pointerType === 'mouse' && !e.buttons) { take(); setT(at(e)); }
    });
    chart.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      take();
      drag = { id: e.pointerId, x: e.clientX, on: false };
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const was = drag.on;
      drag = null;
      if (!was && e.type === 'pointerup') glide(Math.min(1, Math.max(0, at(e))), 380);
    };
    chart.addEventListener('pointerup', end);
    chart.addEventListener('pointercancel', end);
    chart.addEventListener('keydown', (e) => {
      const m = month(t);
      const to = { ArrowRight: m + 1, ArrowUp: m + 1, ArrowLeft: m - 1, ArrowDown: m - 1, Home: 0, End: 6 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      take();
      glide(Math.min(6, Math.max(0, to)) / 6, 420);
    });
  }

  // Metabolic test. The button opens the booking, which grows out of the button and shrinks back into it.
  // Nothing typed here leaves the page: there is no payment provider behind it yet.
  const testSec = $('.wl-test');
  if (testSec) {
    const dlg = $('#wl-buy');
    const cta = $('.wl-test-cta', testSec);
    if (dlg && cta && typeof dlg.showModal === 'function') {
      const form = $('.wl-buy-in', dlg);
      const body = $('.wl-buy-body', dlg);
      const title = $('.wl-buy-title', dlg);
      const stepEls = $$('[data-step]', dlg);
      const prog = $$('.wl-buy-prog li', dlg);
      const back = $('[data-buy="back"]', dlg);
      const next = $('[data-buy="next"]', dlg);
      const nextTx = $('span', next);
      const ORDER = ['when', 'where', 'pay', 'done'];
      let at = 0, busy = false;

      // The next seven mornings, from tomorrow.
      const daysEl = $('[data-days]', dlg);
      const fDay = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });
      const fMon = new Intl.DateTimeFormat('en-IN', { month: 'short' });
      const fLong = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
      const buildDays = () => {
        const now = new Date();
        daysEl.textContent = '';
        for (let i = 1; i <= 7; i++) {
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
          const lab = document.createElement('label');
          lab.className = 'wl-opt wl-day';
          const inp = document.createElement('input');
          inp.type = 'radio';
          inp.name = 'day';
          inp.value = fLong.format(d);
          inp.checked = i === 1;
          inp.setAttribute('aria-label', fLong.format(d));
          const face = document.createElement('span');
          face.setAttribute('aria-hidden', 'true');
          face.innerHTML = `<small>${fDay.format(d)}</small><b>${d.getDate()}</b><small>${fMon.format(d)}</small>`;
          lab.append(inp, face);
          daysEl.append(lab);
        }
      };

      const rules = {
        name: (v) => v.trim().length >= 2,
        phone: (v) => /^[6-9]\d{9}$/.test(v),
        address: (v) => v.trim().length >= 6,
        pin: (v) => /^[1-9]\d{5}$/.test(v),
      };
      const mark = (k, force) => {
        const inp = form.elements[k];
        const ok = rules[k](inp.value);
        if (force || inp.hasAttribute('aria-invalid')) {
          inp.setAttribute('aria-invalid', String(!ok));
          $(`#${inp.getAttribute('aria-describedby')}`, dlg).hidden = ok;
        }
        return ok;
      };
      const clearMarks = () => Object.keys(rules).forEach((k) => {
        const inp = form.elements[k];
        inp.removeAttribute('aria-invalid');
        $(`#${inp.getAttribute('aria-describedby')}`, dlg).hidden = true;
      });
      Object.keys(rules).forEach((k) => {
        const inp = form.elements[k];
        inp.addEventListener('input', () => {
          if (k === 'phone' || k === 'pin') {
            let v = inp.value.replace(/\D/g, '');
            if (k === 'phone' && v.length > 10 && v.startsWith('91')) v = v.slice(2);
            v = v.slice(0, k === 'phone' ? 10 : 6);
            if (v !== inp.value) inp.value = v;
          }
          mark(k);
        });
      });

      const val = (k) => form.elements[k].value;
      const sum = (k, text) => { $(`[data-sum="${k}"]`, dlg).textContent = text; };
      const show = (k, dir = 1) => {
        at = k;
        const name = ORDER[k];
        form.classList.toggle('is-back', dir < 0);
        stepEls.forEach((el) => { el.hidden = el.dataset.step !== name; });
        prog.forEach((li, i) => {
          li.classList.toggle('is-done', i < k);
          if (i === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
        });
        back.hidden = k === 0 || name === 'done';
        nextTx.textContent = name === 'pay' ? 'Confirm and pay' : name === 'done' ? 'Done' : 'Continue';
        body.scrollTop = 0;
      };
      const focusStep = () => {
        const name = ORDER[at];
        const el = name === 'when' ? $('input[name="day"]:checked', dlg)
          : name === 'where' ? form.elements.name
          : name === 'pay' ? $('input[name="pay"]:checked', dlg)
          : next;
        if (el) el.focus({ preventScroll: true });
      };

      const radius = () => getComputedStyle(dlg).borderRadius;
      const inset = (a, b, r) => `inset(${a.top - b.top}px ${b.right - a.right}px ${b.bottom - a.bottom}px ${a.left - b.left}px round ${r})`;
      const open = () => {
        if (dlg.open || busy) return;
        if (ORDER[at] === 'done') { form.reset(); buildDays(); clearMarks(); show(0); }
        const r0 = cta.getBoundingClientRect();
        testSec.classList.add('is-buying');
        dlg.showModal();
        title.focus({ preventScroll: true });
        if (reducedMotion.matches || !dlg.animate) return;
        const r1 = dlg.getBoundingClientRect();
        busy = true;
        const grow = dlg.animate([{ clipPath: inset(r0, r1, `${r0.height / 2}px`) }, { clipPath: inset(r1, r1, radius()) }], { duration: 640, easing: 'cubic-bezier(.16,1,.3,1)' });
        form.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 170, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
        grow.finished.then(() => { busy = false; }, () => { busy = false; });
      };
      const close = () => {
        if (!dlg.open || busy) return;
        const done = () => { dlg.close(); testSec.classList.remove('is-buying'); busy = false; };
        if (reducedMotion.matches || !dlg.animate) { done(); return; }
        busy = true;
        const r0 = cta.getBoundingClientRect();
        const r1 = dlg.getBoundingClientRect();
        const fade = form.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
        const shrink = dlg.animate([{ clipPath: inset(r1, r1, radius()) }, { clipPath: inset(r0, r1, `${r0.height / 2}px`) }], { duration: 460, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
        shrink.finished.then(() => { done(); shrink.cancel(); fade.cancel(); }, done);
      };

      buildDays();
      show(0);
      cta.addEventListener('click', (e) => { e.preventDefault(); open(); });
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
      dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
      dlg.addEventListener('close', () => { testSec.classList.remove('is-buying'); });
      $('[data-buy="close"]', dlg).addEventListener('click', close);
      back.addEventListener('click', () => {
        if (busy || at === 0) return;
        show(at - 1, -1);
        focusStep();
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (busy) return;
        const name = ORDER[at];
        if (name === 'when') {
          show(1);
          focusStep();
        } else if (name === 'where') {
          const bad = Object.keys(rules).filter((k) => !mark(k, true));
          if (bad.length) { form.elements[bad[0]].focus(); return; }
          sum('when', `${val('day')}, ${val('time')}`);
          sum('where', `${val('address').trim()}, ${val('pin')}`);
          show(2);
          focusStep();
        } else if (name === 'pay') {
          busy = true;
          next.setAttribute('aria-busy', 'true');
          nextTx.textContent = 'Booking';
          setTimeout(() => {
            busy = false;
            next.removeAttribute('aria-busy');
            sum('done', `${val('day')}, ${val('time')}. A collection specialist comes to you, and we’ll message +91 ${val('phone')} the evening before with how to get ready.`);
            show(3);
            focusStep();
          }, reducedMotion.matches ? 300 : 1100);
        } else {
          close();
        }
      });
    }
  }

  // Workouts and food. Workouts scrolls in like any section; once its foot meets the screen's foot it holds,
  // dimming a little, while the food sheet slides up over it. Then the page scrolls on. Not under reduced motion.
  const pair = $('.wl-pair');
  const held = pair && $(':scope > .wl-train', pair);
  const sheet = pair && $(':scope > .wl-diet', pair);
  if (held && sheet && !calm) {
    pair.classList.add('is-stacked');
    const lim = (v) => Math.min(1, Math.max(0, v));
    // The test holds the same way while the "smaller number" sheet slides up over it. The test's own --rise
    // belongs to the hero above it, so only --under is set on it here.
    const lead = $(':scope > .wl-opener', pair);
    const leadHeld = lead && $(':scope > .wl-test', lead);
    const leadSheet = lead && $(':scope > .wl-why', lead);
    const fitLead = () => { if (leadHeld) leadHeld.style.setProperty('--stick', `${Math.min(0, innerHeight - leadHeld.offsetHeight)}px`); };
    const tickLead = () => {
      if (!leadHeld || !leadSheet) return;
      const c = lim(1 - leadSheet.getBoundingClientRect().top / innerHeight).toFixed(4);
      leadHeld.style.setProperty('--under', c);
      leadSheet.style.setProperty('--rise', c);
      // Its words and chips come in once it is most of the way up, and reset when it is scrolled back off.
      if (c > .62) leadSheet.classList.add('is-in');
      else if (c < .12) leadSheet.classList.remove('is-in');
    };
    const fit = () => { held.style.setProperty('--stick', `${Math.min(0, innerHeight - held.offsetHeight)}px`); fitLead(); };
    const tick = () => {
      tickLead();
      const c = lim(1 - sheet.getBoundingClientRect().top / innerHeight).toFixed(4);
      held.style.setProperty('--rise', lim(1 - held.getBoundingClientRect().top / innerHeight).toFixed(4));
      held.style.setProperty('--under', c);
      sheet.style.setProperty('--rise', c);
    };
    let raf = 0;
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; tick(); }); }, { passive: true });
    addEventListener('resize', () => { fit(); tick(); });
    if ('ResizeObserver' in window) new ResizeObserver(() => { fit(); tick(); }).observe(pair);
    fit();
    tick();
    // A held section is already 'in view', so in-page links into it scroll to where it sits in the flow.
    const kids = $$(':scope > section, :scope > .wl-opener > section', pair);
    const flowTop = (sec) => {
      let y = pair.getBoundingClientRect().top + scrollY;
      for (const k of kids) { if (k === sec) break; y += k.offsetHeight; }
      return y;
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      const t = a && a.hash.length > 1 ? document.getElementById(a.hash.slice(1)) : null;
      const sec = t && kids.find((k) => k.contains(t));
      if (!sec) return;
      e.preventDefault();
      scrollTo({ top: flowTop(sec) + (t.getBoundingClientRect().top - sec.getBoundingClientRect().top), behavior: 'smooth' });
      history.pushState(null, '', a.hash);
    });
  }

  // "Smaller number": its reveal is armed whenever motion is allowed. Held over the test, the sheet's rise
  // brings it in (above); on a phone, where nothing holds, it comes in once as it scrolls into view.
  const whySec = $('.wl-why');
  if (whySec && !reducedMotion.matches) {
    whySec.classList.add('is-armed');
    if (!pair || !pair.classList.contains('is-stacked')) {
      const whyIn = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        whySec.classList.add('is-in');
        whyIn.disconnect();
      }, { threshold: .4 });
      whyIn.observe(whySec);
    }
  }

  // Phones: the page answers the thumb (v24). Nothing is pinned. The steps turn as cards you swipe, each
  // section's arrival (--rise, 0 to 1) follows the scroll as it climbs the screen, the hero opens once and
  // drifts as you leave it, numbers count up as they land, and "We stay" fills its line as you read down.
  // One passive scroll listener with cached positions; only custom properties and classes change.
  if (phone && !reducedMotion.matches && 'IntersectionObserver' in window) {
    const countTo = (el, ms = 1100) => {
      if (!el.dataset.to) el.dataset.to = el.dataset.count ? Number(el.dataset.count).toFixed(Number(el.dataset.dp || 0)) : el.textContent.trim();
      const txt = el.dataset.to;
      const to = Number(txt.replace(/[^\d.]/g, ''));
      if (!Number.isFinite(to)) return;
      const dp = (txt.split('.')[1] || '').length;
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        el.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(dp);
        if (k < 1) requestAnimationFrame(step); else el.textContent = txt;
      };
      el.textContent = (0).toFixed(dp);
      requestAnimationFrame(step);
    };
    const once = (el, fn, threshold = .35) => {
      if (!el) return;
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        fn();
      }, { threshold });
      io.observe(el);
    };

    // Hero: the words rise, she settles in under a passing scan line, then her two numbers land and count up.
    const scene = $('.wl-scene');
    const media = scene && $('.wl-scene-media', scene);
    if (scene && !scene.classList.contains('is-live')) {
      const frame = $('.wl-scene-frame', scene);
      if (frame) {
        const sweep = document.createElement('i');
        sweep.className = 'wl-m-sweep';
        sweep.setAttribute('aria-hidden', 'true');
        frame.append(sweep);
      }
      scene.classList.add('is-intro');
      const bmi = $('.wl-scan .wl-card-bmi [data-count]', scene);
      const waist = $('.wl-scan .wl-card-waist [data-count]', scene);
      if (bmi) { bmi.textContent = '0.0'; setTimeout(() => countTo(bmi, 1200), 1250); }
      if (waist) { waist.textContent = '0.00'; setTimeout(() => countTo(waist, 1200), 1550); }
    }

    // Steps: four cards in a row you swipe, with dots. They turn by themselves while in view until you touch
    // them; the card in focus plays its part (markers light, the doctor's note writes in, the plan fills,
    // the messages arrive).
    const list = scene && $('.wl-steps', scene);
    const slides = list ? $$('.wl-step', list) : [];
    if (list && slides.length > 1 && $('.wl-step-card', list)) {
      list.classList.add('is-swipe');
      $$('.wl-step-card .wl-grid i', list).forEach((d, i) => d.style.setProperty('--k', i));
      const AUTO = 5200;
      const dots = document.createElement('div');
      dots.className = 'wl-steps-dots is-auto';
      dots.style.setProperty('--auto', `${AUTO / 1000}s`);
      const buttons = slides.map((s, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = '<i></i>';
        b.setAttribute('aria-label', `Step ${i + 1}: ${($('h3', s) || s).textContent.trim()}`);
        b.addEventListener('click', () => { stop(); go(i); });
        dots.append(b);
        return b;
      });
      list.after(dots);
      let cur = -1, seen = false, inView = false, auto = true, timer = 0;
      const go = (i) => {
        const pad = parseFloat(getComputedStyle(list).paddingLeft) || 0;
        const left = list.scrollLeft + slides[i].getBoundingClientRect().left - list.getBoundingClientRect().left - pad;
        list.scrollTo({ left: Math.max(0, Math.round(left)), behavior: 'smooth' });
      };
      const schedule = () => {
        clearTimeout(timer);
        if (auto && inView && !document.hidden) timer = setTimeout(() => go((cur + 1) % slides.length), AUTO);
      };
      const stop = () => {
        if (!auto) return;
        auto = false;
        clearTimeout(timer);
        dots.classList.remove('is-auto');
      };
      const setCur = (i) => {
        if (i === cur || i < 0) return;
        cur = i;
        buttons.forEach((b, k) => b.setAttribute('aria-current', k === i ? 'true' : 'false'));
        if (seen) {
          slides.forEach((s, k) => s.classList.toggle('is-live', k === i));
          const n = $('.wl-card-blood [data-count]', slides[i]);
          if (n) countTo(n, 1000);
        }
        // restart the fill on the live dot
        dots.classList.remove('is-auto');
        if (auto) { void dots.offsetWidth; dots.classList.add('is-auto'); }
        schedule();
      };
      const slideIO = new IntersectionObserver((entries) => {
        let best = null;
        entries.forEach((e) => { if (e.isIntersecting && e.intersectionRatio >= .6 && (!best || e.intersectionRatio > best.intersectionRatio)) best = e; });
        if (best) setCur(slides.indexOf(best.target));
      }, { root: list, threshold: [.6, .9] });
      slides.forEach((s) => slideIO.observe(s));
      new IntersectionObserver(([e]) => {
        inView = e.isIntersecting;
        if (inView && !seen) {
          seen = true;
          list.classList.add('is-seen');
          const c = cur < 0 ? 0 : cur;
          cur = -1;
          setCur(c);
        }
        schedule();
      }, { threshold: .45 }).observe(list);
      ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach((ev) => list.addEventListener(ev, stop, { passive: true }));
      document.addEventListener('visibilitychange', schedule);
    }

    // Numbers land with their cards: test results, the lift, the heart rate, days on plan.
    const testSec = $('.wl-test');
    once(testSec && $('.wl-labs', testSec), () => {
      testSec.classList.add('is-counted');
      $$('.wl-lab-v strong', testSec).forEach((el, i) => setTimeout(() => countTo(el, 1000), 250 + i * 150));
    }, .3);
    const train = $('.wl-train');
    once(train && $('.wl-tcs', train), () => {
      $$('.wl-tc-v strong', train).forEach((el, i) => setTimeout(() => countTo(el, 1000), 300 + i * 180));
    }, .3);
    const diet = $('.wl-diet');
    once(diet && $('.wl-dcs', diet), () => {
      $$('.wl-tc-v strong', diet).forEach((el) => countTo(el, 900));
    }, .3);

    // Sections climb in with the scroll, and the hero drifts as you leave it.
    const risers = $$('.wl-test, .wl-train, .wl-diet').map((el) => ({ el, top: 0, last: -1 }));
    const stay = $('.wl-stay:not(.is-live)');
    const stayList = stay && $('.wl-stay-steps', stay);
    const stayDays = stayList ? $$('.wl-stay-step', stayList).map((el) => ({ el, top: 0, past: false })) : [];
    let vh = innerHeight, heroH = 0, stayTop = 0, stayH = 0, lastMp = -1, lastSp = -1;
    if (stay) stay.classList.add('is-tracking');
    const measure = () => {
      vh = innerHeight;
      const y = scrollY;
      risers.forEach((r) => { r.top = r.el.getBoundingClientRect().top + y; });
      if (scene) heroH = scene.offsetHeight;
      if (stayList) {
        const b = stayList.getBoundingClientRect();
        stayTop = b.top + y;
        stayH = b.height;
        stayDays.forEach((d) => { d.top = d.el.getBoundingClientRect().top + y; });
      }
    };
    const paint = () => {
      const y = scrollY;
      risers.forEach((r) => {
        // 0 while its top is still below the screen, 1 once its top has climbed two thirds of the way up
        const v = Math.round(Math.min(1, Math.max(0, (y + vh - r.top) / (vh * .66))) * 1000) / 1000;
        if (v !== r.last) { r.last = v; r.el.style.setProperty('--rise', v); }
      });
      if (media) {
        const mp = y < heroH ? Math.round(Math.min(1, y / vh) * 1000) / 1000 : 1;
        if (mp !== lastMp) { lastMp = mp; media.style.setProperty('--mp', mp); }
      }
      if (stayList) {
        const line = y + vh * .62;
        const sp = Math.round(Math.min(1, Math.max(0, (line - stayTop) / stayH)) * 1000) / 1000;
        if (sp !== lastSp) { lastSp = sp; stayList.style.setProperty('--sp', sp); }
        stayDays.forEach((d) => {
          const past = line > d.top + 4;
          if (past !== d.past) { d.past = past; d.el.classList.toggle('is-past', past); }
        });
      }
    };
    let raf = 0;
    const frame = () => { raf = 0; paint(); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(frame); };
    measure();
    paint();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', () => { measure(); paint(); });
    addEventListener('load', () => { measure(); paint(); });
    if ('ResizeObserver' in window) {
      let rq = 0;
      new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(() => { measure(); paint(); }); }).observe(document.body);
    }

    // Headings, the test's four points and the food points rise in once as they arrive.
    const rv = $$('.wl-steps-title, .wl-feat, .wl-diet-points li, .wl-stay-head > *, .wl-train-lede');
    rv.forEach((el) => el.classList.add('wl-rv'));
    const rvIn = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        rvIn.unobserve(e.target);
      });
    }, { threshold: .18, rootMargin: '0px 0px -6% 0px' });
    rv.forEach((el) => rvIn.observe(el));
  }

  // We stay till it works. The heading sits over a ring of six stops, and the stop you are on is written
  // inside it. The section holds while you scroll past: the ring turns each stop to the top, a trail of
  // ticks fills behind it with a spray of light at its head, and the words inside roll to the next day.
  // A stop's name scrolls to it. Under reduced motion it stays a plain list.
  const stay = $('.wl-stay');
  if (stay && !calm) {
    const track = $('.wl-stay-track', stay);
    const stage = $('.wl-stay-stage', stay);
    const dial = $('.wl-stay-dial', stay);
    const ring = $('.wl-stay-ring', stay);
    const count = $('.wl-stay-count b', stay);
    const marks = $$('.wl-stay-mark', stay);
    const steps = $$('.wl-stay-step', stay);
    const N = steps.length;
    const days = steps.map((el) => +el.dataset.day);
    const STEP = 360 / N;
    const HOLD = 0.3; // part of each stretch of scroll where the stop holds still
    const SPAN = N - 1 + HOLD * 2;
    const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const fromRaw = (raw) => {
      const k = Math.floor(raw);
      return lim(k + easeIO(lim((raw - k - HOLD) / (1 - 2 * HOLD))), 0, N - 1);
    };
    stay.classList.add('is-live');

    // The trail's colour at each stop: rose, a quieter mauve for the slow weeks, then rose again.
    const PAL = [[217, 67, 95], [184, 50, 92], [232, 74, 120], [149, 84, 108], [196, 42, 98], [214, 69, 106]];
    const deep = PAL[0].slice();

    // Scroll: how far through the held stretch we are, as a stop position from 0 to N - 1.
    let stick = 0;
    let run = 0;
    const fit = () => {
      stick = Math.min(0, innerHeight - stage.offsetHeight);
      stage.style.setProperty('--stick', `${stick}px`);
      run = Math.round(innerHeight * 0.62 * SPAN);
      track.style.height = `${stage.offsetHeight + run}px`;
    };
    const target = () => {
      const p = lim((stick - track.getBoundingClientRect().top) / Math.max(1, run));
      return fromRaw(-HOLD + p * SPAN);
    };
    const go = (i) => {
      const top = track.getBoundingClientRect().top + scrollY - stick + ((i + HOLD) / SPAN) * run;
      scrollTo({ top: Math.round(top), behavior: 'smooth' });
    };
    marks.forEach((m, i) => m.addEventListener('click', () => go(i)));

    // The day in the pill rolls between days.
    let shown = 0;
    let countAnim = 0;
    const countTo = (to) => {
      cancelAnimationFrame(countAnim);
      const from = shown;
      const t0 = performance.now();
      const tick = (now) => {
        const k = lim((now - t0) / 700);
        shown = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 4)));
        count.textContent = shown;
        if (k < 1) countAnim = requestAnimationFrame(tick);
      };
      countAnim = requestAnimationFrame(tick);
    };

    let active = -1;
    const setActive = (i) => {
      if (i === active) return;
      const first = active < 0;
      active = i;
      steps.forEach((el, k) => { el.classList.toggle('is-on', k === i); el.classList.toggle('is-past', k < i); });
      marks.forEach((m, k) => { if (k === i) m.setAttribute('aria-current', 'step'); else m.removeAttribute('aria-current'); });
      stay.classList.toggle('is-end', i === N - 1);
      if (first) { shown = days[i]; count.textContent = shown; } else countTo(days[i]);
    };

    // The ring: ticks, the stops, the head of the trail and its spray, drawn each frame on a 2D canvas.
    const ctx = ring.getContext('2d');
    const NT = 168;
    const parts = [];
    let S = 0;
    let dpr = 1;
    let small = false; // tablets and phones: a slimmer ring, the day only on each stop
    const size = () => {
      S = dial.clientWidth;
      small = innerWidth < 1080;
      dpr = Math.min(devicePixelRatio || 1, 2);
      const px = Math.round(S * dpr);
      if (ring.width !== px) { ring.width = px; ring.height = px; }
    };
    const mix = (a, b, k) => a + (b - a) * k;
    const rgb = (a = 1) => `rgba(${deep.map(Math.round).join(',')},${a})`;
    const drawRing = (t, sd, vel, dt) => {
      const W = ring.width;
      const c = W / 2;
      const R0 = (small ? 0.37 : 0.36) * W;
      const L = (small ? 0.032 : 0.03) * W;
      const lit = sd * STEP;
      const rot = -lit;
      ctx.clearRect(0, 0, W, W);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.2 * dpr, W * 0.0032);
      for (let j = 0; j < NT; j++) {
        const base = (j * 360) / NT;
        const ang = ((base + rot - 90) * Math.PI) / 180;
        let len = L * 0.62;
        if (base <= lit + 0.01) {
          const near = Math.exp(-(lit - base) / 22);
          len = L * (0.82 + 0.75 * near + 0.12 * Math.sin(t * 2.4 - base * 0.09));
          const k = 0.3 + 0.7 * near;
          ctx.strokeStyle = `rgba(${Math.round(mix(240, deep[0], k))},${Math.round(mix(128, deep[1], k))},${Math.round(mix(158, deep[2], k))},${(0.78 + 0.22 * near).toFixed(3)})`;
        } else {
          ctx.strokeStyle = 'rgba(184,50,92,.11)';
        }
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        ctx.beginPath();
        ctx.moveTo(c + cs * R0, c + sn * R0);
        ctx.lineTo(c + cs * (R0 + len), c + sn * (R0 + len));
        ctx.stroke();
      }
      // The stops: small beads just inside the ticks, filled once passed.
      const rb = R0 - 0.028 * W;
      for (let i = 0; i < N; i++) {
        const ang = ((i * STEP + rot - 90) * Math.PI) / 180;
        ctx.beginPath();
        ctx.arc(c + Math.cos(ang) * rb, c + Math.sin(ang) * rb, W * 0.0062, 0, Math.PI * 2);
        if (i <= sd + 0.02) { ctx.fillStyle = rgb(); ctx.fill(); } else {
          ctx.fillStyle = '#fff';
          ctx.fill();
          ctx.lineWidth = Math.max(1, W * 0.0022);
          ctx.strokeStyle = 'rgba(184,50,92,.35)';
          ctx.stroke();
        }
      }
      // The head sits at the top, where the stop you are on arrives. Light sprays off it as the ring turns.
      const hx = c;
      const hy = c - R0 - L * 0.55;
      const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, W * 0.05);
      glow.addColorStop(0, rgb(0.34));
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(hx - W * 0.05, hy - W * 0.05, W * 0.1, W * 0.1);
      let emit = (16 + Math.min(260, Math.abs(vel) * 420)) * dt;
      while (emit > 0 && parts.length < 260) {
        if (emit < 1 && Math.random() > emit) break;
        emit -= 1;
        const a = Math.random() * Math.PI * 2;
        const sp = (0.01 + Math.random() * 0.05) * W;
        parts.push({
          x: hx + (Math.random() - 0.5) * W * 0.02,
          y: hy + (Math.random() - 0.5) * W * 0.02,
          vx: Math.cos(a) * sp * 0.6 + (vel >= 0 ? -1 : 1) * Math.min(1, Math.abs(vel) * 2) * W * 0.12,
          vy: Math.sin(a) * sp * 0.6 - W * 0.012,
          life: 0,
          max: 0.5 + Math.random() * 0.9,
          r: (0.6 + Math.random() * 1.5) * dpr,
          w: Math.random() < 0.3,
        });
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 2.2;
        p.vy *= 1 - dt * 2.2;
        const k = 1 - p.life / p.max;
        ctx.fillStyle = p.w ? `rgba(255,182,200,${(k * 0.9).toFixed(3)})` : rgb((k * 0.85).toFixed(3));
        ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
      }
      ctx.beginPath();
      ctx.arc(hx, hy, W * 0.0085, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = W * 0.004;
      ctx.strokeStyle = rgb();
      ctx.stroke();
    };

    const placeMarks = (sd) => {
      const c = S / 2;
      const rl = (small ? 0.472 : 0.44) * S;
      marks.forEach((m, i) => {
        const a = ((i - sd) * STEP * Math.PI) / 180;
        m.style.transform = `translate(${(c + Math.sin(a) * rl).toFixed(1)}px, ${(c - Math.cos(a) * rl).toFixed(1)}px) translate(-50%, -50%)`;
        m.style.setProperty('--near', lim(1 - Math.abs(i - sd)).toFixed(3));
      });
    };

    let sd = target();
    let last = 0;
    let raf = 0;
    let seen = false;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      const s = target();
      const prev = sd;
      sd += (s - sd) * (1 - Math.exp(-dt * 7));
      if (Math.abs(s - sd) < 0.0005) sd = s;
      const vel = (sd - prev) / dt;
      const i = Math.round(sd);
      setActive(i);
      const kp = 1 - Math.exp(-dt * 2.6);
      PAL[i].forEach((v, b) => { deep[b] += (v - deep[b]) * kp; });
      drawRing(now / 1000, sd, vel, dt);
      placeMarks(sd);
    };
    const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const relayout = () => { fit(); size(); };
    addEventListener('resize', relayout);
    if ('ResizeObserver' in window) new ResizeObserver(relayout).observe(stage);
    relayout();
    setActive(Math.round(sd));
    placeMarks(sd);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !document.hidden) start(); else stop(); }, { rootMargin: '120px 0px' }).observe(stay);
      document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (seen) start(); });
    } else start();
  }

  // Workouts call-back. Checks the name and number here; a coach would call back. Nothing leaves the page.
  const lead = $('#train-lead');
  if (lead) {
    const form = $('.wl-lead-form', lead);
    // On a phone the fields wait behind the button: the first tap opens them, the next one sends.
    if (phone && form) {
      form.classList.add('is-folded');
      form.addEventListener('submit', (e) => {
        if (!form.classList.contains('is-folded')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        form.classList.remove('is-folded');
        $('#lead-name')?.focus({ preventScroll: true });
      }, true);
    }
    const done = $('.wl-lead-done', lead);
    const go = $('.wl-lead-go', lead);
    const fields = { name: $('#lead-name'), phone: $('#lead-phone') };
    const ok = { name: (v) => v.trim().length >= 2, phone: (v) => /^[6-9]\d{9}$/.test(v) };
    const mark = (k) => {
      const el = fields[k];
      const good = ok[k](el.value);
      el.setAttribute('aria-invalid', String(!good));
      $(`#${el.getAttribute('aria-describedby')}`).hidden = good;
      return good;
    };
    fields.phone.addEventListener('input', () => {
      let v = fields.phone.value.replace(/\D/g, '');
      if (v.length > 10 && v.startsWith('91')) v = v.slice(2);
      fields.phone.value = v.slice(0, 10);
    });
    Object.keys(fields).forEach((k) => {
      fields[k].addEventListener('input', () => { if (fields[k].getAttribute('aria-invalid') === 'true') mark(k); });
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const bad = Object.keys(fields).filter((k) => !mark(k));
      if (bad.length) { fields[bad[0]].focus(); return; }
      go.setAttribute('aria-busy', 'true');
      setTimeout(() => {
        const where = $('input[name="where"]:checked', form).value;
        const num = fields.phone.value.replace(/(\d{5})(\d{5})/, '$1 $2');
        $('[data-lead="note"]', done).textContent = where === 'Online'
          ? `A coach will call you on +91 ${num} to plan your first online session.`
          : `A coach will call you on +91 ${num} to plan your first session at the Kochi hub.`;
        go.removeAttribute('aria-busy');
        form.hidden = true;
        done.hidden = false;
        done.focus({ preventScroll: true });
      }, reducedMotion.matches ? 0 : 900);
    });
  }

  // Weight check. Indian adult BMI bands (WHO Asia-Pacific): under 18.5, 18.5–22.9, 23–24.9, 25 and up.
  // Two rulers move like a measuring tape under a fixed needle: swipe them on a phone, drag or click them
  // with a mouse, or use the arrow keys. The weight ruler carries the healthy band for your height.
  const check = $('.wl-check');
  if (check) {
    const fmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
    const assess = withSource('https://wa.me/918921846821?text=Hi%20Cureocity%2C%20I%27d%20like%20to%20book%20a%20weight-loss%20assessment%20to%20understand%20where%20I%20stand.');
    const bloodTest = withSource('https://wa.me/918921846821?text=Hi%20Cureocity%2C%20I%27d%20like%20to%20book%20the%20weight-loss%20metabolic%20blood%20test%20with%2075%2B%20Health%20Markers.%20Please%20help%20me%20with%20the%20price%2C%20home-collection%20availability%20and%20next%20available%20appointment.');
    const bands = {
      below: {
        name: 'below', title: 'Weight loss isn’t for you.',
        text: 'You’re under the healthy range for your height. Building strength and healthy weight would help more, and we can plan that too.',
        primary: ['Book an assessment', assess], secondary: ['See your options', '#programs'],
      },
      healthy: {
        name: 'inside', title: 'You may not need weight loss.',
        text: 'You’re in the healthy range. If you still don’t feel fit, the assessment shows whether it’s fat, muscle or energy that needs work.',
        primary: ['Book an assessment', assess], secondary: ['See your options', '#programs'],
      },
      above: {
        name: 'a little above', title: 'A little above your range.',
        text: 'Food, training and better habits usually come first. Your assessment will confirm what fits you.',
        primary: ['See the program without medication', '#without-medication'], secondary: ['Book an assessment', assess],
      },
      well: {
        name: 'well above', title: 'Worth a doctor’s look.',
        text: 'Start with the assessment and blood test. Your doctor will tell you whether a program without medication is enough, or whether a GLP-1-based program is worth discussing.',
        primary: ['Find my starting point', bloodTest], secondary: ['See all programs', '#programs'],
      },
    };
    const primary = $('[data-check-primary]', check);
    const secondary = $('[data-check-secondary]', check);
    const verdict = $('.wl-verdict', check);
    const setLink = (a, [label, href]) => {
      a.textContent = label;
      a.href = href;
      if (href.startsWith('https://')) a.rel = 'noopener'; else a.removeAttribute('rel');
    };
    const still = () => reducedMotion.matches;

    // A ruler: ticks for every value, a long one every 5 and a number every 10.
    const ruler = (root, said, onMove) => {
      const sc = $('.wl-ruler-scroll', root);
      const strip = $('.wl-ruler-strip', root);
      const out = $('.wl-ruler-v b', root);
      const min = +root.dataset.min, max = +root.dataset.max;
      const ticks = [];
      for (let v = min; v <= max; v++) {
        const t = document.createElement('span');
        t.className = `wl-tick${v % 10 === 0 ? ' is-10' : v % 5 === 0 ? ' is-5' : ''}`;
        if (v % 10 === 0) { const b = document.createElement('b'); b.textContent = v; t.append(b); }
        strip.append(t);
        ticks.push(t);
      }
      let value = +root.dataset.value, step = 0, raf = 0, lit = [], settle = 0;
      const clamp = (v) => Math.min(max, Math.max(min, v));
      const measure = () => { step = ticks[1].offsetLeft - ticks[0].offsetLeft || 12; };
      const lift = (f) => {
        const next = [];
        for (let i = Math.max(0, Math.floor(f - 7)); i <= Math.min(ticks.length - 1, Math.ceil(f + 7)); i++) {
          const k = Math.max(0, 1 - Math.abs(i - f) / 7);
          ticks[i].style.setProperty('--k', (k * k).toFixed(3));
          next.push(i);
        }
        lit.forEach((i) => { if (!next.includes(i)) ticks[i].style.removeProperty('--k'); });
        lit = next;
      };
      const set = (v, final) => {
        v = clamp(v);
        const moved = v !== value;
        value = v;
        out.textContent = v;
        sc.setAttribute('aria-valuenow', v);
        sc.setAttribute('aria-valuetext', said(v));
        if (moved || final) onMove(final);
      };
      const read = () => {
        raf = 0;
        if (!step) return;
        const f = sc.scrollLeft / step;
        lift(f);
        set(Math.round(f) + min, false);
      };
      sc.addEventListener('scroll', () => {
        if (!raf) raf = requestAnimationFrame(read);
        clearTimeout(settle);
        settle = setTimeout(() => set(value, true), 160);
      }, { passive: true });
      const go = (v, smooth = true) => {
        v = clamp(v);
        sc.scrollTo({ left: (v - min) * step, behavior: smooth && !still() ? 'smooth' : 'auto' });
        if (!smooth || still()) { lift(v - min); set(v, true); }
      };

      // A mouse can't swipe, so it drags the tape; a click without a drag jumps to the tick under it.
      let drag = null;
      sc.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button) return;
        e.preventDefault();
        drag = { x: e.clientX, s: sc.scrollLeft, moved: false, id: e.pointerId };
        sc.setPointerCapture(e.pointerId);
      });
      sc.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) < 3) return;
        if (!drag.moved) { drag.moved = true; root.classList.add('is-drag'); }
        sc.scrollLeft = drag.s - dx;
      });
      const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const { moved } = drag;
        drag = null;
        root.classList.remove('is-drag');
        if (moved) { go(Math.round(sc.scrollLeft / step) + min); return; }
        const r = sc.getBoundingClientRect();
        go(value + Math.round((e.clientX - (r.left + r.width / 2)) / step));
      };
      sc.addEventListener('pointerup', end);
      sc.addEventListener('pointercancel', end);
      sc.addEventListener('keydown', (e) => {
        const to = { ArrowRight: value + 1, ArrowUp: value + 1, ArrowLeft: value - 1, ArrowDown: value - 1, PageUp: value + 10, PageDown: value - 10, Home: min, End: max }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        go(to, false);
      });
      const place = () => { measure(); sc.scrollLeft = (value - min) * step; lift(value - min); };
      new ResizeObserver(place).observe(sc);
      place();
      return { root, get value() { return value; }, go, place };
    };

    let lastBand, wasIn = true, shownOnce = false;
    let height, weight;
    const band = $('.wl-ruler-band', check);
    const update = (final) => {
      if (!height || !weight) return;
      const h = height.value, w = weight.value;
      const m2 = (h / 100) ** 2;
      const shown = Math.round((w / m2) * 10) / 10;
      const key = shown < 18.5 ? 'below' : shown < 23 ? 'healthy' : shown < 25 ? 'above' : 'well';
      const lo = Math.ceil(18.5 * m2), hi = Math.floor(22.9 * m2);
      band.style.setProperty('--lo', lo - 35);
      band.style.setProperty('--hi', hi - 35);
      $('[data-h]', check).textContent = h;
      $('[data-range]', check).textContent = `${fmt.format(lo)}–${fmt.format(hi)} kg`;
      $('[data-bmi]', check).textContent = shown.toFixed(1);
      $('[data-gap]', check).textContent = w > hi ? `${fmt.format(w - hi)} kg above your healthy range` : w < lo ? `${fmt.format(lo - w)} kg below your healthy range` : 'Inside your healthy range';
      const isIn = w >= lo && w <= hi;
      weight.root.classList.toggle('is-in', isIn);
      if (isIn && !wasIn && shownOnce && !still()) {
        weight.root.classList.remove('is-pulse'); void weight.root.offsetWidth; weight.root.classList.add('is-pulse');
      }
      wasIn = isIn;
      if (key !== lastBand) {
        const v = bands[key];
        $('[data-verdict-title]', check).textContent = v.title;
        $('[data-verdict-text]', check).textContent = v.text;
        setLink(primary, v.primary);
        setLink(secondary, v.secondary);
        if (lastBand && !still()) { verdict.classList.remove('is-swap'); void verdict.offsetWidth; verdict.classList.add('is-swap'); }
        lastBand = key;
      }
      // The same weight split two ways: about 20% fat with more muscle, about 38% fat with less.
      const put = (k, v) => { const el = $(`[data-${k}]`, check); if (el.textContent !== String(v)) el.textContent = v; };
      const fa = Math.round(w * .2), fb = Math.round(w * .38);
      put('see-h', h); put('see-w', w); put('see-bmi', shown.toFixed(1));
      put('see-a-fat', fa); put('see-a-lean', w - fa); put('see-b-fat', fb); put('see-b-lean', w - fb);
      verdict.setAttribute('aria-live', final ? 'polite' : 'off');
    };
    height = ruler($('.wl-ruler[data-key="height"]', check), (v) => `${v} centimetres`, update);
    weight = ruler($('.wl-ruler[data-key="weight"]', check), (v) => `${v} kilograms`, update);
    update(false);

    // The first time the rulers come into view the weight tape slides a little and back, so it reads as
    // something to move.
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      shownOnce = true;
      if (still()) return;
      const v = weight.value;
      setTimeout(() => {
        weight.go(v + 6);
        setTimeout(() => weight.go(v), 650);
      }, 350);
    }, { threshold: .6 });
    seen.observe($('.wl-rulers', check));
    const see = $('.wl-see', check);
    const grow = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      grow.disconnect();
      see.classList.add('is-in');
    }, { threshold: .5 });
    grow.observe(see);
  }

  // Complete support: the tiles and rows come in once the section is in view. Pointing at a row, focusing it
  // or tapping it lifts that person's tile; the last row (follow-ups) lifts the whole team.
  const team = $('.wl-team');
  if (team) {
    const tiles = $$('.wl-team-tile', team);
    const rows = $$('.wl-team-row', team);
    tiles.forEach((t, i) => t.style.setProperty('--i', i));
    const pick = (row) => {
      const k = row ? row.dataset.k : null;
      team.classList.toggle('has-pick', !!row && k !== 'all');
      rows.forEach((r) => r.classList.toggle('is-pick', r === row));
      tiles.forEach((t) => t.classList.toggle('is-pick', !!row && (k === 'all' || t.dataset.k === k)));
    };
    rows.forEach((r) => {
      r.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') pick(r); });
      r.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') pick(null); });
      r.addEventListener('focus', () => pick(r));
      r.addEventListener('blur', () => pick(null));
      r.addEventListener('click', (e) => { if (e.pointerType !== 'mouse') pick(r.classList.contains('is-pick') ? null : r); });
    });
    new IntersectionObserver((entries, io) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      team.classList.add('is-in');
      setTimeout(() => team.classList.add('is-done'), 1200);
    }, { threshold: .2 }).observe(team);
    const rowIn = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const i = rows.indexOf(e.target);
        setTimeout(() => e.target.classList.add('is-in'), reducedMotion.matches ? 0 : (i % 5) * 70);
        rowIn.unobserve(e.target);
      });
    }, { threshold: .4 });
    rows.forEach((r) => rowIn.observe(r));
  }

  // Built by doctors: the portraits open upwards once in view, then drift apart a little with the scroll.
  const docsTeam = $('.wl-docs-team');
  if (docsTeam) {
    const docs = $$('.wl-doc', docsTeam);
    new IntersectionObserver((entries, io) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      docsTeam.classList.add('is-in');
      io.disconnect();
    }, { threshold: .25 }).observe(docsTeam);
    let near = false, raf = 0;
    const drift = () => {
      raf = 0;
      if (reducedMotion.matches) return;
      const r = docsTeam.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight + r.height))) - .5;
      const k = innerWidth < 560 ? .6 : 1;
      docs[0].style.setProperty('--py', `${(p * 28 * k).toFixed(1)}px`);
      docs[1].style.setProperty('--py', `${(p * -64 * k).toFixed(1)}px`);
    };
    new IntersectionObserver((entries) => { near = entries.some((e) => e.isIntersecting); if (near) drift(); }, { rootMargin: '20% 0px' }).observe(docsTeam);
    addEventListener('scroll', () => { if (near && !raf) raf = requestAnimationFrame(drift); }, { passive: true });
  }

  // Member stories carousel and video dialog (unchanged behaviour).
  const testimonialTrack = $('#testimonial-track');
  if (testimonialTrack) {
    const testimonialCards = [...testimonialTrack.children];
    const testimonialPrevious = $('[data-testimonial-prev]');
    const testimonialNext = $('[data-testimonial-next]');
    const testimonialNavigation = $('.testimonial-navigation');
    const testimonialStatus = $('.testimonial-status');
    let testimonialIndex = 0;
    let testimonialFrame;
    const testimonialPositions = () => {
      const maximum = testimonialTrack.scrollWidth - testimonialTrack.clientWidth;
      const start = testimonialCards[0].offsetLeft;
      return testimonialCards.map((card) => Math.min(maximum, card.offsetLeft - start));
    };
    const syncTestimonials = () => {
      const points = testimonialPositions();
      testimonialNavigation.hidden = testimonialTrack.scrollWidth <= testimonialTrack.clientWidth + 1;
      testimonialIndex = points.reduce((best, point, i) => Math.abs(point - testimonialTrack.scrollLeft) < Math.abs(points[best] - testimonialTrack.scrollLeft) ? i : best, 0);
      testimonialPrevious.disabled = testimonialTrack.scrollLeft <= 1;
      testimonialNext.disabled = testimonialTrack.scrollLeft >= testimonialTrack.scrollWidth - testimonialTrack.clientWidth - 1;
      testimonialStatus.textContent = `${testimonialIndex + 1} / ${testimonialCards.length}`;
    };
    const goToTestimonial = (index) => {
      const target = Math.max(0, Math.min(testimonialCards.length - 1, index));
      testimonialTrack.scrollTo({ left: testimonialPositions()[target], behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    };
    testimonialPrevious.addEventListener('click', () => goToTestimonial(testimonialIndex - 1));
    testimonialNext.addEventListener('click', () => goToTestimonial(testimonialIndex + 1));
    testimonialTrack.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      goToTestimonial(event.key === 'Home' ? 0 : event.key === 'End' ? testimonialCards.length - 1 : testimonialIndex + (event.key === 'ArrowRight' ? 1 : -1));
    });
    testimonialTrack.addEventListener('scroll', () => { cancelAnimationFrame(testimonialFrame); testimonialFrame = requestAnimationFrame(syncTestimonials); }, { passive: true });
    new ResizeObserver(syncTestimonials).observe(testimonialTrack);
    syncTestimonials();
  }

  // Members' stories: arrows step a page of cards, and a mouse can drag the rail.
  const stRail = $('[data-st-rail]');
  if (stRail) {
    const sec = stRail.closest('section');
    const prev = $('[data-st-prev]', sec), next = $('[data-st-next]', sec);
    const upd = () => {
      const max = stRail.scrollWidth - stRail.clientWidth - 2;
      prev.disabled = stRail.scrollLeft <= 2;
      next.disabled = stRail.scrollLeft >= max;
    };
    const step = () => {
      const c = $('.wl-st-c', stRail);
      const w = c.getBoundingClientRect().width + 16;
      return w * Math.max(1, Math.floor(stRail.clientWidth / w) - 1);
    };
    const behavior = () => (reducedMotion.matches ? 'auto' : 'smooth');
    prev.addEventListener('click', () => stRail.scrollBy({ left: -step(), behavior: behavior() }));
    next.addEventListener('click', () => stRail.scrollBy({ left: step(), behavior: behavior() }));
    stRail.addEventListener('scroll', upd, { passive: true });
    addEventListener('resize', upd);
    let drag = null;
    stRail.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX, l: stRail.scrollLeft, on: false }; });
    addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.on && Math.abs(dx) > 6) { drag.on = true; stRail.classList.add('is-drag'); }
      if (drag.on) { e.preventDefault(); stRail.scrollLeft = drag.l - dx; }
    });
    addEventListener('pointerup', () => { if (drag && drag.on) setTimeout(() => stRail.classList.remove('is-drag'), 0); drag = null; });
    stRail.addEventListener('click', (e) => { if (stRail.classList.contains('is-drag')) { e.preventDefault(); e.stopPropagation(); } }, true);
    stRail.addEventListener('dragstart', (e) => e.preventDefault());
    upd();
  }

  // The hub in numbers: the row drifts left on its own while on screen and holds under a mouse. The figure
  // nearest the middle turns ink. Three copies so it loops without a seam; under reduced motion it stands still.
  const nms = $('.wl-nms');
  if (nms) {
    const vp = $('.wl-nms-vp', nms), tr = $('.wl-nms-tr', nms), cp = $('.wl-nm-cp', nms);
    for (let i = 0; i < 2; i++) { const c = cp.cloneNode(true); c.setAttribute('aria-hidden', 'true'); tr.appendChild(c); }
    const its = $$('.wl-nm', nms);
    const mark = () => {
      const r = vp.getBoundingClientRect(), mid = r.left + r.width / 2;
      let best = null, bd = Infinity;
      its.forEach((it) => {
        const b = it.getBoundingClientRect();
        if (!b.width) return;
        const d = Math.abs(b.left + b.width / 2 - mid);
        if (d < bd) { bd = d; best = it; }
      });
      its.forEach((it) => it.classList.toggle('is-on', it === best));
    };
    if (reducedMotion.matches) {
      nms.classList.add('is-still');
      mark();
      addEventListener('resize', mark, { passive: true });
    } else {
      let x = 0, last = 0, run = false, hold = false, raf = 0, w = cp.offsetWidth;
      const tick = (now) => {
        raf = 0;
        if (!run) return;
        const dt = Math.min(50, now - (last || now));
        last = now;
        if (!hold) {
          x -= dt * .032;
          if (w && x <= -w) x += w;
          tr.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
          mark();
        }
        raf = requestAnimationFrame(tick);
      };
      const go = (on) => { run = on; last = 0; if (on && !raf) raf = requestAnimationFrame(tick); };
      new IntersectionObserver(([e]) => go(e.isIntersecting)).observe(vp);
      vp.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hold = true; });
      vp.addEventListener('pointerleave', () => { hold = false; });
      new ResizeObserver(() => { w = cp.offsetWidth; }).observe(cp);
      mark();
    }
  }

  // The bottom button: once you have scrolled a little it opens out at the foot of the screen, and it steps
  // away over the closing section and the footer, which carry their own buttons.
  const dock = $('[data-dock]');
  if (dock) {
    const ends = $$(phone
      ? '.wl-final, .wl-footer, .wl-test-cta, .wl-diet-cta, .wl-stay-cta, [data-check-primary], .wl-way-btn, .wl-team-cta, .wl-orb-btn, .wl-fq-btn, .wl-lead-go'
      : '.wl-final, .wl-footer');
    const showing = new Map();
    let raf = 0;
    const upd = () => {
      raf = 0;
      const covered = [...showing.values()].some(Boolean);
      dock.classList.toggle('is-on', scrollY > innerHeight * .6 && !covered);
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => showing.set(e.target, e.isIntersecting));
      upd();
    }, { threshold: phone ? 0 : .2 });
    ends.forEach((el) => io.observe(el));
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(upd); }, { passive: true });
    upd();
  }

  // Closing section: as it arrives she rises into the frame and the pink glow fills in; once it has
  // landed the white line settles word by word and the button opens out.
  const tt = $('[data-tt]');
  if (tt) {
    if (reducedMotion.matches) {
      tt.classList.add('is-in');
    } else {
      let raf = 0;
      let live = false;
      const upd = () => {
        raf = 0;
        const r = tt.getBoundingClientRect();
        const vh = innerHeight;
        const t = Math.min(1, Math.max(0, (vh - r.top) / Math.min(vh, r.height)));
        const e = 1 - Math.pow(1 - t, 3);
        tt.style.setProperty('--p', e.toFixed(4));
        if (t > .8) tt.classList.add('is-in');
        else if (t < .25) tt.classList.remove('is-in');
      };
      new IntersectionObserver(([en]) => { live = en.isIntersecting; if (live) upd(); }).observe(tt);
      addEventListener('scroll', () => { if (live && !raf) raf = requestAnimationFrame(upd); }, { passive: true });
      addEventListener('resize', upd);
      upd();
    }
  }

  const testimonialDialog = $('#testimonial-dialog');
  const testimonialPlayer = $('#testimonial-player');
  if (testimonialDialog && testimonialPlayer) {
    let testimonialTrigger;
    $$('[data-testimonial-video]').forEach((link) => {
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        testimonialTrigger = link;
        const story = link.dataset.testimonialTitle || 'Member story';
        testimonialPlayer.title = story;
        $('#testimonial-dialog-title').textContent = story;
        testimonialPlayer.src = `https://player.vimeo.com/video/${link.dataset.testimonialVideo}?autoplay=1&dnt=1&title=0&byline=0&portrait=0`;
        $('#testimonial-external').href = link.href;
        testimonialDialog.showModal();
      });
    });
    testimonialDialog.querySelector('[data-close-testimonial]').addEventListener('click', () => testimonialDialog.close());
    testimonialDialog.addEventListener('click', (event) => {
      const bounds = testimonialDialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) testimonialDialog.close();
    });
    testimonialDialog.addEventListener('close', () => {
      testimonialPlayer.src = 'about:blank';
      testimonialTrigger?.focus({ preventScroll: true });
    });
  }
})();
