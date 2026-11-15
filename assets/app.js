(function () {
  const root = document.documentElement;
  root.classList.add('js');

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  };

  /* Faint background overlay (galactic theme): a quantum circuit drawn in curved spacetime.
     On the homepage every point is pulled toward a mass, like gravitational lensing, so wires
     and gates bend around the planet. Other pages have no planet, so the circuit is flat there.
     Drawn once as a static SVG. */
  function buildCircuit({ strength = 13000 } = {}) {
    const VW = 1600, VH = 1000;
    const M = { x: 800, y: 620 };       // the lensing mass (≈ planet position on the homepage)
    const STRENGTH = strength, SOFT = 120;  // deflection ∝ STRENGTH / (r² + SOFT²)
    const warp = (x, y) => {
      const dx = M.x - x, dy = M.y - y, f = STRENGTH / (dx * dx + dy * dy + SOFT * SOFT);
      return [x + dx * f, y + dy * f];
    };
    const f1 = n => n.toFixed(1);
    const line = (x0, y0, x1, y1, n) => {
      let d = '';
      for (let i = 0; i <= n; i++) {
        const t = i / n, [x, y] = warp(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
        d += (i ? 'L' : 'M') + f1(x) + ' ' + f1(y);
      }
      return d;
    };
    // local direction of a warped horizontal wire, so gates tilt with spacetime
    const angle = (x, y) => {
      const [a, b] = warp(x - 5, y), [c, d] = warp(x + 5, y);
      return Math.atan2(d - b, c - a) * 180 / Math.PI;
    };
    const at = (x, y, inner) => {
      const [px, py] = warp(x, y);
      return `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${f1(angle(x, y))})">${inner}</g>`;
    };

    const WIRES = 7, wy = i => 150 + i * 120, col = c => 60 + c * 96;
    const X0 = -120, X1 = VW + 120;
    let wires = '', gates = '', cuts = '';
    // Recorded for the pulse animation: wire paths and multi-qubit links
    const wireD = [], links = [];
    // v = connector geometry { d, y0, y1 } (y in unwarped units), or null for blocks
    const link = (x, ws, v) => links.push({ x, wires: ws, v });
    for (let i = 0; i < WIRES; i++) {
      // wires run off both edges: the circuit is caught mid-computation, no start or end
      const d = line(X0, wy(i), X1, wy(i), 240);
      wireD.push(d);
      wires += `<path d="${d}"/>`;
    }
    const widthOf = label => Math.max(40, label.length * 10 + 20);
    // single-qubit gate
    const box = (c, w, label) => {
      const x = col(c), y = wy(w), width = widthOf(label);
      gates += at(x, y, `<rect x="${-width / 2}" y="-20" width="${width}" height="40" rx="3"/><text text-anchor="middle" y="5">${label}</text>`);
      cuts += at(x, y, `<rect x="${-width / 2 - 2}" y="-22" width="${width + 4}" height="44" fill="#000"/>`);
    };
    // multi-qubit block spanning wires w0..w1: its outline is warped point by point
    const block = (c, w0, w1, label) => {
      const x = col(c), width = widthOf(label) + 8, top = wy(w0) - 22, bottom = wy(w1) + 22;
      const L = x - width / 2, R = x + width / 2, pts = [];
      const edge = (x0, y0, x1, y1, n) => { for (let i = 0; i < n; i++) pts.push(warp(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)); };
      edge(L, top, R, top, 8); edge(R, top, R, bottom, 24); edge(R, bottom, L, bottom, 8); edge(L, bottom, L, top, 24);
      const d = pts.map(([px, py], i) => (i ? 'L' : 'M') + f1(px) + ' ' + f1(py)).join('') + 'Z';
      gates += `<path d="${d}"/>` + at(x, (wy(w0) + wy(w1)) / 2, `<text text-anchor="middle" y="5">${label}</text>`);
      cuts += `<path d="${d}" fill="#000"/>`;
      const ws = []; for (let w = w0; w <= w1; w++) ws.push(w);
      link(x, ws, null);
    };
    const vertical = (c, y0, y1) => { const d = line(col(c), y0, col(c), y1, 40); gates += `<path d="${d}"/>`; return { d, y0, y1 }; };
    const dot = (c, w) => { gates += at(col(c), wy(w), '<circle r="5" class="solid"/>'); };
    const target = (c, w) => { gates += at(col(c), wy(w), '<circle r="13"/><path d="M-13 0H13M0 -13V13"/>'); };
    const cnot = (c, ctrl, targ) => { link(col(c), [ctrl, targ], vertical(c, wy(ctrl), wy(targ))); dot(c, ctrl); target(c, targ); };
    const cz = (c, a, b) => { link(col(c), [a, b], vertical(c, wy(a), wy(b))); dot(c, a); dot(c, b); };
    const toffoli = (c, c1, c2, targ) => {
      link(col(c), [c1, c2, targ], vertical(c, wy(Math.min(c1, c2, targ)), wy(Math.max(c1, c2, targ))));
      dot(c, c1); dot(c, c2); target(c, targ);
    };
    const swap = (c, a, b) => {
      link(col(c), [a, b], vertical(c, wy(a), wy(b)));
      [a, b].forEach(w => { gates += at(col(c), wy(w), '<path d="M-8 -8L8 8M-8 8L8 -8"/>'); });
    };
    // controlled single-qubit gate: the control line stops at the box edge
    const controlled = (c, ctrl, targ, label) => {
      const edgeY = wy(targ) + (ctrl < targ ? -20 : 20);
      link(col(c), [ctrl, targ], vertical(c, wy(ctrl), edgeY)); dot(c, ctrl); box(c, targ, label);
    };
    const barrier = c => { gates += `<path class="dash" d="${line(col(c), wy(0) - 36, col(c), wy(WIRES - 1) + 36, 60)}"/>`; };

    // A dense, mid-computation layout (columns 96 px apart; -1 and 16 hang off the edges)
    box(-1, 2, 'T'); cnot(-1, 4, 6); box(-1, 0, 'Ry');
    box(0, 0, 'H'); box(0, 2, 'T'); cnot(0, 4, 6);
    block(1, 1, 3, 'QFT'); box(1, 0, '√X'); box(1, 5, 'S'); box(1, 6, 'Rz(θ)');
    cz(2, 0, 2); box(2, 4, 'Ry'); cnot(2, 5, 6);
    barrier(3);
    box(4, 0, 'H'); box(4, 1, 'T'); toffoli(4, 2, 3, 5); box(4, 6, 'X');
    block(5, 0, 3, 'e⁻ⁱᴴᵗ'); swap(5, 4, 6);
    cnot(6, 1, 0); box(6, 2, 'S†'); box(6, 4, 'Rz(θ)'); box(6, 6, 'Rx');
    box(7, 0, 'T'); block(7, 2, 3, 'U(θ)'); cz(7, 5, 6);
    box(8, 0, 'Ry'); cnot(8, 3, 1); box(8, 5, 'H'); box(8, 6, 'Z');
    box(9, 0, 'H'); box(9, 2, '√X'); block(9, 4, 5, 'Rzz(θ)');
    controlled(10, 0, 2, 'Rz'); box(10, 4, 'T'); box(10, 6, 'Y');
    box(11, 1, 'S'); block(11, 3, 6, 'QFT†');
    cnot(12, 0, 2); box(12, 3, 'Rz'); box(12, 4, 'H'); box(12, 6, 'T');
    box(13, 0, 'Ry'); swap(13, 1, 2); cz(13, 4, 6);
    box(14, 1, 'T'); box(14, 3, 'H'); block(14, 4, 6, 'e⁻ⁱᴴᵗ');
    box(15, 0, 'Rx'); cnot(15, 2, 3); controlled(15, 6, 5, 'Ry');
    box(16, 1, 'H'); cz(16, 4, 6); box(16, 3, 'S');

    const eqs =
      `<text class="eq" x="70" y="968">G<tspan class="idx" dy="5">μν</tspan><tspan dy="-5"> + Λg</tspan><tspan class="idx" dy="5">μν</tspan><tspan dy="-5"> = 8πG T</tspan><tspan class="idx" dy="5">μν</tspan></text>` +
      `<text class="eq" x="1530" y="968" text-anchor="end">ds² = −(1 − r<tspan class="idx" dy="5">s</tspan><tspan dy="-5">/r) c²dt² + (1 − r</tspan><tspan class="idx" dy="5">s</tspan><tspan dy="-5">/r)⁻¹dr² + r²dΩ²</tspan></text>`;

    const inner = `
      <defs><mask id="gate-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="#fff"/>${cuts}</mask></defs>
      <g class="wires" mask="url(#gate-cut)">${wires}</g>
      <g class="gates">${gates}</g>
      ${eqs}`;
    const svg = `<svg class="circuit-overlay" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${inner}</svg>`;
    return { svg, inner, VW, VH, X0, X1, wires: wireD, wireY: Array.from({ length: WIRES }, (_, i) => wy(i)), links,
             wiresSvg: wires, gatesSvg: gates, cutsSvg: cuts };
  }

  /* Pulses on the circuit (galactic theme). A soft glow travels slowly along a wire and
     lights up the circuit around it: a bright copy of the circuit sits in its own layer,
     revealed only inside moving radial "spotlights" (nothing is drawn on the background
     itself — only circuit lines light up). Gates glow because the light actually
     reaches them, so everything stays in sync. At two-qubit gates the glow can flow along the
     connector onto the entangled wire. One animation loop drives every glow. */
  function startPulses(info) {
    const NS = 'http://www.w3.org/2000/svg';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const { VW, VH, X0, X1 } = info, span = X1 - X0;

    const layer = document.createElementNS(NS, 'svg');
    layer.setAttribute('class', 'circuit-pulses');
    layer.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
    layer.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = `
      <defs>
        <radialGradient id="spot-grad"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <mask id="lit-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><rect width="${VW}" height="${VH}" fill="#fff"/>${info.cutsSvg}</mask>
        <mask id="spot-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}"><g class="spots"></g></mask>
      </defs>
      <g class="lit" mask="url(#spot-mask)">
        <g class="wires" mask="url(#lit-cut)">${info.wiresSvg}</g>
        <g class="gates">${info.gatesSvg}</g>
      </g>`;
    const litWires = layer.querySelector('.lit .wires'), litGates = layer.querySelector('.lit .gates'), litCut = layer.querySelector('#lit-cut');
    document.querySelector('.circuit-overlay').after(layer);
    const spotsG = layer.querySelector('.spots');

    // Parse a path "M x y L x y ..." into points with cumulative arc length
    const parse = d => {
      const nums = d.match(/-?\d+(\.\d+)?/g).map(Number), pts = [], cum = [0];
      for (let i = 0; i < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts, cum, L: cum[cum.length - 1] };
    };
    let wires = info.wires.map(parse);
    // point at arc length s along a parsed path
    const pointAt = (P, s) => {
      s = Math.max(0, Math.min(P.L, s));
      let lo = 0, hi = P.cum.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; P.cum[mid] < s ? (lo = mid) : (hi = mid); }
      const t = (s - P.cum[lo]) / ((P.cum[hi] - P.cum[lo]) || 1);
      return [P.pts[lo][0] + (P.pts[hi][0] - P.pts[lo][0]) * t, P.pts[lo][1] + (P.pts[hi][1] - P.pts[lo][1]) * t];
    };
    // arc length on a wire where it crosses unwarped x (wires are sampled evenly in x)
    const sAtX = (P, x) => {
      const f = (x - X0) / span * (P.pts.length - 1), i = Math.max(0, Math.min(P.pts.length - 2, Math.floor(f)));
      return P.cum[i] + (P.cum[i + 1] - P.cum[i]) * (f - i);
    };
    let links = info.links.map(lk => ({ ...lk, conn: lk.v ? parse(lk.v.d) : null }));

    const SPEED = 220;          // viewBox units per second (~8 s to cross the screen)
    const LINK_SPEED = 300;     // along connectors
    const RADIUS = 120;         // spotlight radius
    const MAX_ACTIVE = 3, BRANCH = 0.4;
    const glows = [];           // { path, s, end, speed, spot, w, depth, passed:Set }

    const mk = (parent, tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.appendChild(n); return n; };
    function spawn(path, s, end, speed, w, depth) {
      if (glows.length >= MAX_ACTIVE) return;
      const spot = mk(spotsG, 'circle', { r: RADIUS, fill: 'url(#spot-grad)' });
      glows.push({ path, s, end, speed, spot, w, depth, passed: new Set(), age: 0 });
    }
    const on = () => !document.hidden && !reduce.matches && root.getAttribute('data-theme') !== 'quantum';

    let last = 0;
    function frame(now) {
      const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
      for (let i = glows.length - 1; i >= 0; i--) {
        const g = glows[i];
        g.s += g.speed * dt; g.age += dt;
        const [x, y] = pointAt(g.path, g.s);
        // ease in at birth, ease out at the end of its path
        const fade = Math.min(1, g.age / 0.8, Math.max(0, (g.end - g.s) / 120));
        g.spot.setAttribute('cx', x.toFixed(1)); g.spot.setAttribute('cy', y.toFixed(1));
        g.spot.setAttribute('opacity', fade.toFixed(2));

        if (g.w != null) {
          // reaching a two-qubit gate: maybe flow along its connector onto the other wire
          links.forEach((lk, li) => {
            if (g.passed.has(li) || !lk.wires.includes(g.w)) return;
            const sl = sAtX(g.path, lk.x);
            if (g.s < sl) return;
            g.passed.add(li);
            if (g.depth >= 1 || Math.random() > BRANCH) return;
            const others = lk.wires.filter(o => o !== g.w);
            const o = others[Math.floor(Math.random() * others.length)];
            if (lk.conn) {
              // travel along the connector from wire g.w to wire o, then continue on o
              const { y0, y1 } = lk.v, n = lk.conn.pts.length - 1;
              const idx = yy => Math.max(0, Math.min(n, Math.round((yy - y0) / (y1 - y0) * n)));
              const a = lk.conn.cum[idx(info.wireY[g.w])], b = lk.conn.cum[idx(info.wireY[o])];
              const forward = b >= a;
              const sub = forward ? lk.conn : reversed(lk.conn);
              const sa = forward ? a : lk.conn.L - a, sb = forward ? b : lk.conn.L - b;
              spawn(sub, sa, sb, LINK_SPEED, null, g.depth + 1);
              const child = glows[glows.length - 1];
              if (child && child.path === sub) child.then = { w: o, x: lk.x, depth: g.depth + 1 };
            } else {
              const P = wires[o];
              spawn(P, sAtX(P, lk.x), P.L, SPEED, o, g.depth + 1);
            }
          });
        }

        if (g.s >= g.end) {
          g.spot.remove(); glows.splice(i, 1);
          if (g.then) { const P = wires[g.then.w]; spawn(P, sAtX(P, g.then.x), P.L, SPEED, g.then.w, g.then.depth); }
        }
      }
      requestAnimationFrame(frame);
    }
    const reversed = P => {
      const pts = P.pts.slice().reverse(), cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts, cum, L: cum[cum.length - 1] };
    };
    requestAnimationFrame(frame);

    (function schedule() {
      if (on() && glows.length === 0) { const w = Math.floor(Math.random() * wires.length); spawn(wires[w], 0, wires[w].L, SPEED, w, 0); }
      setTimeout(schedule, 4000 + Math.random() * 4000);
    })();

    // New geometry (gravity switching on/off): swap the lit copy and move glows onto new paths
    return {
      update(next) {
        litCut.innerHTML = `<rect width="${VW}" height="${VH}" fill="#fff"/>${next.cutsSvg}`;
        litWires.innerHTML = next.wiresSvg; litGates.innerHTML = next.gatesSvg;
        wires = next.wires.map(parse);
        links = next.links.map(lk => ({ ...lk, conn: lk.v ? parse(lk.v.d) : null }));
        glows.forEach(g => { if (g.w != null) { g.path = wires[g.w]; g.end = g.path.L; } });
      },
    };
  }

  /* The galactic circuit as a living system: gravity (lensing) is on where the planet is (the
     homepage) and off elsewhere; switching pages tweens it so the circuit bends or relaxes.
     The lensing displacement is linear in the strength, so every coordinate moves on a straight
     line between the flat and fully-lensed drawings. Both are built once; the tween only
     interpolates numbers in the existing elements' attributes (no rebuilding, no re-parsing). */
  function createCircuit(afterEl, lensed) {
    const FULL = 13000;
    const flat = buildCircuit({ strength: 0 }), full = buildCircuit({ strength: FULL });
    afterEl.insertAdjacentHTML('afterend', (lensed ? full : flat).svg);
    const overlay = document.querySelector('.circuit-overlay');
    const pulses = startPulses(lensed ? full : flat);
    const layer = document.querySelector('.circuit-pulses');

    // Pair every live element that has geometry with its flat/full attribute values
    const NUM = /-?\d+(?:\.\d+)?/g;
    const tokens = str => ({ parts: str.split(NUM), nums: (str.match(NUM) || []).map(Number) });
    const geometryOf = markup => {
      const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`, 'image/svg+xml').documentElement;
      return [...svg.querySelectorAll('[d], [transform]')];
    };
    const tracks = [];
    const pair = (liveRoot, flatMarkup, fullMarkup) => {
      const live = [...liveRoot.querySelectorAll('[d], [transform]')], A = geometryOf(flatMarkup), B = geometryOf(fullMarkup);
      live.forEach((el, i) => ['d', 'transform'].forEach(attr => {
        if (!el.hasAttribute(attr) || !A[i] || !B[i]) return;
        const a = tokens(A[i].getAttribute(attr)), b = tokens(B[i].getAttribute(attr));
        if (a.nums.length === b.nums.length) tracks.push({ el, attr, parts: a.parts, from: a.nums, to: b.nums });
      }));
    };
    pair(overlay, flat.inner, full.inner);
    pair(layer.querySelector('#lit-cut'), flat.cutsSvg, full.cutsSvg);
    pair(layer.querySelector('.lit .wires'), flat.wiresSvg, full.wiresSvg);
    pair(layer.querySelector('.lit .gates'), flat.gatesSvg, full.gatesSvg);

    let k = lensed ? 1 : 0, tween = 0;      // k = strength / FULL
    const paint = () => {
      for (const t of tracks) {
        let out = t.parts[0];
        for (let i = 0; i < t.from.length; i++) out += (t.from[i] + (t.to[i] - t.from[i]) * k).toFixed(1) + t.parts[i + 1];
        t.el.setAttribute(t.attr, out);
      }
    };
    return {
      setLensing(on, delay = 0) {
        const target = on ? 1 : 0;
        cancelAnimationFrame(tween);
        if (k === target) return;
        const done = () => pulses.update(target ? full : flat);   // glows follow the final geometry
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduce || root.getAttribute('data-theme') === 'quantum') { k = target; paint(); done(); return; }
        const from = k, t0 = performance.now() + delay, DUR = 1100;
        const step = now => {
          const t = Math.max(0, Math.min(1, (now - t0) / DUR));
          const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          k = from + (target - from) * e;
          if (now >= t0) paint();
          if (t < 1) tween = requestAnimationFrame(step); else done();
        };
        tween = requestAnimationFrame(step);
      },
    };
  }

  /* ===================== Quantum theme overlay: Feynman diagrams =====================
     Self-contained: buildFeynman() draws six static diagrams in standard notation, and
     startVacuum() (below) animates virtual pairs over them. To try a different quantum
     overlay, replace these and the calls in DOMContentLoaded; nothing else depends on them. */
  function buildFeynman() {
    const VW = 1600, VH = 1000;
    const f1 = n => n.toFixed(1);
    const nodes = [], edges = [];
    let lines = '';
    const node = (x, y) => { nodes.push({ x, y }); return nodes.length - 1; };
    const toD = pts => pts.map(([x, y], i) => (i ? 'L' : 'M') + f1(x) + ' ' + f1(y)).join('');
    const sample = (A, B, n = 24) => Array.from({ length: n + 1 }, (_, i) => [A.x + (B.x - A.x) * i / n, A.y + (B.y - A.y) * i / n]);
    // semicircle from A to B, bulging to the left (+1) or right (-1) of the direction A→B
    const arc = (A, B, side, n = 32) => {
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, R = Math.hypot(B.x - A.x, B.y - A.y) / 2;
      const ux = (B.x - A.x) / (2 * R), uy = (B.y - A.y) / (2 * R), nx = uy * side, ny = -ux * side;
      return Array.from({ length: n + 1 }, (_, i) => { const p = Math.PI * (1 - i / n); return [mx + R * (Math.cos(p) * ux + Math.sin(p) * nx), my + R * (Math.cos(p) * uy + Math.sin(p) * ny)]; });
    };
    // offset a centerline sideways: photons are sine waves, gluons are coiled springs
    const decorate = (pts, kind) => {
      let total = 0; const cum = [0];
      for (let i = 1; i < pts.length; i++) { total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(total); }
      const at = s => { let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
        const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, y = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t;
        const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy) || 1; return [x, y, dx / l, dy / l]; };
      const out = [], steps = Math.max(40, Math.round(total / 2.5));
      for (let k = 0; k <= steps; k++) {
        const s = total * k / steps;
        if (kind === 'photon') {
          const [x, y, ux, uy] = at(s), off = 6 * Math.sin(s / total * Math.PI * 2 * Math.round(total / 18));
          out.push([x - uy * off, y + ux * off]);
        } else {                       // gluon: loops = forward motion plus a circle
          const coils = Math.round(total / 16), th = s / total * Math.PI * 2 * coils, r = 7;
          const [x, y, ux, uy] = at(Math.max(0, Math.min(total, s + r * 0.9 * Math.sin(th))));
          const off = r * (1 - Math.cos(th));
          out.push([x - uy * off, y + ux * off]);
        }
      }
      return out;
    };
    const arrow = (pts, reverse) => {   // chevron at the middle of a fermion line
      const i = Math.floor(pts.length / 2), [x, y] = pts[i], [px, py] = pts[i - 1];
      let a = Math.atan2(y - py, x - px) * 180 / Math.PI; if (reverse) a += 180;
      lines += `<path class="solid" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})" d="M5 0L-4 -4.5L-4 4.5Z"/>`;
    };
    // kinds: f (fermion), af (antifermion), photon, gluon, higgs; shape: straight or an arc side
    const edge = (a, b, kind, arcSide) => {
      const A = nodes[a], B = nodes[b];
      const center = arcSide ? arc(A, B, arcSide) : sample(A, B);
      if (kind === 'photon' || kind === 'gluon') lines += `<path d="${toD(decorate(center, kind))}"/>`;
      else lines += `<path${kind === 'higgs' ? ' class="dash"' : ''} d="${toD(center)}"/>`;
      if (kind === 'f' || kind === 'af') arrow(center, kind === 'af');
      edges.push({ from: a, to: b, d: toD(center) });
    };
    const vertex = n => { lines += `<circle class="solid" cx="${f1(nodes[n].x)}" cy="${f1(nodes[n].y)}" r="3.5"/>`; };

    // 1. e⁻e⁺ → γ* → μ⁻μ⁺ (s-channel annihilation)
    { const cx = 330, cy = 400, v1 = node(cx - 60, cy), v2 = node(cx + 60, cy);
      edge(node(cx - 175, cy - 85), v1, 'f'); edge(node(cx - 175, cy + 85), v1, 'af');
      edge(v1, v2, 'photon'); edge(v2, node(cx + 175, cy - 85), 'f'); edge(v2, node(cx + 175, cy + 85), 'af'); vertex(v1); vertex(v2); }
    // 2. Møller scattering e⁻e⁻ → e⁻e⁻ (t-channel photon)
    { const cx = 1270, cy = 400, v1 = node(cx, cy - 60), v2 = node(cx, cy + 60);
      edge(node(cx - 165, cy - 90), v1, 'f'); edge(v1, node(cx + 165, cy - 90), 'f');
      edge(node(cx - 165, cy + 90), v2, 'f'); edge(v2, node(cx + 165, cy + 90), 'f');
      edge(v1, v2, 'photon'); vertex(v1); vertex(v2); }
    // 3. Vacuum polarization: photon with a fermion loop
    { const cx = 330, cy = 760, v1 = node(cx - 55, cy), v2 = node(cx + 55, cy);
      edge(node(cx - 195, cy), v1, 'photon'); edge(v1, v2, 'f', 1); edge(v1, v2, 'af', -1);
      edge(v2, node(cx + 195, cy), 'photon'); vertex(v1); vertex(v2); }
    // 4. Quark–quark scattering by gluon exchange
    { const cx = 1270, cy = 760, v1 = node(cx, cy - 60), v2 = node(cx, cy + 60);
      edge(node(cx - 165, cy - 90), v1, 'f'); edge(v1, node(cx + 165, cy - 90), 'f');
      edge(node(cx - 165, cy + 90), v2, 'f'); edge(v2, node(cx + 165, cy + 90), 'f');
      edge(v1, v2, 'gluon'); vertex(v1); vertex(v2); }
    // 5. Electron self-energy: a photon emitted and reabsorbed
    { const cx = 800, cy = 150, v1 = node(cx - 70, cy), v2 = node(cx + 70, cy);
      edge(node(cx - 175, cy), v1, 'f'); edge(v1, v2, 'f'); edge(v1, v2, 'photon', 1);
      edge(v2, node(cx + 175, cy), 'f'); vertex(v1); vertex(v2); }
    // 6. Higgs → γγ through a fermion triangle loop
    { const cx = 800, cy = 870, v1 = node(cx - 70, cy), v2 = node(cx + 40, cy - 55), v3 = node(cx + 40, cy + 55);
      edge(node(cx - 210, cy), v1, 'higgs'); edge(v1, v2, 'f'); edge(v1, v3, 'af'); edge(v2, v3, 'f');
      edge(v2, node(cx + 185, cy - 100), 'photon'); edge(v3, node(cx + 185, cy + 100), 'photon');
      vertex(v1); vertex(v2); vertex(v3); }

    const eqs =
      `<text class="eq" x="70" y="985">ℒ = ψ̄(iγ<tspan class="idx" dy="-9">μ</tspan><tspan dy="9">D</tspan><tspan class="idx" dy="5">μ</tspan><tspan dy="-5"> − m)ψ − ¼F</tspan><tspan class="idx" dy="5">μν</tspan><tspan dy="-5">F</tspan><tspan class="idx" dy="-9">μν</tspan></text>` +
      `<text class="eq" x="1530" y="985" text-anchor="end">S = T exp(−i ∫ d⁴x ℋ<tspan class="idx" dy="5">I</tspan><tspan dy="-5">)</tspan></text>`;
    const svg = `<svg class="feyn-overlay" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g class="lines">${lines}</g>
      ${eqs}
    </svg>`;
    return { svg, VW, VH, nodes, edges, linesSvg: lines };
  }

  /* Vacuum fluctuations (quantum theme): virtual particle–antiparticle pairs pop out of the
     vacuum, wander apart a little, then meet again and annihilate — vacuum to vacuum. Their
     two paths close into a loop, like a vacuum-bubble diagram. Drawn on one canvas; the loop
     only runs while the quantum theme is active and the tab is visible. */
  function startVacuum() {
    const canvas = document.createElement('canvas');
    canvas.className = 'vacuum';
    canvas.setAttribute('aria-hidden', 'true');
    document.querySelector('.feyn-overlay').after(canvas);
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let W = 0, H = 0, dpr = 1, colors = { p: '#ffe7a8', a: '#ff7a1a' };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    };
    const readColors = () => {
      const cs = getComputedStyle(root);
      colors = { p: cs.getPropertyValue('--flow').trim() || '#ffe7a8', a: cs.getPropertyValue('--accent-2').trim() || '#ff7a1a' };
    };
    resize(); window.addEventListener('resize', resize);

    const MAX_PAIRS = 5, TRAIL = 0.5;    // trail length as a fraction of the pair's life
    const pairs = [];
    const rnd = (a, b) => a + Math.random() * (b - a);
    // chaotic motion = fast smooth wiggles + a random zig-zag with sharp kinks (virtual = jittery)
    const wiggle = () => Array.from({ length: 5 }, () => ({ ax: rnd(-6, 6), ay: rnd(-6, 6), f: rnd(1.5, 6.5), ph: rnd(0, 6.283) }));
    const KNOTS = 7;
    const zigzag = () => Array.from({ length: KNOTS + 1 }, () => [rnd(-10, 10), rnd(-10, 10)]);
    function spawn(now) {
      const x = rnd(0.04, 0.96) * W, y = rnd(0.08, 0.95) * H, ang = rnd(0, 6.283), drift = rnd(3, 15);
      pairs.push({
        born: now, life: rnd(1.0, 2.0) * 1000,
        p0: [x, y], p1: [x + Math.cos(ang) * drift, y + Math.sin(ang) * drift],
        sep: rnd(12, 35), axis: rnd(0, 6.283),          // how far apart they wander, and along which direction
        w: [wiggle(), wiggle()], z: [zigzag(), zigzag()], end: 0,
      });
    }
    // position of particle k (0) or antiparticle (1) at life fraction t ∈ [0, 1]
    function pos(P, k, t) {
      const s = Math.sin(Math.PI * t), sign = k ? -1 : 1;
      let x = P.p0[0] + (P.p1[0] - P.p0[0]) * t + Math.cos(P.axis) * P.sep * s * sign;
      let y = P.p0[1] + (P.p1[1] - P.p0[1]) * t + Math.sin(P.axis) * P.sep * s * sign;
      for (const c of P.w[k]) { const v = Math.sin(6.283 * c.f * t + c.ph) * s; x += c.ax * v; y += c.ay * v; }
      const kf = t * KNOTS, ki = Math.min(KNOTS - 1, Math.floor(kf)), kt = kf - ki, Z = P.z[k];
      x += (Z[ki][0] + (Z[ki + 1][0] - Z[ki][0]) * kt) * s;
      y += (Z[ki][1] + (Z[ki + 1][1] - Z[ki][1]) * kt) * s;
      return [x, y];
    }
    function glow(x, y, r, color, alpha) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color); g.addColorStop(1, 'transparent');
      ctx.globalAlpha = alpha; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    let raf = 0, nextSpawn = 0;
    const active = () => !document.hidden && !reduce.matches && root.getAttribute('data-theme') === 'quantum';
    function frame(now) {
      raf = 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!active()) { pairs.length = 0; return; }       // stop entirely when not needed
      if (now > nextSpawn && pairs.length < MAX_PAIRS) { spawn(now); nextSpawn = now + rnd(700, 1600); }

      for (let i = pairs.length - 1; i >= 0; i--) {
        const P = pairs[i], t = (now - P.born) / P.life;
        if (t >= 1) {
          // annihilation: a brief soft glow where they meet, then back to vacuum
          const e = (now - P.born - P.life) / 320;
          if (e >= 1) { pairs.splice(i, 1); continue; }
          glow(P.p1[0], P.p1[1], 11, colors.p, 0.6 * (1 - e));
          continue;
        }
        if (t < 0.12) glow(P.p0[0], P.p0[1], 8, colors.p, 0.5 * (1 - t / 0.12));    // creation
        for (let k = 0; k < 2; k++) {
          const color = k ? colors.a : colors.p, t0 = Math.max(0, t - TRAIL), n = 28;
          ctx.strokeStyle = color; ctx.lineWidth = 1.25; ctx.lineCap = 'round';
          let [px, py] = pos(P, k, t0);
          for (let j = 1; j <= n; j++) {
            const [x, y] = pos(P, k, t0 + (t - t0) * j / n);
            ctx.globalAlpha = 0.6 * j / n;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
            px = x; py = y;
          }
          glow(px, py, 7, color, 0.6);
          ctx.globalAlpha = 0.95; ctx.fillStyle = color;
          ctx.beginPath(); ctx.arc(px, py, 2.1, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    const start = () => { if (!raf && active()) { readColors(); raf = requestAnimationFrame(frame); } };
    new MutationObserver(start).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('visibilitychange', start);
    start();
  }

  /* ============================== Page setup ==============================
     The background (nebula, overlays, their animations) and the header are set up once.
     Everything inside <main> and the page footer is "page content": initPage() wires it up,
     and the router below swaps it in place when moving between sections. */
  let circuit = null, heroUnmount = null;

  function setupBackground() {
    if (document.querySelector('.nebula')) return;
    const neb = document.createElement('div');
    neb.className = 'nebula';
    neb.setAttribute('aria-hidden', 'true');
    neb.innerHTML = '<span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span><span class="blob b4"></span><span class="blob b5"></span>';
    document.body.prepend(neb);
    root.classList.add('has-nebula');
    circuit = createCircuit(neb, !!document.querySelector('.stage'));   // gravity only where the planet is
    // quantum theme overlay (swap these lines to try a different one later)
    const feyn = buildFeynman();
    document.querySelector('.circuit-pulses').insertAdjacentHTML('afterend', feyn.svg);
    startVacuum();
  }

  function setupHeader() {
    // Theme switch: galactic | quantum (initial theme is set inline in <head> to avoid a flash)
    const themeBtns = document.querySelectorAll('[data-theme-set]');
    const syncTheme = () => {
      const current = root.getAttribute('data-theme');
      themeBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === current)));
    };
    syncTheme();
    themeBtns.forEach(b => b.addEventListener('click', () => {
      root.setAttribute('data-theme', b.dataset.themeSet);
      store.set('theme', b.dataset.themeSet);
      syncTheme();
    }));

    // Mobile menu
    const header = document.querySelector('.site-header');
    const menuBtn = document.querySelector('.menu-btn');
    if (header && menuBtn) {
      const setMenu = open => {
        header.classList.toggle('menu-open', open);
        menuBtn.setAttribute('aria-expanded', String(open));
      };
      menuBtn.addEventListener('click', () => setMenu(!header.classList.contains('menu-open')));
      document.addEventListener('click', e => { if (!header.contains(e.target)) setMenu(false); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
      header.querySelectorAll('.nav-link').forEach(a => a.addEventListener('click', () => setMenu(false)));
    }

    // "/" jumps to the search box, on pages that have one
    document.addEventListener('keydown', e => {
      const search = document.getElementById('search');
      const typing = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable;
      if (search && e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); search.focus(); }
    });
  }

  function initPage() {
    // Footer year
    document.querySelectorAll('[data-year]').forEach(el => (el.textContent = new Date().getFullYear()));

    // Homepage hero animation (planet / wavefunction)
    const canvas = document.getElementById('hero-canvas');
    if (canvas && window.HeroCanvas) heroUnmount = window.HeroCanvas.mount(canvas);

    // Hover previews: videos that play only while their entry is hovered or focused
    document.querySelectorAll('video[data-hover-play]').forEach(video => {
      const host = video.closest('li') || video.parentElement;
      const play = () => { video.play().catch(() => {}); };
      const pause = () => { video.pause(); };
      host.addEventListener('mouseenter', play);
      host.addEventListener('mouseleave', pause);
      host.addEventListener('focusin', play);
      host.addEventListener('focusout', pause);
    });

    // Figure videos that play (muted, looping) only while on screen
    if ('IntersectionObserver' in window) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const io = new IntersectionObserver(entries => entries.forEach(e => {
        const v = e.target;
        if (e.isIntersecting && !reduce && !v.closest('[hidden]')) v.play().catch(() => {});
        else v.pause();
      }), { threshold: 0.35 });
      document.querySelectorAll('video[data-autoplay-visible]').forEach(v => io.observe(v));
    }

    // Copy-to-clipboard buttons
    document.querySelectorAll('[data-copy]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const src = document.getElementById(btn.dataset.copy);
        if (!src) return;
        const label = btn.textContent;
        try {
          await navigator.clipboard.writeText(src.textContent);
          btn.textContent = 'Copied';
        } catch {
          btn.textContent = 'Press ⌘C';
          const range = document.createRange(); range.selectNodeContents(src);
          const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
        }
        setTimeout(() => (btn.textContent = label), 1600);
      });
    });

    // Search + tag filters (projects page)
    const list = document.querySelector('[data-filter-list]');
    if (list) {
      const items = Array.from(list.querySelectorAll(':scope > [data-tags]'));
      const search = document.getElementById('search');
      const buttons = Array.from(document.querySelectorAll('.filter-btn[data-tag]'));
      const clearBtn = document.getElementById('clearFilters');
      const count = document.getElementById('resultCount');
      const empty = document.getElementById('empty');
      const active = new Set();

      // Lower-case and strip accents so "ansatze" finds "ansätze"
      const norm = str => str.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const index = new Map(items.map(el => [el, {
        tags: (el.dataset.tags || '').split(/\s+/).filter(Boolean),
        text: norm(el.textContent + ' ' + (el.dataset.keywords || '')),
      }]));

      const syncUrl = () => {
        const url = new URL(location.href);
        const q = search.value.trim();
        q ? url.searchParams.set('q', q) : url.searchParams.delete('q');
        active.size ? url.searchParams.set('tags', [...active].join(',')) : url.searchParams.delete('tags');
        history.replaceState(history.state, '', url);
      };

      const apply = () => {
        const words = norm(search.value).split(/\s+/).filter(Boolean);
        let shown = 0;
        items.forEach(el => {
          const { tags, text } = index.get(el);
          const ok = words.every(w => text.includes(w)) &&
                     (active.size === 0 || tags.some(t => active.has(t)));
          el.hidden = !ok;
          if (!ok) el.querySelectorAll('video').forEach(v => v.pause());
          if (ok) shown++;
        });
        buttons.forEach(b => b.setAttribute('aria-pressed', String(active.has(b.dataset.tag))));
        const filtering = active.size > 0 || words.length > 0;
        if (clearBtn) clearBtn.hidden = !filtering;
        if (empty) empty.hidden = shown !== 0;
        if (count) count.textContent = filtering ? `${shown} of ${items.length} projects` : `${items.length} projects`;
        syncUrl();
      };

      // Restore state from the URL (e.g. projects.html?tags=quantum)
      const params = new URLSearchParams(location.search);
      search.value = params.get('q') || '';
      (params.get('tags') || '').split(',').forEach(t => {
        if (buttons.some(b => b.dataset.tag === t)) active.add(t);
      });

      search.addEventListener('input', apply);
      search.addEventListener('keydown', e => {
        if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = ''; apply(); }
      });
      buttons.forEach(b => b.addEventListener('click', () => {
        active.has(b.dataset.tag) ? active.delete(b.dataset.tag) : active.add(b.dataset.tag);
        apply();
      }));
      clearBtn?.addEventListener('click', () => {
        active.clear(); search.value = ''; apply(); search.focus();
      });

      apply();
    }
  }

  function teardownPage() {
    if (heroUnmount) { heroUnmount(); heroUnmount = null; }
    document.querySelectorAll('main video').forEach(v => v.pause());
  }

  /* ============================== Router ==============================
     Moving between sections never reloads the page: internal links are intercepted, the
     target page is fetched (pre-fetched on hover), and only <main> + the page footer are
     swapped with a short fade/slide. The background keeps running throughout. Any failure
     falls back to a normal page load. */
  function setupRouter() {
    if (!window.fetch || !window.DOMParser || !history.pushState) return;
    const cache = new Map();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pageKey = u => u.pathname + u.search;
    const fetchPage = key => {
      if (!cache.has(key)) {
        const p = fetch(key, { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
        p.catch(() => cache.delete(key));
        cache.set(key, p);
      }
      return cache.get(key);
    };
    const internal = a => {
      if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return false;
      return /(\.html|\/)$/.test(a.pathname);
    };
    let navigating = 0;

    document.addEventListener('mouseover', e => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (internal(a) && pageKey(a) !== pageKey(location)) fetchPage(pageKey(a));
    }, { passive: true });

    document.addEventListener('click', e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest('a[href]');
      if (!internal(a)) return;
      if (pageKey(a) === pageKey(location)) {          // same page: let in-page #anchors work normally
        if (!a.hash) e.preventDefault();
        return;
      }
      e.preventDefault();
      go(a.href, true);
    });

    window.addEventListener('popstate', () => go(location.href, false));
    history.replaceState({ y: scrollY }, '');

    async function go(href, push) {
      const url = new URL(href, location.href), ticket = ++navigating;
      let doc;
      try {
        doc = new DOMParser().parseFromString(await fetchPage(pageKey(url)), 'text/html');
        if (!doc.querySelector('main#main')) throw new Error('no main');
      } catch { location.href = url.href; return; }
      if (ticket !== navigating) return;               // a newer navigation took over

      if (push) {
        history.replaceState({ ...(history.state || {}), y: scrollY }, '');
        history.pushState({ y: 0 }, '', url.href);
      }

      const oldMain = document.querySelector('main#main');
      const oldFooter = document.querySelector('body > footer.site-footer');
      const outgoing = [oldMain, oldFooter].filter(Boolean);
      const motion = !reduce.matches;
      await Promise.all(outgoing.map(el => el.animate(
        [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: motion ? 'translateY(-8px)' : 'none' }],
        { duration: motion ? 170 : 80, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished.catch(() => {})));
      if (ticket !== navigating) return;

      teardownPage();
      const newMain = document.adoptNode(doc.querySelector('main#main'));
      const newFooter = doc.querySelector('body > footer.site-footer');
      newMain.style.opacity = '0';                       // stays invisible until layout has settled
      if (newFooter) newFooter.style.opacity = '0';
      oldMain.replaceWith(newMain);
      if (oldFooter) oldFooter.remove();
      if (newFooter) newMain.after(document.adoptNode(newFooter));

      // page-level details: title, description, section number, active nav link
      document.title = doc.title;
      const desc = doc.querySelector('meta[name="description"]');
      if (desc) document.querySelector('meta[name="description"]')?.setAttribute('content', desc.getAttribute('content'));
      document.body.setAttribute('style', doc.body.getAttribute('style') || '');
      document.querySelectorAll('.site-header a[href]').forEach(a => {
        const inPage = (a.getAttribute('href') || '').startsWith('#');   // e.g. "#contact" is not a page
        if (!inPage && internal(a) && a.pathname === url.pathname) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });

      // scroll: to a #target, to the remembered position on back/forward, or to the top
      const target = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (target) target.scrollIntoView();
      else window.scrollTo(0, push ? 0 : (history.state && history.state.y) || 0);

      initPage();
      if (circuit) circuit.setLensing(!!document.querySelector('.stage'), motion ? 340 : 0);  // after the slide-in
      newMain.setAttribute('tabindex', '-1');
      newMain.focus({ preventScroll: true });

      // wait two frames (layout + first paint at opacity 0), then flow in from below — same
      // direction the old content left in, so the motion never reverses
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (ticket !== navigating) return;
      const incoming = [newMain, newFooter].filter(Boolean);
      incoming.forEach(el => {
        el.style.opacity = '';
        el.animate(
          [{ opacity: 0, transform: motion ? 'translateY(12px)' : 'none' }, { opacity: 1, transform: 'none' }],
          { duration: motion ? 380 : 80, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupBackground();
    setupHeader();
    initPage();
    setupRouter();
  });
})();
