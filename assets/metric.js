/* A metric tensor as a drawing, after Metric.py (Hassan Bouz, started in 2024).
   r runs to the right and t upwards. Gray: an ordinary grid. Blue: the same dr or dt away from each gray line.
   Gold: the same distance away, or the same time on a clock at rest. As in the script, g is diagonal,
   each entry is a function of both coordinates, and the lines grow to the right from r = 0. */
(() => {
  const $ = id => document.getElementById(id), canvas = $('metric'), ctx = canvas.getContext('2d');
  const boxes = [$('g-rr'), $('g-tt')], note = $('metric-note'), formula = $('metric-tex'), parse = window.readFormula, buttons = [...document.querySelectorAll('[data-rr]')];
  const UNIT = 120, GAP = 60, STEP = 20, TALL = 600;     // in a picture 600 high, like the window of the script
  const HINT = note.innerHTML, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let g, W = 0, H = 0, k = 1, reach = 0, running = false, picture = null, timer;

  function show() {                           // the whole metric in LaTeX
    const term = (f, d) => f.tex === '1' ? d : f.tex === '-1' ? '-' + d : (f.loose ? `\\left(${f.tex}\\right)` : f.tex) + '\\,' + d, a = term(g[1], 'dt^2'), b = term(g[0], 'dr^2');
    const tex = '\\displaystyle ds^2=' + a + (b[0] === '-' ? '' : '+') + b;
    if (window.katex) katex.render(tex, formula, { throwOnError: false }); else formula.textContent = tex.replace('\\displaystyle ', '');
  }

  const grr = (r, t) => g[0](r / UNIT, t / UNIT), gtt = (r, t) => g[1](r / UNIT, t / UNIT);
  const fine = (r, t) => { const a = Math.abs(grr(r, t)), b = Math.abs(gtt(r, t)); return a > 0 && a < Infinity && b > 0 && b < Infinity; };
  function walk(a, entry) {                   // leave the gray line at a and add up real distance until it reaches STEP
    for (let d = 0, n = 0, h = 1e-4; n < 9000; n++, h = Math.min(.2, h * 1.25)) { const more = h * Math.sqrt(Math.abs(entry(a + h / 2))); if (!(more < Infinity)) return NaN; if (d + more >= STEP) return a + h * (STEP - d) / more; d += more; a += h; }
    return NaN;
  }
  const walkR = (r, t) => walk(r, a => grr(a, t));
  const walkT = (r, t) => g[1].timed ? walk(t, a => gtt(r, a)) : t + STEP / Math.sqrt(Math.abs(gtt(r, t)));

  function build() {                          // work out all lines once, then only show them
    const wide = W / k, timed = g[0].timed || g[1].timed, P = { gray: new Path2D(), blue: new Path2D(), gold: new Path2D(), horizons: [], some: false };
    const line = (path, points) => { let pen = false; for (const [r, t] of points) { if (!Number.isFinite(r) || !Number.isFinite(t)) { pen = false; continue; } pen ? path.lineTo(r * k, H - t * k) : path.moveTo(r * k, H - t * k); pen = true; } };
    const NO = [NaN, NaN], both = (from, to, step, at, ok, far, near) => { const a = [], b = [], c = []; for (let s = from; s <= to; s += step) { const [r, t] = at(s), y = ok(r, t); if (y) P.some = true; a.push(y ? [r, t] : NO); b.push(y ? near(r, t) : NO); c.push(y ? far(r, t) : NO); } line(P.gray, a); line(P.blue, b); line(P.gold, c); };
    for (let c = 0; c < wide; c += GAP) both(0, TALL, timed ? 2 : TALL, s => [c, s], (r, t) => fine(r + .1, t), (r, t) => [walkR(r, t), t], (r, t) => [r + STEP, t]);
    for (let c = -4 * GAP; c < TALL; c += GAP) both(.25, wide + 4, g[1].timed ? 2 : .5, s => [s, c], fine, (r, t) => [r, walkT(r, t)], (r, t) => [r, t + STEP]);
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
    stroke(P.gray, 'rgba(165,166,155,.55)', 1); stroke(P.blue, sky, 1.3); stroke(P.gold, gold, 1.5);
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
  window.metric = { parse, walkR, walkT, build, get state() { return { reach, running, note: note.textContent, pressed: buttons.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent).join() }; } };
})();
