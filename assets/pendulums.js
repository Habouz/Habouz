/* Single, elastic and double pendulums that can be grabbed.
   The equations of motion and constants are those of Pendulums.py (Hassan Bouz, June 2020).
   Only the stepping is new: fourth-order Runge-Kutta, so the energy stays constant. */
(() => {
  const canvas = document.getElementById('pendulums'), ctx = canvas.getContext('2d');
  const buttons = [...document.querySelectorAll('[data-pendulum]')], count = document.getElementById('how-many');
  const { sin, cos, atan2, acos, hypot, PI, min, max } = Math;
  const G = .002, K = .001, M = 10, L = 100, TIME = 12, DT = 2, TRAIL = 110, SPREAD = .012;

  const kinds = {
    single: {
      start: d => ({ a: PI / 1.5 - d, v: 0 }),
      keys: ['a', 'v'],
      rate: ([a, v]) => [v, -(G / L) * sin(a)],
      points: p => [[L * sin(p.a), L * cos(p.a)]],
      hold(p, x, y, d) { p.a = atan2(x, y) - d; p.v = 0; },
      release(p, vx, vy) { p.v = (vx * cos(p.a) - vy * sin(p.a)) / L; }
    },
    elastic: {
      start: d => ({ a: PI / 1.5 - d, x: 0, v: 0, u: 0 }),
      keys: ['a', 'x', 'v', 'u'],
      rate: ([a, x, v, u]) => { const r = L + x; return [v, u, -G * sin(a) / r - 2 * u * v / r, r * v * v - K * x / M + G * cos(a)]; },
      points: p => [[(L + p.x) * sin(p.a), (L + p.x) * cos(p.a)]],
      hold(p, x, y, d) { p.a = atan2(x, y) - d; p.x = max(30, min(200, hypot(x, y))) - L; p.v = p.u = 0; },
      release(p, vx, vy) { p.v = (vx * cos(p.a) - vy * sin(p.a)) / (L + p.x); p.u = vx * sin(p.a) + vy * cos(p.a); }
    },
    double: {
      start: d => ({ a: PI / 1.5 - d, b: PI / 1.5, v: 0, w: 0 }),
      keys: ['a', 'b', 'v', 'w'],
      rate: ([a, b, v, w]) => {
        const s = sin(a - b), c = cos(a - b), D = L * (3 * M - M * cos(2 * a - 2 * b));
        return [v, w,
          (-G * 3 * M * sin(a) - M * G * sin(a - 2 * b) - 2 * s * M * (w * w * L + v * v * L * c)) / D,
          2 * s * (v * v * L * 2 * M + G * 2 * M * cos(a) + w * w * L * M * c) / D];
      },
      points: p => { const x = L * sin(p.a), y = L * cos(p.a); return [[x, y], [x + L * sin(p.b), y + L * cos(p.b)]]; },
      hold(p, x, y, d) {
        const r = min(hypot(x, y), 2 * L - .01), m = atan2(x, y), e = acos(r / (2 * L));
        p.a = m + e - d; p.b = m - e; p.v = p.w = 0;
      },
      release(p, vx, vy) { p.v = p.w = (vx * cos(p.a) - vy * sin(p.a)) / (2 * L); }
    }
  };

  function step(p, { keys, rate }) {
    const y = keys.map(k => p[k]), at = (d, h) => y.map((v, i) => v + h * d[i]);
    const a = rate(y), b = rate(at(a, DT / 2)), c = rate(at(b, DT / 2)), d = rate(at(c, DT));
    keys.forEach((k, i) => { p[k] += DT / 6 * (a[i] + 2 * b[i] + 2 * c[i] + d[i]); });
  }

  let kind = 'double', all = [], ticks = 0, W = 0, H = 0, scale = 1, held = null, running = false, visible = false, last = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The site's colors drift slowly, so the drawing asks for them again every second.
  const tone = name => { ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name); return [1, 3, 5].map(i => parseInt(ctx.fillStyle.slice(i, i + 2), 16)); };
  let cool, warm; const colors = () => { cool = tone('--sky'); warm = tone('--secondary'); };
  const mix = t => cool.map((v, i) => Math.round(v + (warm[i] - v) * t)).join();
  colors(); setInterval(() => { colors(); all.forEach(p => { p.color = mix(p.shade); }); if (!running && W) draw(); }, 1000);

  function reset() {
    const n = +count.value;
    all = Array.from({ length: n }, (_, i) => { const d = i * SPREAD, p = kinds[kind].start(d); p.d = d; p.trail = []; p.shade = n > 1 ? i / (n - 1) : 1; p.color = mix(p.shade); return p; });
    draw();
  }
  function size() {
    const r = canvas.getBoundingClientRect(), k = min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height; canvas.width = W * k; canvas.height = H * k; ctx.setTransform(k, 0, 0, k, 0, 0);
    scale = min(W, H) / (4.5 * L); draw();
  }
  const put = ([x, y]) => [W / 2 + x * scale, H / 2 + y * scale];

  function spring(x, y, color) {
    const r = hypot(x, y), ux = x / r, uy = y / r, n = 14; ctx.beginPath(); ctx.moveTo(0, 0);
    for (let i = 0; i < n; i++) { const t = r * (.08 + .84 * (i + .5) / n), s = (i % 2 ? 1 : -1) * 5; ctx.lineTo(ux * t - uy * s, uy * t + ux * s); }
    ctx.lineTo(x, y); ctx.strokeStyle = color; ctx.stroke();
  }
  function draw() {
    ctx.clearRect(0, 0, W, H); ctx.lineJoin = ctx.lineCap = 'round';
    for (const p of all) {
      ctx.lineWidth = 1.5;
      for (let i = 1; i < p.trail.length; i++) {
        ctx.strokeStyle = `rgba(${p.color},${(.65 * (i / p.trail.length) ** 2).toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(...put(p.trail[i - 1])); ctx.lineTo(...put(p.trail[i])); ctx.stroke();
      }
    }
    for (const p of all) {
      const pts = kinds[kind].points(p), soft = `rgba(223,218,202,${all.length > 1 ? .45 : .9})`; ctx.lineWidth = 1.4;
      if (kind === 'elastic') { ctx.save(); ctx.translate(W / 2, H / 2); const [x, y] = pts[0]; spring(x * scale, y * scale, soft); ctx.restore(); }
      else { ctx.strokeStyle = soft; ctx.beginPath(); ctx.moveTo(W / 2, H / 2); pts.forEach(q => ctx.lineTo(...put(q))); ctx.stroke(); }
      ctx.fillStyle = `rgb(${p.color})`;
      pts.forEach((q, i) => { const [x, y] = put(q); ctx.beginPath(); ctx.arc(x, y, i === pts.length - 1 ? 7 : 4, 0, 2 * PI); ctx.fill(); });
    }
    ctx.fillStyle = '#dfdaca'; ctx.beginPath(); ctx.arc(W / 2, H / 2, 3, 0, 2 * PI); ctx.fill();
  }
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (now - last < 15) return;            // the same speed on fast screens
    const n = TIME / DT * min(3, last ? Math.round((now - last) / 16.7) || 1 : 1); last = now; ticks += n * DT;
    for (const p of all) {
      if (held) kinds[kind].hold(p, held.x, held.y, p.d); else for (let i = 0; i < n; i++) step(p, kinds[kind]);
      p.trail.push(kinds[kind].points(p).at(-1)); if (p.trail.length > TRAIL) p.trail.shift();
    }
    draw();
  }
  function run(on) { if (on && !running) { running = true; last = 0; requestAnimationFrame(frame); } else if (!on) running = false; }

  const where = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left - W / 2) / scale, y: (e.clientY - r.top - H / 2) / scale, t: e.timeStamp }; };
  const near = (q, reach) => all.some(p => kinds[kind].points(p).some(([x, y]) => hypot(x - q.x, y - q.y) * scale < reach));
  canvas.addEventListener('pointerdown', e => {
    const q = where(e); if (e.pointerType !== 'mouse' && !near(q, 44)) return;
    held = { ...q, vx: 0, vy: 0 }; all.forEach(p => { p.trail = []; }); canvas.setPointerCapture(e.pointerId); run(true);
  });
  canvas.addEventListener('pointermove', e => {
    if (!held) return;
    const q = where(e), dt = max(1, q.t - held.t) * TIME / 16.7;
    held = { ...q, vx: .6 * held.vx + .4 * (q.x - held.x) / dt, vy: .6 * held.vy + .4 * (q.y - held.y) / dt };
  });
  const drop = e => {
    if (!held) return;
    const fresh = e.timeStamp - held.t < 60, cap = v => fresh ? max(-1.2, min(1.2, v)) : 0;
    for (const p of all) { kinds[kind].hold(p, held.x, held.y, p.d); kinds[kind].release(p, cap(held.vx), cap(held.vy)); }
    held = null;
  };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  // A finger on a pendulum moves it; anywhere else it scrolls the page.
  canvas.addEventListener('touchstart', e => { const t = e.touches[0]; if (near(where({ clientX: t.clientX, clientY: t.clientY, timeStamp: 0 }), 44)) e.preventDefault(); }, { passive: false });

  buttons.forEach(b => b.addEventListener('click', () => { kind = b.dataset.pendulum; buttons.forEach(o => o.setAttribute('aria-pressed', o === b)); reset(); run(true); }));
  count.addEventListener('input', () => { reset(); run(true); });
  addEventListener('resize', size);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(visible && !still); }).observe(canvas);
  reset(); size();
  window.pendulums = { get state() { return { kind, n: all.length, ticks, running, held: !!held }; }, kinds, step, get all() { return all; } };
})();
