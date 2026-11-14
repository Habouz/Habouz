/* Ringed planet in line art.
   Ring particles follow Kepler's third law: angular speed ω ∝ r^(-3/2),
   so the inner ring visibly outpaces the outer one. */
(function () {
  const canvas = document.getElementById('orbit');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let W = 0, H = 0, dpr = 1, R = 0;
  let colors = {};
  let running = false, visible = true, last = 0, raf = 0;

  // View: tilt of the system (radians) and ring foreshortening (sin of inclination)
  const base = { tilt: -0.40, k: 0.30 };
  const view = { tilt: base.tilt, k: base.k };
  const target = { tilt: base.tilt, k: base.k };

  // Deterministic PRNG so the composition is the same on every load
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const bands = [
    { r0: 1.32, r1: 1.52, n: 90,  a: 0.55 },  // C ring (faint)
    { r0: 1.55, r1: 1.93, n: 230, a: 0.95 },  // B ring (bright)
    { r0: 2.00, r1: 2.24, n: 150, a: 0.75 },  // A ring, after the Cassini division
  ];
  const particles = [];
  bands.forEach(b => {
    for (let i = 0; i < b.n; i++) {
      const r = b.r0 + (b.r1 - b.r0) * Math.sqrt(rand());
      particles.push({ r, th: rand() * Math.PI * 2, a: b.a * (0.45 + 0.55 * rand()), s: 0.6 + rand() * 0.9 });
    }
  });
  const moon = { r: 2.8, th: 2.2 };
  const stars = Array.from({ length: 46 }, () => ({ x: rand(), y: rand(), s: rand() * 1.1 + 0.3, p: rand() * 6.28 }));

  const OMEGA = 0.55; // rad/s at r = 1 (planet radius units)

  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = n => cs.getPropertyValue(n).trim();
    colors = { gold: v('--accent'), ring: v('--accent-2'), moon: v('--accent-3'), text: v('--text'), bg: v('--planet'), star: v('--star') };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width; H = rect.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    R = Math.min(W, H) * 0.168;
    if (!running) draw(0);
  }

  // Project a point in the ring plane (planet-radius units) to canvas coords
  function project(r, th) {
    const x = r * Math.cos(th) * R;
    const y = r * Math.sin(th) * view.k * R;
    const c = Math.cos(view.tilt), s = Math.sin(view.tilt);
    return [W / 2 + x * c - y * s, H / 2 + x * s + y * c];
  }

  function ringArc(r, front, alpha, width, dash) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(view.tilt);
    ctx.beginPath();
    // front half = lower half of the ellipse (sinθ > 0), passes in front of the planet
    ctx.ellipse(0, 0, r * R, r * R * view.k, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colors.ring;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles(front) {
    ctx.fillStyle = colors.ring;
    for (const p of particles) {
      const isFront = Math.sin(p.th) > 0;
      if (isFront !== front) continue;
      const [x, y] = project(p.r, p.th);
      if (!front) {
        const dx = x - W / 2, dy = y - H / 2;
        if (dx * dx + dy * dy < R * R) continue; // hidden behind the planet
      }
      ctx.globalAlpha = p.a;
      ctx.fillRect(x - p.s / 2, y - p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet() {
    const cx = W / 2, cy = H / 2;
    ctx.save();
    // Occlude whatever is behind, then shade like Saturn's cream bands
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = colors.bg; ctx.fill();
    const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.1, cx, cy, R);
    g.addColorStop(0, colors.gold); g.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.16; ctx.fillStyle = g; ctx.fill();
    ctx.globalAlpha = 1;

    // Latitude bands: visible (front) half of each latitude circle
    ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(view.tilt);
    ctx.strokeStyle = colors.gold;
    const cosI = Math.sqrt(1 - view.k * view.k);
    const lats = [-0.95, -0.7, -0.45, -0.2, 0.05, 0.3, 0.55, 0.8];
    lats.forEach((lat, i) => {
      const yc = -Math.sin(lat) * R * cosI;
      const rx = Math.cos(lat) * R;
      ctx.beginPath();
      ctx.ellipse(0, yc, rx, rx * view.k, 0, 0, Math.PI);
      ctx.globalAlpha = 0.22 + (i % 3 === 1 ? 0.18 : 0);
      ctx.lineWidth = i % 3 === 1 ? 1.4 : 0.8;
      ctx.stroke();
    });
    ctx.restore();

    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = colors.gold; ctx.globalAlpha = 0.9; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawMoon() {
    ringArc(moon.r, false, 0.35, 1, [2, 5]);
    ringArc(moon.r, true, 0.35, 1, [2, 5]);
    const [x, y] = project(moon.r, moon.th);
    const front = Math.sin(moon.th) > 0;
    const dx = x - W / 2, dy = y - H / 2;
    if (!front && dx * dx + dy * dy < R * R) return;
    ctx.beginPath(); ctx.arc(x, y, Math.max(2.5, R * 0.06), 0, Math.PI * 2);
    ctx.fillStyle = colors.moon; ctx.globalAlpha = 0.95; ctx.fill(); ctx.globalAlpha = 1;
  }

  function drawStars(t) {
    if (!colors.star || colors.star === 'transparent') return;
    ctx.fillStyle = colors.star;
    for (const s of stars) {
      ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.0012 + s.p));
      ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
    }
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawStars(t);
    // back halves
    [1.32, 1.93, 2.0, 2.24].forEach(r => ringArc(r, false, 0.28, 0.8));
    drawParticles(false);
    drawPlanet();
    // front halves
    [1.32, 1.93, 2.0, 2.24].forEach(r => ringArc(r, true, 0.4, 0.8));
    drawParticles(true);
    drawMoon();
  }

  function step(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    for (const p of particles) p.th += OMEGA * Math.pow(p.r, -1.5) * dt;
    moon.th += OMEGA * Math.pow(moon.r, -1.5) * dt;
    view.tilt += (target.tilt - view.tilt) * 0.05;
    view.k += (target.k - view.k) * 0.05;
    draw(now);
    raf = requestAnimationFrame(step);
  }

  function start() {
    if (running || reduceMotion.matches || !visible || document.hidden) return;
    running = true; last = 0;
    raf = requestAnimationFrame(step);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf), raf = 0;
  }

  // Gentle parallax from the pointer
  window.addEventListener('pointermove', e => {
    if (reduceMotion.matches || e.pointerType !== 'mouse') return;
    const nx = e.clientX / window.innerWidth - 0.5;
    const ny = e.clientY / window.innerHeight - 0.5;
    target.tilt = base.tilt + nx * 0.12;
    target.k = base.k - ny * 0.10;
  }, { passive: true });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  reduceMotion.addEventListener?.('change', () => (reduceMotion.matches ? (stop(), draw(0)) : start()));
  new MutationObserver(() => { readColors(); if (!running) draw(0); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  readColors();
  resize();
  start();
})();
