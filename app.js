/* Salt Loom — a deterministic weave.
 * Same seed -> same cloth, on any machine. No libraries, no network.
 *
 * The cloth is drawn as two thread families: weft rows first, warp columns on
 * top, each a gently wandering path with its own hue drift. The geometry and
 * colours come only from the seed string, never from the canvas size, so a
 * phone and a projector show the same weave at different scales.
 */
(() => {
  'use strict';

  const WARP = 44;   // vertical threads
  const WEFT = 26;   // horizontal threads
  const canvas = document.getElementById('loom');
  const ctx = canvas.getContext('2d');
  const seedInput = document.getElementById('seed');
  const outSeed = document.getElementById('out-seed');
  const outHash = document.getElementById('out-hash');
  const outCounts = document.getElementById('out-counts');
  const hint = document.getElementById('hint');

  // --- deterministic PRNG ---------------------------------------------------
  function hashSeed(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < str.length; i++) {
      const k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    h1 ^= h2 ^ h3 ^ h4;
    h2 ^= h1;
    h3 ^= h1;
    h4 ^= h1;
    return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const hex = (n) => n.toString(16).padStart(8, '0');
  const hsl = (h, s, l) => `hsl(${((h % 360) + 360) % 360} ${Math.max(0, Math.min(100, s))}% ${Math.max(0, Math.min(100, l))}%)`;

  function buildCloth(seed) {
    const [a, b, c, d] = hashSeed(seed);
    const rand = mulberry32((a ^ (b >>> 3) ^ (c << 5) ^ d) >>> 0);

    const baseHue = a % 360;
    const spread = 34 + (b % 54);       // how far the dye wanders around the wheel
    const phase = ((b % 100) / 100) * Math.PI * 2;
    const spin = ((c % 40) - 20) / 20;

    // A slow dye field across the cloth; hue, not just brightness, moves with it.
    const dye = (u, v) =>
      baseHue
      + spread * Math.sin(u * 3.6 + v * 2.1 + phase)
      + spread * 0.45 * Math.cos(u * -2.4 + v * 5.2 + spin)
      + 16 * Math.sin((u + v) * Math.PI);

    const weft = [];
    for (let j = 0; j < WEFT; j++) {
      const v = j / (WEFT - 1);
      weft.push({
        j,
        v,
        amp: 0.10 + rand() * 0.30,          // wander, in cells
        freq: 0.8 + rand() * 2.2,
        ph: rand() * Math.PI * 2,
        thick: 0.66 + rand() * 0.28,
        salt: rand() < 0.12,                // a thread that catches the light
      });
    }

    const warp = [];
    for (let i = 0; i < WARP; i++) {
      const u = i / (WARP - 1);
      warp.push({
        i,
        u,
        amp: 0.10 + rand() * 0.30,
        freq: 0.8 + rand() * 2.2,
        ph: rand() * Math.PI * 2,
        thick: 0.60 + rand() * 0.30,
        salt: rand() < 0.10,
      });
    }

    // Salt: sparse bright specks that catch the light, like dried salt on cloth.
    const specks = [];
    for (let k = 0; k < 30; k++) {
      specks.push({ x: rand(), y: rand(), r: 0.2 + rand() * 0.8, a: 0.10 + rand() * 0.4 });
    }

    // Worn patches where the weave thins and the ground shows through.
    const worn = [];
    for (let k = 0; k < 3; k++) {
      worn.push({ x: rand(), y: rand(), r: 0.08 + rand() * 0.12, a: 0.25 + rand() * 0.3 });
    }

    return {
      weft, warp, specks, worn, dye,
      weaveHash: [a, b, c, d].map(hex).join(''),
      tone: (b % 9) / 100,
    };
  }

  // --- drawing --------------------------------------------------------------
  let cloth = null;
  const pointer = { x: 0.5, y: 0.5, active: 0 };
  let weaveProgress = 1;
  let pointerDecay = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    draw();
  }

  function rippleAt(x, y, w, h) {
    if (pointer.active <= 0) return [0, 0, 0];
    const dx = x - pointer.x * w;
    const dy = y - pointer.y * h;
    const dist = Math.hypot(dx, dy) || 1;
    const reach = Math.min(w, h) * 0.55;
    const f = Math.max(0, 1 - dist / reach) * pointer.active;
    return [(dx / dist) * f * w * 0.05, (dy / dist) * f * h * 0.05, f];
  }

  function threadPath(fixed, varying, cells, amp, freq, ph, w, h, horizontal) {
    const step = Math.max(6, Math.round((horizontal ? w : h) / 40));
    const limit = horizontal ? w : h;
    ctx.beginPath();
    for (let k = 0; k <= limit; k += step) {
      const t = k / limit;
      const wiggle = Math.sin(t * Math.PI * 2 * freq + ph) * amp;
      let x = horizontal ? k : (fixed + wiggle) * cells;
      let y = horizontal ? (fixed + wiggle) * cells : k;
      const [rx, ry] = rippleAt(x, y, w, h);
      x += rx;
      y += ry;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }

  function draw() {
    if (!cloth) return;
    const w = canvas.width;
    const h = canvas.height;
    const cw = w / WARP;
    const ch = h / WEFT;

    ctx.clearRect(0, 0, w, h);

    // Ground: unbleached cloth shade, very slightly warmer at one corner.
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0e1319');
    g.addColorStop(1, '#06080b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const weftLimit = Math.floor(WEFT * weaveProgress);
    const warpLimit = Math.floor(WARP * Math.max(0, weaveProgress * 1.35 - 0.35));

    // Weft first: the thread that passes underneath.

    for (let j = 0; j < weftLimit; j++) {
      const t = cloth.weft[j];
      const hue = cloth.dye(0.5, t.v);
      ctx.strokeStyle = hsl(hue + 14, 30 + (t.j % 5) * 2, 38 + 10 * Math.cos(t.j * 0.6));
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = ch * t.thick;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = ch * 0.35;
      ctx.shadowOffsetY = ch * 0.12;
      threadPath((t.j + 0.5), null, ch, t.amp, t.freq, t.ph, w, h, true);
      ctx.stroke();
      if (t.salt) {
        ctx.globalAlpha = 0.10;
        ctx.strokeStyle = '#f6f1e4';
        ctx.lineWidth = ch * t.thick * 0.3;
        threadPath((t.j + 0.5 - 0.12), null, ch, t.amp, t.freq, t.ph, w, h, true);
        ctx.stroke();
      }
    }

    // Warp on top: the thread that passes over, coloured by the dye field.

    for (let i = 0; i < warpLimit; i++) {
      const t = cloth.warp[i];
      const hue = cloth.dye(t.u, 0.45);
      ctx.globalAlpha = 0.94;
      ctx.strokeStyle = hsl(hue - 10, 32 + (t.i % 6) * 2, 54 + 12 * Math.sin(t.i * 0.35));
      ctx.lineWidth = cw * t.thick;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
      ctx.shadowBlur = cw * 0.35;
      ctx.shadowOffsetY = ch * 0.08;
      threadPath((t.i + 0.5), null, cw, t.amp, t.freq, t.ph, w, h, false);
      ctx.stroke();
      if (t.salt) {
        ctx.globalAlpha = 0.12;
        ctx.strokeStyle = '#f6f1e4';
        ctx.lineWidth = cw * t.thick * 0.28;
        threadPath((t.i + 0.5 - 0.12), null, cw, t.amp, t.freq, t.ph, w, h, false);
        ctx.stroke();
      }
    }

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Worn patches: the weave thins and the ground comes through.
    if (weaveProgress > 0.9) {
      for (const p of cloth.worn) {
        const rg = ctx.createRadialGradient(p.x * w, p.y * h, 0, p.x * w, p.y * h, p.r * Math.min(w, h));
        rg.addColorStop(0, `rgba(5, 7, 10, ${p.a})`);
        rg.addColorStop(1, 'rgba(5, 7, 10, 0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }
    }

    // Salt specks.
    for (const s of cloth.specks) {
      ctx.globalAlpha = s.a * weaveProgress;
      ctx.fillStyle = '#f4efe2';
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, Math.max(0.6, s.r * (cw * 0.07)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Selvedge: a thin stitched border, so the cloth reads as a made object.
    ctx.strokeStyle = 'rgba(236, 230, 214, 0.10)';
    ctx.lineWidth = Math.max(1, cw * 0.05);
    ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
  }

  // --- animation ------------------------------------------------------------
  let raf = 0;

  function animateWeave() {
    weaveProgress = 0;
    cancelAnimationFrame(raf);
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 1100);
      weaveProgress = 1 - Math.pow(1 - t, 3);
      draw();
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  function animatePointer() {
    if (pointerDecay) return;
    pointerDecay = 1;
    const step = () => {
      pointer.active *= 0.90;
      if (pointer.active < 0.01) {
        pointer.active = 0;
        pointerDecay = 0;
        draw();
        return;
      }
      draw();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // --- wiring ---------------------------------------------------------------
  function weave(seed) {
    const clean = (seed || 'salt-loom').trim().slice(0, 48) || 'salt-loom';
    cloth = buildCloth(clean);
    seedInput.value = clean;
    outSeed.textContent = clean;
    outHash.textContent = cloth.weaveHash.slice(0, 24) + '…';
    outCounts.textContent = `${WARP} × ${WEFT}`;
    animateWeave();
  }

  function setPointer(ev) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (ev.clientX - rect.left) / rect.width;
    pointer.y = (ev.clientY - rect.top) / rect.height;
    pointer.active = 1;
    hint.classList.add('gone');
    animatePointer();
  }

  canvas.addEventListener('pointermove', setPointer);
  canvas.addEventListener('pointerdown', (ev) => {
    setPointer(ev);
    animateWeave();
  });

  document.getElementById('controls').addEventListener('submit', (ev) => {
    ev.preventDefault();
    weave(seedInput.value);
  });

  document.getElementById('randomize').addEventListener('click', () => {
    const words = ['salt', 'loom', 'warp', 'weft', 'brine', 'heddle', 'shuttle', 'selvedge', 'tide', 'flax'];
    const pick = () => words[Math.floor(Math.random() * words.length)];
    let next = `${pick()}-${pick()}`;
    if (next === seedInput.value) next += '-2';
    weave(next);
  });

  document.getElementById('save').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = `salt-loom_${seedInput.value.replace(/[^a-z0-9_-]+/gi, '_')}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  });

  window.addEventListener('resize', resize);
  weave(new URLSearchParams(location.search).get('seed') || seedInput.value);
  resize();
})();
