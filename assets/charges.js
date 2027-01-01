/* Moving charges that act on each other through electric and magnetic fields.
   The fields, constants and starting pattern are those of Electromagnetism.py (Hassan Bouz, June 2022):
   E = k c / r and B = mu c v x r / r^3, and each charge feels c (E + v x B) / m.
   New here: a charge has a size, so close encounters stay finite, the frame is closed, and the field is drawn. */
(() => {
  const canvas = document.getElementById('charges'), ctx = canvas.getContext('2d');
  const buttons = [...document.querySelectorAll('[data-magnetism]')], count = document.getElementById('how-many-charges');
  const { sin, cos, hypot, min, max, PI, log } = Math;
  const K = 10, MU = 1, C = 10, DT = .0025, STEPS = 14, SIZE2 = 144, TRAIL = 150, PULL = 900, WALL = 14;
  // The site's colors drift slowly, so the drawing asks for them again every second.
  const tone = name => { ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name); return [1, 3, 5].map(i => parseInt(ctx.fillStyle.slice(i, i + 2), 16)); };
  const COLOR = {}, colors = () => { COLOR[1] = tone('--secondary').join(); COLOR[-1] = tone('--sky').join(); COLOR.sign = `rgb(${tone('--primary')})`; };
  let all = [], W = 0, H = 0, magnetic = true, pointer = null, running = false, last = 0, ticks = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  colors(); setInterval(() => { colors(); if (!running && W) draw(); }, 1000);

  function reset() {
    const n = +count.value, grow = min(W, H) / 2 / (25 * max(4, n) + 30);
    all = Array.from({ length: n }, (_, i) => { const k = i + 1; return { x: W / 2 + 25 * k * cos(k) * grow, y: H / 2 + 25 * k * sin(k) * grow, vx: 0, vy: 1, s: k % 2 ? -1 : 1, trail: [] }; });
    draw();
  }
  function size() {
    const r = canvas.getBoundingClientRect(), k = min(devicePixelRatio || 1, 2), first = !W; 
    const sx = W ? r.width / W : 1, sy = H ? r.height / H : 1;
    W = r.width; H = r.height; canvas.width = W * k; canvas.height = H * k; ctx.setTransform(k, 0, 0, k, 0, 0);
    if (first) reset(); else { for (const p of all) { p.x *= sx; p.y *= sy; p.trail = []; } draw(); }
  }
  function electric(x, y, skip) {
    let ex = 0, ey = 0;
    for (const q of all) if (q !== skip) { const dx = x - q.x, dy = y - q.y, f = K * C * q.s / (dx * dx + dy * dy + SIZE2); ex += f * dx; ey += f * dy; }
    return [ex, ey];
  }
  function field(x, y, skip) {
    let b = 0;
    for (const q of all) if (q !== skip) { const dx = x - q.x, dy = y - q.y; b += MU * C * q.s * (q.vx * dy - q.vy * dx) / (dx * dx + dy * dy + SIZE2) ** 1.5; }
    return b;
  }
  const push = p => { let [ax, ay] = electric(p.x, p.y, p); ax *= C * p.s; ay *= C * p.s; if (pointer) { const dx = pointer.x - p.x, dy = pointer.y - p.y, f = PULL / (dx * dx + dy * dy + 900); ax += f * dx; ay += f * dy; } return [ax, ay]; };
  function step() {
    const A = all.map(push), B = all.map(p => magnetic ? C * p.s * field(p.x, p.y, p) : 0);
    all.forEach((p, i) => {                 // half a push, a turn by the magnetic field, half a push
      const h = DT / 2; let vx = p.vx + A[i][0] * h, vy = p.vy + A[i][1] * h;
      const t = B[i] * h, s = 2 * t / (1 + t * t), ux = vx + vy * t, uy = vy - vx * t; vx += uy * s; vy -= ux * s;
      p.vx = vx + A[i][0] * h; p.vy = vy + A[i][1] * h;
    });
    for (const p of all) {
      p.x += p.vx * DT; p.y += p.vy * DT;
      if (p.x < WALL && p.vx < 0 || p.x > W - WALL && p.vx > 0) p.vx *= -1;
      if (p.y < WALL && p.vy < 0 || p.y > H - WALL && p.vy > 0) p.vy *= -1;
    }
  }
  const energy = () => { let e = 0; all.forEach((p, i) => { e += (p.vx ** 2 + p.vy ** 2) / 2; for (let j = 0; j < i; j++) { const q = all[j]; e -= K * C * C * p.s * q.s * log((p.x - q.x) ** 2 + (p.y - q.y) ** 2 + SIZE2) / 2; } }); return e; };

  function draw() {
    ctx.clearRect(0, 0, W, H); ctx.lineCap = 'round'; ctx.lineWidth = 1.1;
    const gap = W < 600 ? 22 : 30;
    for (let x = gap / 2 + (W % gap) / 2; x < W; x += gap) for (let y = gap / 2 + (H % gap) / 2; y < H; y += gap) {
      const [ex, ey] = electric(x, y), e = hypot(ex, ey); if (e < 1e-6) continue;
      const a = min(.6, .17 + e * .11), l = gap * .32 / e;
      ctx.strokeStyle = `rgba(165,166,155,${a.toFixed(3)})`; ctx.beginPath(); ctx.moveTo(x - ex * l, y - ey * l); ctx.lineTo(x + ex * l, y + ey * l); ctx.stroke();
    }
    ctx.lineWidth = 1.6;
    for (const p of all) for (let i = 1; i < p.trail.length; i++) {
      ctx.strokeStyle = `rgba(${COLOR[p.s]},${(.75 * (i / p.trail.length) ** 2).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(...p.trail[i - 1]); ctx.lineTo(...p.trail[i]); ctx.stroke();
    }
    for (const p of all) {
      ctx.fillStyle = `rgb(${COLOR[p.s]})`; ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 2 * PI); ctx.fill();
      ctx.strokeStyle = COLOR.sign; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(p.x - 4, p.y); ctx.lineTo(p.x + 4, p.y); if (p.s > 0) { ctx.moveTo(p.x, p.y - 4); ctx.lineTo(p.x, p.y + 4); } ctx.stroke();
    }
  }
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (now - last < 15) return;
    const n = STEPS * min(3, last ? Math.round((now - last) / 16.7) || 1 : 1); last = now; ticks += n;
    for (let i = 0; i < n; i++) { step(); if (i % 7 === 6) for (const p of all) { p.trail.push([p.x, p.y]); if (p.trail.length > TRAIL) p.trail.shift(); } }
    draw();
  }
  function run(on) { if (on && !running) { running = true; last = 0; requestAnimationFrame(frame); } else if (!on) running = false; }

  const where = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', e => { pointer = where(e); if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); run(true); });
  canvas.addEventListener('pointermove', e => { if (pointer) pointer = where(e); });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { pointer = null; });
  buttons.forEach(b => b.addEventListener('click', () => { magnetic = b.dataset.magnetism === 'on'; buttons.forEach(o => o.setAttribute('aria-pressed', o === b)); reset(); run(true); }));
  count.addEventListener('input', () => { reset(); run(true); });
  addEventListener('resize', size);
  size();
  new IntersectionObserver(([e]) => run(e.isIntersecting && !still)).observe(canvas);
  window.charges = { get state() { return { n: all.length, magnetic, running, ticks, pulled: !!pointer }; }, get all() { return all; }, step, energy, reset };
})();
