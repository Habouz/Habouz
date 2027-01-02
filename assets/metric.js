/* A metric tensor as a drawing, after Metric.py (Hassan Bouz, started in 2024).
   r runs to the right and t upwards. Blue: two reference lines through the middle, one for r and one for t.
   Gray: 0.5, 1, 1.5 … away from the blue line in r or t. Gold: 0.5, 1, 1.5 … away from it in real distance,
   or in time on a clock at rest. As in the script, g is diagonal, each entry is a function of both coordinates,
   and the lines grow to the right from r = 0. */
(() => {
  const $ = id => document.getElementById(id), canvas = $('metric'), ctx = canvas.getContext('2d');
  const boxes = [$('g-rr'), $('g-tt')], note = $('metric-note'), formula = $('metric-tex'), parse = window.readFormula, buttons = [...document.querySelectorAll('[data-rr]')];
  const UNIT = 120, GAP = 60, TALL = 600, MOST = 24;     // in a picture 600 high, like the window of the script
  const HINT = note.innerHTML, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let g, W = 0, H = 0, k = 1, reach = 0, running = false, picture = null, timer;

  function show() {                           // the whole metric in LaTeX
    const term = (f, d) => f.tex === '1' ? d : f.tex === '-1' ? '-' + d : (f.loose ? `\\left(${f.tex}\\right)` : f.tex) + '\\,' + d, a = term(g[1], 'dt^2'), b = term(g[0], 'dr^2');
    const tex = '\\displaystyle ds^2=' + a + (b[0] === '-' ? '' : '+') + b;
    if (window.katex) katex.render(tex, formula, { throwOnError: false }); else formula.textContent = tex.replace('\\displaystyle ', '');
  }

  const grr = (r, t) => g[0](r / UNIT, t / UNIT), gtt = (r, t) => g[1](r / UNIT, t / UNIT);
  const fine = (r, t) => { const a = Math.abs(grr(r, t)), b = Math.abs(gtt(r, t)); return a > 0 && a < Infinity && b > 0 && b < Infinity; };
  function length(f, a, b, depth) {           // real length from a to b, in smaller and smaller pieces where the metric changes quickly
    const h = b - a, once = f(a + h / 2) * h, twice = (f(a + h / 4) + f(a + 3 * h / 4)) * h / 2;
    if (Math.abs(once - twice) < 1e-4) return twice;
    if (depth > 30) return twice < .05 ? twice : Infinity;              // infinitely far: no line can get past this point
    return length(f, a, a + h / 2, depth + 1) + length(f, a + h / 2, b, depth + 1);
  }
  // Start at the blue line and go one way, up to end. Where are 0.5, 1, 1.5 … of real distance reached?
  function marks(entry, from, end, step) {
    const f = x => Math.sqrt(Math.abs(entry(x))), found = [], way = Math.sign(end - from);
    for (let n = 0, d = 0; n < Math.abs(end - from) / step && found.length < MOST; n++) {
      const a = from + way * n * step, more = length(f, Math.min(a, a + way * step), Math.max(a, a + way * step), 0);
      if (!(more < Infinity)) break;
      while (d + more >= (found.length + 1) * GAP && found.length < MOST) found.push(a + way * step * ((found.length + 1) * GAP - d) / more);
      d += more;
    }
    return found;
  }

  function build() {                          // work out all lines once, then only show them
    const wide = W / k, timed = g[0].timed || g[1].timed, P = { gray: new Path2D(), blue: new Path2D(), gold: new Path2D(), horizons: [], some: false };
    const line = (path, points) => { let pen = false; for (const [r, t] of points) { if (!Number.isFinite(r) || !Number.isFinite(t)) { pen = false; continue; } pen ? path.lineTo(r * k, H - t * k) : path.moveTo(r * k, H - t * k); pen = true; } };
    const middle = P.middle = { r: Math.round(wide / 2 / GAP) * GAP, t: TALL / 2 }, lines = n => Array.from({ length: n }, () => []);
    for (let s = .25; s < wide && !P.some; s += 3) P.some = fine(s, middle.t + 1) || fine(s, 1);
    if (!P.some) return P;
    line(P.blue, [[middle.r, 0], [middle.r, TALL]]); line(P.blue, [[0, middle.t], [wide + 4, middle.t]]);
    for (let n = 1; n * GAP < wide; n++) for (const r of [middle.r - n * GAP, middle.r + n * GAP]) if (r >= 0 && r < wide) line(P.gray, [[r, 0], [r, TALL]]);
    for (let n = 1; n * GAP < TALL / 2; n++) for (const t of [middle.t - n * GAP, middle.t + n * GAP]) line(P.gray, [[0, t], [wide + 4, t]]);
    for (const way of [-1, 1]) {
      const across = lines(MOST), up = lines(MOST);
      // golden lines beside the vertical blue one: real distance along r
      for (let t = 0; t <= TALL; t += g[0].timed ? 6 : TALL) { const at = marks(r => grr(r, t), middle.r, way < 0 ? 0 : wide + 4, g[0].timed ? 2 : .5); across.forEach((l, n) => l.push([at[n] ?? NaN, t])); }
      // golden lines above and below the horizontal blue one: time on a clock that stays at r
      for (let r = .25; r < wide + 4; r += g[1].timed ? 3 : .5) {
        const at = g[1].timed ? marks(t => gtt(r, t), middle.t, way < 0 ? 0 : TALL, 2) : null, one = at ? 0 : GAP / Math.sqrt(Math.abs(gtt(r, 1)));
        up.forEach((l, n) => { const t = at ? at[n] ?? NaN : middle.t + way * (n + 1) * one; l.push([r, Math.abs(t - middle.t) < 3 * TALL ? t : NaN]); });
      }
      across.forEach(l => line(P.gold, l)); up.forEach(l => line(P.gold, l));
    }
    if (!timed) for (let r = .25; r < wide; r += .5) if (grr(r, 1) * grr(r + .5, 1) < 0 && gtt(r, 1) * gtt(r + .5, 1) < 0) P.horizons.push(r + .25);   // both entries change sign
    return P;
  }
  // The site's colors drift slowly, so the picture asks for them again every second.
  const tone = name => { ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name); return [1, 3, 5].map(i => parseInt(ctx.fillStyle.slice(i, i + 2), 16)); };
  let sky, gold; const colors = () => { sky = `rgb(${tone('--sky')})`; gold = `rgb(${tone('--secondary')})`; };
  colors(); setInterval(() => { colors(); if (!running) draw(); }, 1000);
  function draw() {
    if (!picture || !reach) return;
    const P = picture, stroke = (path, color, width) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(path); };
    ctx.clearRect(0, 0, W, H); ctx.lineJoin = 'round';
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, reach * k, H); ctx.clip();
    stroke(P.gray, 'rgba(165,166,155,.6)', 1.1); stroke(P.gold, gold, 1.5); stroke(P.blue, sky, 2.6);
    ctx.restore();
    const size = Math.max(16, Math.min(21, H / 26)); ctx.font = `italic ${size}px "EB Garamond", Georgia, serif`; ctx.textBaseline = 'middle';
    for (const r of P.horizons) if (r < reach) {
      ctx.strokeStyle = '#dfdaca'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(r * k, 0); ctx.lineTo(r * k, H); ctx.stroke();
      const w = ctx.measureText('horizon').width + 12; ctx.save(); ctx.translate(r * k, H / 2); ctx.rotate(-Math.PI / 2); ctx.clearRect(-w / 2, -size * .62, w, size * 1.24); ctx.textAlign = 'center'; ctx.fillStyle = '#dfdaca'; ctx.fillText('horizon', 0, 0); ctx.restore();
    }
    ctx.font = `italic ${size * .95}px KaTeX_Math, "EB Garamond", serif`;
    const word = (s, x, y) => { const w = ctx.measureText(s).width; ctx.textAlign = 'left'; ctx.clearRect(x - 6, y - size * .7, w + 12, size * 1.4); ctx.fillStyle = '#dfdaca'; ctx.fillText(s, x, y); };
    word('r →', W - 14 - ctx.measureText('r →').width, H - size); word('t ↑', 14, size);
  }
  const all = () => W / k + 8;
  function frame() { if (!running) return; reach += 9; draw(); if (reach < all()) requestAnimationFrame(frame); else running = false; }
  function read(grow) {
    let next; boxes.forEach(b => b.removeAttribute('aria-invalid'));
    try { next = boxes.map(b => { try { return parse(b.value); } catch (e) { b.setAttribute('aria-invalid', 'true'); throw e; } }); }
    catch (e) { note.textContent = e.message; note.className = 'wrong'; return; }
    g = next; show(); picture = build(); const nothing = !picture.some;
    if (nothing) note.textContent = 'These formulas have no value here.'; else note.innerHTML = HINT;
    note.className = nothing ? 'wrong' : '';
    buttons.forEach(b => b.setAttribute('aria-pressed', parse(b.dataset.rr).tex === g[0].tex && parse(b.dataset.tt).tex === g[1].tex));
    if (grow && !still) { reach = 0; if (!running) { running = true; requestAnimationFrame(frame); } } else { running = false; reach = all(); draw(); }
  }
  function size() {
    const b = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (b.width === W && b.height === H) return;
    W = b.width; H = b.height; k = H / TALL; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    if (g) { picture = build(); if (reach && !running) reach = all(); draw(); }
  }
  buttons.forEach(b => b.addEventListener('click', () => { clearTimeout(timer); boxes[0].value = b.dataset.rr; boxes[1].value = b.dataset.tt; read(true); }));
  boxes.forEach(b => b.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(read, 250, false); }));
  $('metric-form').addEventListener('submit', e => { e.preventDefault(); clearTimeout(timer); read(true); });
  addEventListener('resize', size); size(); document.fonts?.load('italic 20px KaTeX_Math').then(draw, draw);
  const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.disconnect(); read(true); } }, { threshold: .3 });
  seen.observe(canvas);
  window.metric = { parse, marks, length, build, get state() { return { reach, running, note: note.textContent, pressed: buttons.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent).join() }; } };
})();
