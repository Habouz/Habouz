/* The grades of an exam and the numbers that describe them. Dragging across the bars changes the grades.
   Grades from 0 to 100 in 20 bins of 5 points; every grade counts as the middle of its bin. */
(() => {
  const canvas = document.getElementById('grades'), ctx = canvas.getContext('2d');
  const buttons = [...document.querySelectorAll('[data-exam]')], out = name => document.getElementById('grade-' + name);
  const { max, min, round, exp, sqrt, log2, abs, PI } = Math, BINS = 20, WIDTH = 100 / BINS, middle = i => (i + .5) * WIDTH;
  const bell = (x, m, s) => exp(-(((x - m) / s) ** 2) / 2) / (s * sqrt(2 * PI));
  const exams = {                                            // 100 students each: (share, mean, standard deviation)
    spread: [[1, 62, 15]], easy: [[1, 91, 5.5]], groups: [[.45, 38, 7], [.55, 78, 7.5]]
  };
  const make = parts => { const p = Array.from({ length: BINS }, (_, i) => parts.reduce((a, [w, m, s]) => a + w * bell(middle(i), m, s), 0)), all = p.reduce((a, b) => a + b); return p.map(v => round(100 * v / all)); };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let grades = make(exams.spread), shown = [...grades], scale = 18, W = 0, H = 0, moving = false, pen = null, sky = '', gold = '';
  // The site's colors drift slowly, so the picture asks for them again every second.
  const colors = () => { const all = getComputedStyle(document.documentElement); sky = all.getPropertyValue('--sky').trim(); gold = all.getPropertyValue('--secondary').trim(); };

  const upTo = z => { const t = 1 / (1 + .3275911 * abs(z) / sqrt(2)), e = 1 - t * (.254829592 + t * (-.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * exp(-z * z / 2); return z < 0 ? (1 - e) / 2 : (1 + e) / 2; };
  function measure(counts) {
    const n = counts.reduce((a, b) => a + b, 0); if (!n) return null;
    const p = counts.map(c => c / n), moment = k => p.reduce((a, v, i) => a + v * (middle(i) - mean) ** k, 0), mean = p.reduce((a, v, i) => a + v * middle(i), 0);
    const variance = moment(2), s = sqrt(variance), entropy = -p.reduce((a, v) => a + (v ? v * log2(v) : 0), 0);
    let below = 0, i = 0; while (below + p[i] < .5 - 1e-12) below += p[i++];
    const median = i * WIDTH + WIDTH * (.5 - below) / p[i];
    if (s < 1e-9) return { n, mean, median, variance: 0, skewness: null, entropy: 0, error: null, s: 0 };
    const fit = p.map((_, i) => upTo(((i + 1) * WIDTH - mean) / s) - upTo((i * WIDTH - mean) / s)), outside = 1 - fit.reduce((a, b) => a + b, 0);
    return { n, mean, median, variance, skewness: moment(3) / s ** 3, entropy, s, error: (p.reduce((a, v, i) => a + abs(v - fit[i]), 0) + outside) / 2 };
  }
  const minus = (v, digits) => (+v.toFixed(digits) || 0).toFixed(digits).replace('-', '−');
  function write() {
    const m = measure(grades), set = (name, v) => { out(name).textContent = v ?? '–'; };
    set('mean', m && m.mean.toFixed(1)); set('median', m && m.median.toFixed(1)); set('variance', m && m.variance.toFixed(0));
    set('skewness', m && m.skewness !== null ? minus(m.skewness, 2) : null); set('entropy', m && m.entropy.toFixed(1) + ' bits'); set('error', m && m.error !== null ? (100 * m.error).toFixed(0) + '%' : null);
  }
  const frame = () => ({ left: 22, right: W - 22, top: 42, base: H - 34 });
  function draw() {
    if (!W) return;
    const { left, right, top, base } = frame(), x = g => left + (right - left) * g / 100, y = c => base - (base - top) * c / scale, size = W < 500 ? 15 : 17;
    ctx.clearRect(0, 0, W, H); ctx.font = `${size}px "EB Garamond", Georgia, serif`; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ctx.strokeStyle = sky; ctx.lineWidth = 1.3;
    shown.forEach((c, i) => {
      const a = x(i * WIDTH) + 2, b = x((i + 1) * WIDTH) - 2, h = y(c); if (base - h < 1) return;
      ctx.globalAlpha = .2; ctx.fillRect(a, h, b - a, base - h); ctx.globalAlpha = 1; ctx.beginPath(); ctx.moveTo(a, base); ctx.lineTo(a, h); ctx.lineTo(b, h); ctx.lineTo(b, base); ctx.stroke();
    });
    ctx.strokeStyle = '#a5a69b'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(left, base + .5); ctx.lineTo(right, base + .5); ctx.stroke();
    ctx.fillStyle = '#a5a69b'; for (const g of [0, 25, 50, 75, 100]) { ctx.textAlign = g ? g < 100 ? 'center' : 'right' : 'left'; ctx.fillText(g, x(g), base + size + 5); }
    const m = measure(shown); if (!m) return;
    if (m.s) {
      ctx.strokeStyle = gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.save(); ctx.rect(0, 0, W, base); ctx.clip(); ctx.beginPath();
      for (let g = 0; g <= 100; g += .5) { const q = [x(g), y(m.n * WIDTH * bell(g, m.mean, m.s))]; g ? ctx.lineTo(...q) : ctx.moveTo(...q); } ctx.stroke(); ctx.restore();
    }
    const left1 = m.mean <= m.median;
    for (const [name, g, dash, leftward] of [['mean', m.mean, [], left1], ['median', m.median, [4, 5], !left1]]) {
      ctx.strokeStyle = ctx.fillStyle = '#dfdaca'; ctx.lineWidth = 1.2; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x(g), top - 20); ctx.lineTo(x(g), base); ctx.stroke(); ctx.setLineDash([]);
      ctx.textAlign = leftward ? 'right' : 'left'; ctx.fillText(name, x(g) + (leftward ? -7 : 7), top - 9);
    }
  }
  const room = () => max(12, 1.12 * max(...grades));
  function move() {
    let far = 0; shown = shown.map((v, i) => { const d = grades[i] - v; far = max(far, abs(d)); return v + d * .16; }); const d = room() - scale; scale += pen ? 0 : d * .16;
    if (far < .05 && (pen || abs(d) < .05)) { shown = [...grades]; if (!pen) scale = room(); moving = false; }
    draw(); if (moving) requestAnimationFrame(move);
  }
  function settle() { write(); if (still) { shown = [...grades]; if (!pen) scale = room(); draw(); } else if (!moving) { moving = true; requestAnimationFrame(move); } }
  function put(e) {
    const r = canvas.getBoundingClientRect(), { left, right, top, base } = frame(), bin = v => min(BINS - 1, max(0, Math.floor((v - left) / (right - left) * BINS)));
    const q = { x: e.clientX - r.left, y: e.clientY - r.top }, from = pen.x === undefined ? q : pen, a = bin(from.x), b = bin(q.x);
    for (let i = a; ; i += b > a ? 1 : -1) { const t = a === b ? 1 : (i - a) / (b - a), h = from.y + (q.y - from.y) * t; if (i !== a || a === b) grades[i] = max(0, min(round(scale), round((base - h) / (base - top) * scale))); if (i === b) break; }
    pen = q; buttons.forEach(b => b.setAttribute('aria-pressed', 'false')); settle();
  }
  canvas.addEventListener('pointerdown', e => { pen = {}; canvas.setPointerCapture(e.pointerId); put(e); });
  canvas.addEventListener('pointermove', e => { if (pen) put(e); });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { if (pen) { pen = null; settle(); } });
  buttons.forEach(b => b.addEventListener('click', () => { grades = make(exams[b.dataset.exam]); buttons.forEach(o => o.setAttribute('aria-pressed', o === b)); settle(); }));
  function size() { const r = canvas.getBoundingClientRect(), d = min(devicePixelRatio || 1, 2); if (!r.width || (r.width === W && r.height === H)) return; W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); draw(); }
  colors(); scale = room(); write(); size(); new ResizeObserver(() => requestAnimationFrame(size)).observe(canvas); document.fonts?.ready.then(draw);
  setInterval(() => { colors(); if (!moving) draw(); }, 1000);
  window.grades = { measure, get now() { return [...grades]; } };
})();
