/* Homepage hero canvas. One canvas, two scenes chosen by the color theme:
     galactic → a ringed planet whose ring particles obey Kepler's third law (ω ∝ r^-3/2)
     quantum  → |ψ(x,y,t)|² of a particle in a 2D box, drawn as a ridgeline surface.
                Hovering probes it (a wave packet forms and interferes under the pointer);
                clicking measures it (ψ collapses to a spike that then disperses). */
(function () {
  /* mount(canvas) starts the hero animation on a canvas and returns an unmount function.
     The page router (app.js) mounts it whenever the homepage content is on screen. */
  function mount(canvas) {
    if (!canvas || !canvas.getContext) return () => {};
    const ctx = canvas.getContext('2d');
    const caption = document.getElementById('hero-caption');
    const hint = document.getElementById('hero-hint');
    const statsEl = document.getElementById('hero-stats');
    const root = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    let W = 0, H = 0, dpr = 1;
    let CX = 0, CY = 0, S = 0; // figure center and size inside the (possibly full-bleed) canvas
    let FW = 0, wide = false;    // free width between the text columns on the homepage stage
    let colors = {};
    let scene = null;
    let running = false, visible = true, last = 0, raf = 0, clock = 0;

    // Deterministic PRNG so compositions are identical on every load
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

    // Fallbacks in case the stylesheet's variables aren't available yet. Safari can run this
    // script before site.css applies, and an empty color string makes canvas calls throw.
    const FALLBACK = {
      galactic: { a1: '#c084fc', a2: '#60a5fa', a3: '#f472b6', text: '#eeecff', fill: '#0b0922', star: 'rgba(235,230,255,0.85)' },
      quantum:  { a1: '#fbbf24', a2: '#ff7a1a', a3: '#ffe08a', text: '#f5f3ef', fill: '#0b0805', star: 'rgba(255,226,160,0.7)' },
    };
    const VARS = { a1: '--accent', a2: '--accent-2', a3: '--accent-3', text: '--text', fill: '--planet', star: '--star' };
    let colorsReady = false;
    function readColors() {
      const cs = getComputedStyle(root);
      const fb = FALLBACK[root.getAttribute('data-theme') === 'quantum' ? 'quantum' : 'galactic'];
      colorsReady = true;
      colors = {};
      for (const [key, name] of Object.entries(VARS)) {
        const value = cs.getPropertyValue(name).trim();
        if (!value) colorsReady = false;
        colors[key] = value || fb[key];
      }
    }

    /* ======================= Galactic: ringed planet ======================= */
    const orbit = (() => {
      const base = { tilt: -0.40, k: 0.30 };
      const view = { ...base }, target = { ...base };
      const bands = [
        { r0: 1.32, r1: 1.52, n: 90,  a: 0.55 },  // C ring (faint)
        { r0: 1.55, r1: 1.93, n: 230, a: 0.95 },  // B ring (bright)
        { r0: 2.00, r1: 2.24, n: 150, a: 0.75 },  // A ring, past the Cassini division
      ];
      // Each ring particle: Keplerian orbit (r, θ) plus a damped-spring offset (ox, oy)
      // that gravitational perturbers (cursor, launched moons) can push around.
      const particles = [];
      bands.forEach(b => {
        for (let i = 0; i < b.n; i++) {
          const r = b.r0 + (b.r1 - b.r0) * Math.sqrt(rand());
          particles.push({ r, th: rand() * Math.PI * 2, a: b.a * (0.45 + 0.55 * rand()), s: 0.6 + rand() * 0.9, ox: 0, oy: 0, vx: 0, vy: 0 });
        }
      });
      const moon = { r: 2.8, th: 2.2 };
      const stars = Array.from({ length: 46 }, () => ({ x: rand(), y: rand(), s: rand() * 1.1 + 0.3, p: rand() * 6.28 }));
      const OMEGA = 0.55;     // ring angular speed at r = 1 (rad/s)
      const SPIN = 0.22;      // planet rotation (rad/s)
      const GM = 6;           // gravity for launched moons (planet radii³/s²)
      const MAX_MOONS = 8, TRAIL = 90;
      let R = 0, spin = 0;
      const tally = { impacts: 0, escaped: 0 };

      const moons = [];       // launched bodies: { x, y, vx, vy, trail[], color, fade }
      const bursts = [];      // impact effects: { x, y, t, debris[] } in screen space
      const cursor = { x: 0, y: 0, on: false };
      let drag = null;        // { x0, y0, x1, y1, sx, sy, id }

      // ---- coordinates: ring plane (planet radii) <-> screen
      const toScreen = (x, y) => {
        const px = x * R, py = y * view.k * R;
        const c = Math.cos(view.tilt), s = Math.sin(view.tilt);
        return [CX + px * c - py * s, CY + px * s + py * c];
      };
      const toPlane = (sx, sy) => {
        const dx = sx - CX, dy = sy - CY;
        const c = Math.cos(view.tilt), s = Math.sin(view.tilt);
        return [(dx * c + dy * s) / R, (-dx * s + dy * c) / (view.k * R)];
      };
      // Hidden if behind the planet (far side of the ring plane, inside the disc)
      const hidden = (x, y) => {
        if (y >= 0) return false;
        const [sx, sy] = toScreen(x, y), dx = sx - CX, dy = sy - CY;
        return dx * dx + dy * dy < R * R;
      };

      // ---- gravity for launched moons
      function accel(x, y) {
        const r2 = x * x + y * y, r = Math.sqrt(r2), f = -GM / (r2 * r);
        return [f * x, f * y];
      }
      function integrate(b, dt) {
        // semi-implicit Euler with substeps: stable enough for eccentric orbits
        const n = 6, h = dt / n;
        for (let i = 0; i < n; i++) {
          const [ax, ay] = accel(b.x, b.y);
          b.vx += ax * h; b.vy += ay * h;
          b.x += b.vx * h; b.y += b.vy * h;
          if (b.x * b.x + b.y * b.y < 1) return 'impact';
        }
        return Math.hypot(b.x, b.y) > 7 ? 'escape' : null;
      }
      function predict(x, y, vx, vy) {
        const b = { x, y, vx, vy }, pts = [];
        for (let i = 0; i < 360; i++) {
          const res = integrate(b, 1 / 30);
          pts.push([b.x, b.y]);
          if (res) break;
        }
        return pts;
      }
      function launch(x, y, vx, vy) {
        if (moons.length >= MAX_MOONS) moons.shift();
        const palette = [colors.a3, colors.a1, colors.a2];
        moons.push({ x, y, vx, vy, trail: [], color: palette[moons.length % 3], fade: 1, escaping: false });
      }
      function impact(b) {
        const [sx, sy] = toScreen(b.x, b.y);
        bursts.push({ x: sx, y: sy, t: 0, color: b.color,
          debris: Array.from({ length: 16 }, () => { const a = rand() * 6.283, v = 20 + rand() * 60; return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20 }; }) });
      }

      // Flick velocity from the drag, capped so most throws stay bound
      function throwVelocity(d) {
        let vx = (d.x1 - d.x0) * 1.5, vy = (d.y1 - d.y0) * 1.5;
        const v = Math.hypot(vx, vy), cap = 2.5;
        if (v > cap) { vx *= cap / v; vy *= cap / v; }
        return [vx, vy];
      }

      // ---- ring perturbations: perturbers pull nearby particles, springs pull them home
      const SPRING = 28, DAMP = 3.2;
      function perturb(dt) {
        const sources = [];
        if (cursor.on && !drag) sources.push([cursor.x, cursor.y, 13, 0.45]);
        for (const m of moons) sources.push([m.x, m.y, 8, 0.32]);
        for (const p of particles) {
          const bx = p.r * Math.cos(p.th), by = p.r * Math.sin(p.th);
          let fx = -SPRING * p.ox - DAMP * p.vx, fy = -SPRING * p.oy - DAMP * p.vy;
          for (const [sx, sy, A, sig] of sources) {
            const dx = sx - bx - p.ox, dy = sy - by - p.oy, d2 = dx * dx + dy * dy;
            if (d2 > 1.6) continue;
            const d = Math.sqrt(d2) + 1e-3, g = A * Math.exp(-d2 / (sig * sig)) / d;
            fx += g * dx; fy += g * dy;
          }
          p.vx += fx * dt; p.vy += fy * dt;
          p.ox += p.vx * dt; p.oy += p.vy * dt;
        }
      }

      // ---- drawing
      function ringArc(r, front, alpha, width, dash) {
        ctx.save();
        ctx.translate(CX, CY); ctx.rotate(view.tilt);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * R, r * R * view.k, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
        ctx.globalAlpha = alpha; ctx.strokeStyle = colors.a2; ctx.lineWidth = width;
        if (dash) ctx.setLineDash(dash);
        ctx.stroke(); ctx.restore();
      }
      function drawParticles(front) {
        ctx.fillStyle = colors.a2;
        for (const p of particles) {
          const x = p.r * Math.cos(p.th) + p.ox, y = p.r * Math.sin(p.th) + p.oy;
          if ((y > 0) !== front || hidden(x, y)) continue;
          const [sx, sy] = toScreen(x, y);
          const excite = Math.min(1, Math.hypot(p.vx, p.vy) * 1.5);
          ctx.globalAlpha = Math.min(1, p.a + excite * 0.5);
          const s = p.s + excite * 0.8;
          ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
        }
        ctx.globalAlpha = 1;
      }
      function drawPlanet() {
        const cx = CX, cy = CY;
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fillStyle = colors.fill; ctx.fill();
        const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.1, cx, cy, R);
        g.addColorStop(0, colors.a1); g.addColorStop(1, 'transparent');
        ctx.globalAlpha = 0.16; ctx.fillStyle = g; ctx.fill(); ctx.globalAlpha = 1;
        ctx.clip();
        ctx.translate(cx, cy); ctx.rotate(view.tilt);
        ctx.strokeStyle = colors.a1;
        const k = view.k, cosI = Math.sqrt(1 - k * k);
        // latitude bands (front halves)
        [-0.95, -0.7, -0.45, -0.2, 0.05, 0.3, 0.55, 0.8].forEach((lat, i) => {
          const rx = Math.cos(lat) * R;
          ctx.beginPath(); ctx.ellipse(0, -Math.sin(lat) * R * cosI, rx, rx * k, 0, 0, Math.PI);
          ctx.globalAlpha = 0.22 + (i % 3 === 1 ? 0.18 : 0); ctx.lineWidth = i % 3 === 1 ? 1.4 : 0.8; ctx.stroke();
        });
        // rotating meridians: only the hemisphere facing us is drawn
        ctx.lineWidth = 0.8;
        for (let m = 0; m < 6; m++) {
          const lon = spin + m * Math.PI / 3, cl = Math.cos(lon), sl = Math.sin(lon);
          ctx.beginPath();
          let pen = false;
          for (let i = 0; i <= 28; i++) {
            const lat = -Math.PI / 2 + (i / 28) * Math.PI, cp = Math.cos(lat), sp = Math.sin(lat);
            const depth = cp * sl * cosI + sp * k;
            if (depth <= 0) { pen = false; continue; }
            const x = R * cp * cl, y = -R * sp * cosI + R * cp * sl * k;
            pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true;
          }
          ctx.globalAlpha = 0.14; ctx.stroke();
        }
        ctx.restore();
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.strokeStyle = colors.a1; ctx.globalAlpha = 0.9; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1;
      }
      function drawMoon() {
        const x = moon.r * Math.cos(moon.th), y = moon.r * Math.sin(moon.th);
        if (hidden(x, y)) return;
        const [sx, sy] = toScreen(x, y);
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(2.5, R * 0.06), 0, Math.PI * 2);
        ctx.fillStyle = colors.a3; ctx.globalAlpha = 0.95; ctx.fill(); ctx.globalAlpha = 1;
      }
      // 1 well inside the canvas, easing to 0 at its edges, so bodies fade out instead of being clipped
      function edgeFade(sx, sy) {
        const m = S * 0.22;
        const d = Math.min(sx, sy, W - sx, H - sy);
        return smooth(0, m, d);
      }
      function drawMoons(front) {
        for (const m of moons) {
          ctx.fillStyle = m.color;
          const n = m.trail.length;
          for (let i = 0; i < n; i++) {
            const [x, y] = m.trail[i];
            if ((y > 0) !== front || hidden(x, y)) continue;
            const [sx, sy] = toScreen(x, y);
            const a = (i / n) * 0.7 * m.fade * edgeFade(sx, sy);
            if (a < 0.01) continue;
            ctx.globalAlpha = a;
            ctx.fillRect(sx - 0.8, sy - 0.8, 1.6, 1.6);
          }
          if ((m.y > 0) === front && !hidden(m.x, m.y)) {
            const [sx, sy] = toScreen(m.x, m.y);
            const a = m.fade * edgeFade(sx, sy);
            ctx.globalAlpha = 0.25 * a;
            ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = a;
            ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }
      function drawBursts(dt) {
        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i]; b.t += dt;
          if (b.t > 1.2) { bursts.splice(i, 1); continue; }
          const f = 1 - b.t / 1.2;
          ctx.strokeStyle = b.color; ctx.fillStyle = b.color;
          ctx.globalAlpha = f; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.ellipse(b.x, b.y, 4 + b.t * 50, (4 + b.t * 50) * 0.5, view.tilt, 0, Math.PI * 2); ctx.stroke();
          for (const d of b.debris) ctx.fillRect(b.x + d.vx * b.t - 1, b.y + (d.vy + 60 * b.t) * b.t - 1, 2, 2);
        }
        ctx.globalAlpha = 1;
      }
      function drawAim() {
        if (!drag) return;
        const [x0, y0] = [drag.x0, drag.y0];
        const [vx, vy] = throwVelocity(drag);
        const pts = predict(x0, y0, vx, vy);
        ctx.fillStyle = colors.a3;
        pts.forEach(([x, y], i) => {
          if (i % 2) return;
          const [sx, sy] = toScreen(x, y);
          ctx.globalAlpha = (0.15 + 0.75 * (1 - i / pts.length)) * edgeFade(sx, sy);
          ctx.beginPath(); ctx.arc(sx, sy, 1.4, 0, Math.PI * 2); ctx.fill();
        });
        const [ax, ay] = toScreen(x0, y0), [bx, by] = toScreen(drag.x1, drag.y1);
        ctx.globalAlpha = 0.8; ctx.strokeStyle = colors.a3; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(ax, ay, 4, 0, Math.PI * 2); ctx.fillStyle = colors.a3; ctx.fill();
        ctx.globalAlpha = 1;
      }
      let wellA = 0;
      function drawWell() {
        wellA += ((cursor.on && !drag ? 1 : 0) - wellA) * 0.12;
        if (wellA < 0.02) return;
        const [sx, sy] = toScreen(cursor.x, cursor.y);
        ctx.save();
        ctx.translate(sx, sy); ctx.rotate(view.tilt); ctx.scale(1, view.k);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.55);
        g.addColorStop(0, colors.a3); g.addColorStop(1, 'transparent');
        ctx.globalAlpha = 0.22 * wellA; ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, R * 0.55, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.5 * wellA; ctx.strokeStyle = colors.a3; ctx.lineWidth = 1 / Math.max(view.k, 0.2);
        for (const rr of [0.18, 0.32]) { ctx.beginPath(); ctx.arc(0, 0, R * rr, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
      }
      function drawStars(t) {
        ctx.fillStyle = colors.star;
        for (const s of stars) {
          ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.2 + s.p));
          ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
        }
        ctx.globalAlpha = 1;
      }

      const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r]; };
      let lastDt = 0;

      return {
        label: 'Line drawing of a rotating ringed planet. Drag to launch a moon into orbit, click to drop one, hover to perturb the ring.',
        caption: 'ω ∝ r<sup>−3/2</sup>',
        hint: 'drag to launch a moon · click to drop one',
        stats() {
          const bound = moons.filter(m => !m.escaping).length;
          return `moons ${bound} · impacts ${tally.impacts} · escaped ${tally.escaped}`;
        },
        cursor: 'grab',
        touch: 'none',
        span: 0.8,
        layout() { R = S * 0.168; },
        update(dt) {
          lastDt = dt;
          spin += SPIN * dt;
          for (const p of particles) p.th += OMEGA * Math.pow(p.r, -1.5) * dt;
          moon.th += OMEGA * Math.pow(moon.r, -1.5) * dt;
          if (!drag) {
            view.tilt += (target.tilt - view.tilt) * 0.05;
            view.k += (target.k - view.k) * 0.05;
          }
          for (let i = moons.length - 1; i >= 0; i--) {
            const m = moons[i];
            const res = m.escaping ? (m.x += m.vx * dt, m.y += m.vy * dt, null) : integrate(m, dt);
            m.trail.push([m.x, m.y]); if (m.trail.length > TRAIL) m.trail.shift();
            if (res === 'impact') { impact(m); tally.impacts++; moons.splice(i, 1); continue; }
            if (res === 'escape') { m.escaping = true; tally.escaped++; }
            if (m.escaping && (m.fade -= dt * 0.8) <= 0) moons.splice(i, 1);
          }
          perturb(dt);
        },
        draw(t) {
          drawStars(t);
          [1.32, 1.93, 2.0, 2.24].forEach(r => ringArc(r, false, 0.28, 0.8));
          ringArc(moon.r, false, 0.35, 1, [2, 5]);
          drawParticles(false);
          drawMoons(false);
          drawPlanet();
          [1.32, 1.93, 2.0, 2.24].forEach(r => ringArc(r, true, 0.4, 0.8));
          ringArc(moon.r, true, 0.35, 1, [2, 5]);
          drawWell();
          drawParticles(true);
          drawMoons(true);
          drawMoon();
          drawBursts(lastDt); lastDt = 0;
          drawAim();
        },
        pointer(e) {
          const [sx, sy, r] = local(e);
          const inside = sx >= 0 && sy >= 0 && sx <= r.width && sy <= r.height;
          if (e.pointerType === 'mouse') {
            [cursor.x, cursor.y] = toPlane(sx, sy);
            cursor.on = inside && Math.hypot(cursor.x, cursor.y) < 3.6; // only near the planet and rings
            if (!drag) {
              target.tilt = base.tilt + (e.clientX / window.innerWidth - 0.5) * 0.12;
              target.k = base.k - (e.clientY / window.innerHeight - 0.5) * 0.10;
            }
          }
          if (drag && e.pointerId === drag.id) {
            [drag.x1, drag.y1] = toPlane(sx, sy);
            drag.moved = drag.moved || Math.hypot(sx - drag.sx, sy - drag.sy) > 6;
          }
        },
        leave() { cursor.on = false; },
        down(e) {
          const [sx, sy] = local(e);
          const [x, y] = toPlane(sx, sy);
          drag = { x0: x, y0: y, x1: x, y1: y, sx, sy, id: e.pointerId, moved: false };
          canvas.setPointerCapture?.(e.pointerId);
          canvas.style.cursor = 'grabbing';
        },
        up(e) {
          if (!drag || e.pointerId !== drag.id) return;
          let { x0, y0 } = drag;
          let r = Math.hypot(x0, y0);
          if (r < 1.15) { const f = 1.25 / Math.max(r, 1e-3); x0 *= f; y0 *= f; r = 1.25; }
          if (!drag.moved && r > 3.4) { const f = 3.4 / r; x0 *= f; y0 *= f; r = 3.4; }
          if (drag.moved) {
            const [vx, vy] = throwVelocity(drag);
            launch(x0, y0, vx, vy);
          } else {
            // click: drop a moon into a circular, prograde orbit
            const v = Math.sqrt(GM / r);
            launch(x0, y0, -y0 / r * v, x0 / r * v);
          }
          drag = null;
          canvas.style.cursor = 'grab';
        },
        cancel() { drag = null; canvas.style.cursor = 'grab'; },
      };
    })();

    /* ================= Quantum: |ψ|² of a particle in a box ================= */
    const wave = (() => {
      const ROWS = 40, COLS = 112;
      const U = Float32Array.from({ length: COLS }, (_, i) => i / (COLS - 1));
      const V = Float32Array.from({ length: ROWS }, (_, j) => j / (ROWS - 1));
      // Superposition of box eigenstates φ_nm = sin(nπx) sin(mπy), energies E ∝ n² + m²
      const states = [[1, 1, 0.85], [2, 1, 0.62], [1, 2, 0.55], [3, 2, 0.40], [2, 3, 0.32]];
      const OMEGA0 = 0.22;
      const sx = states.map(([n]) => Float32Array.from(U, u => Math.sin(n * Math.PI * u)));
      const sy = states.map(([, m]) => Float32Array.from(V, v => Math.sin(m * Math.PI * v)));
      const energy = states.map(([n, m]) => (n * n + m * m) * OMEGA0);
      const DENSITY_SCALE = 2.3, Z_MAX = 1.9;

      const geo = { cx: 0, back: 0, front: 0, half: 0, zH: 0 };
      const probe = { u: 0.5, v: 0.5, h: 0, target: 0, inside: false };
      let collapse = null; // { u, v, t0 }
      const expect = { x: 0.5, y: 0.5, n: 0 }; // live ⟨x⟩, ⟨y⟩ and measurement count
      const zs = new Float32Array(COLS);

      // Rows get closer together toward the back (cheap perspective)
      const rowT = v => 0.35 * v + 0.65 * v * v;
      const rowY = v => geo.back + (geo.front - geo.back) * rowT(v);
      const scaleAt = v => 0.6 + 0.4 * v;
      const toScreen = (u, v, z) => {
        const s = scaleAt(v);
        return [geo.cx + (u - 0.5) * 2 * geo.half * s, rowY(v) - z * geo.zH * s];
      };
      function toDomain(px, py) {
        const p = (py - geo.back) / (geo.front - geo.back);
        const v = (-0.35 + Math.sqrt(Math.max(0, 0.1225 + 2.6 * p))) / 1.3;
        const u = (px - geo.cx) / (2 * geo.half * scaleAt(Math.min(1, Math.max(0, v)))) + 0.5;
        return [u, v];
      }

      function density(t) {
        // Time-dependent coefficients of each eigenstate: c_k e^{-iE_k t}
        const ca = states.map(([, , c], k) => c * Math.cos(energy[k] * t));
        const cb = states.map(([, , c], k) => -c * Math.sin(energy[k] * t));
        const tau = collapse ? t - collapse.t0 : 1e9;
        const baseW = collapse ? smooth(0.7, 3.2, tau) : 1;
        const colW = collapse ? 1 - smooth(1.8, 3.8, tau) : 0;
        // Collapsed packet: free-particle Gaussian that spreads, σ(τ) = σ0·√(1 + (τ/τs)²)
        const s0 = 0.028, ts = 0.38, q = tau / ts;
        const sig2 = s0 * s0 * (1 + q * q);
        const colAmp = 2.7 * colW * Math.sqrt((s0 * s0) / sig2);
        const chirp = q / (4 * s0 * s0 * (1 + q * q));
        // Probe packet under the pointer: outgoing radial wave, interferes with ψ
        const hAmp = 1.9 * probe.h, hs2 = 2 * 0.075 * 0.075, hk = 58, hw = 4.2;

        return (i, j) => {
          let re = 0, im = 0;
          for (let k = 0; k < states.length; k++) {
            const phi = sx[k][i] * sy[k][j];
            re += ca[k] * phi; im += cb[k] * phi;
          }
          re *= baseW; im *= baseW;
          if (hAmp > 0.002) {
            const du = U[i] - probe.u, dv = V[j] - probe.v, d2 = du * du + dv * dv;
            if (d2 < 0.12) {
              const env = hAmp * Math.exp(-d2 / hs2), ph = hk * Math.sqrt(d2) - hw * t;
              re += env * Math.cos(ph); im += env * Math.sin(ph);
            }
          }
          if (colAmp > 0.002) {
            const du = U[i] - collapse.u, dv = V[j] - collapse.v, d2 = du * du + dv * dv;
            const env = colAmp * Math.exp(-d2 / (4 * sig2)), ph = d2 * chirp;
            re += env * Math.cos(ph); im += env * Math.sin(ph);
          }
          const z = (re * re + im * im) / DENSITY_SCALE;
          return Z_MAX * Math.tanh(z / Z_MAX); // soft ceiling for tall spikes
        };
      }

      function draw(t) {
        const rho = density(t);
        let sz = 0, sx = 0, sy = 0;
        for (let j = 0; j < ROWS; j++) {
          const v = V[j];
          const depth = v; // 0 = back, 1 = front
          let peak = 0;
          for (let i = 0; i < COLS; i++) {
            const z = (zs[i] = rho(i, j));
            if (z > peak) peak = z;
            sz += z; sx += z * U[i]; sy += z * (1 - v);
          }

          const base = rowY(v);
          ctx.beginPath();
          for (let i = 0; i < COLS; i++) {
            const [x, y] = toScreen(U[i], v, zs[i]);
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          // Occlude rows behind (hidden-line removal), then stroke the crest
          const [xr] = toScreen(1, v, 0), [xl] = toScreen(0, v, 0);
          ctx.save();
          ctx.lineTo(xr, base + 1.5); ctx.lineTo(xl, base + 1.5); ctx.closePath();
          ctx.fillStyle = colors.fill; ctx.globalAlpha = 0.94; ctx.fill();
          ctx.restore();

          ctx.beginPath();
          for (let i = 0; i < COLS; i++) {
            const [x, y] = toScreen(U[i], v, zs[i]);
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          const g = ctx.createLinearGradient(0, base, 0, base - Z_MAX * geo.zH * scaleAt(v));
          g.addColorStop(0, colors.a2);
          g.addColorStop(0.45, colors.a1);
          g.addColorStop(1, colors.a3);
          ctx.strokeStyle = g;
          ctx.globalAlpha = 0.28 + 0.72 * depth;
          ctx.lineWidth = 0.7 + 0.8 * depth + Math.min(0.6, peak * 0.25);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (sz > 0) { expect.x = sx / sz; expect.y = sy / sz; }

        // Probe marker on the floor of the box
        if (probe.h > 0.05) {
          const [x, y] = toScreen(probe.u, probe.v, 0);
          const s = scaleAt(probe.v);
          ctx.beginPath(); ctx.ellipse(x, y, 10 * s, 3.5 * s, 0, 0, Math.PI * 2);
          ctx.strokeStyle = colors.a3; ctx.globalAlpha = 0.6 * probe.h; ctx.lineWidth = 1; ctx.stroke();
          ctx.globalAlpha = 1;
        }
        // Measurement flash
        if (collapse) {
          const tau = t - collapse.t0;
          if (tau < 0.9) {
            const [x, y] = toScreen(collapse.u, collapse.v, 0);
            const s = scaleAt(collapse.v), r = 6 + tau * 120;
            ctx.beginPath(); ctx.ellipse(x, y, r * s, r * 0.35 * s, 0, 0, Math.PI * 2);
            ctx.strokeStyle = colors.a3; ctx.globalAlpha = 0.8 * (1 - tau / 0.9); ctx.lineWidth = 1.5; ctx.stroke();
            ctx.globalAlpha = 1;
          } else if (tau > 4) collapse = null;
        }
      }

      function locate(e) {
        const r = canvas.getBoundingClientRect();
        const [u, v] = toDomain(e.clientX - r.left, e.clientY - r.top);
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom &&
                       u > -0.04 && u < 1.04 && v > -0.08 && v < 1.06;
        return { u: Math.min(1, Math.max(0, u)), v: Math.min(1, Math.max(0, v)), inside };
      }

      return {
        label: 'Animated probability density of a quantum particle in a box. Hovering forms a wave packet under the pointer; clicking measures the particle and collapses the wavefunction.',
        caption: '|ψ(x,y,t)|²',
        hint: 'hover to probe · click to measure',
        stats() {
          const f = n => n.toFixed(2);
          return `⟨x⟩ ${f(expect.x)} · ⟨y⟩ ${f(expect.y)} · measurements ${expect.n}`;
        },
        cursor: 'crosshair',
        span: 1.0,
        layout() {
          geo.cx = CX; geo.back = CY - S * 0.16; geo.front = CY + S * 0.34; geo.half = S * 0.47; geo.zH = S * 0.25;
        },
        update(dt) {
          probe.h += (probe.target - probe.h) * Math.min(1, dt * 5);
        },
        draw,
        pointer(e) {
          if (e.pointerType !== 'mouse') return;
          const p = locate(e);
          probe.target = p.inside ? 1 : 0;
          if (p.inside) { probe.u += (p.u - probe.u) * 0.6; probe.v += (p.v - probe.v) * 0.6; }
        },
        leave() { probe.target = 0; },
        down(e) {
          const p = locate(e);
          if (!p.inside) return;
          collapse = { u: p.u, v: p.v, t0: clock };
          expect.n++;
          probe.h = 0;
        },
      };
    })();

    /* ============================ Shared engine ============================ */
    function pickScene() {
      readColors();
      scene = root.getAttribute('data-theme') === 'quantum' ? wave : orbit;
      canvas.setAttribute('aria-label', scene.label);
      if (scene !== orbit) orbit.cancel();
      canvas.style.cursor = scene.cursor;
      canvas.style.touchAction = scene.touch || '';
      if (caption) caption.innerHTML = scene.caption;
      if (hint) hint.textContent = scene.hint;
      if (statsEl) statsEl.textContent = scene.stats();
      fit();
      scene.layout();
      if (!running) frame(0);
    }

    // Size the figure so the scene's widest part (span × S) fits the free width
    function fit() {
      S = wide ? Math.min(FW / (scene ? scene.span : 1), H * 0.84) : Math.min(W, H);
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = rect.width; H = rect.height;
      // Wide (full-bleed) canvas: center the figure in the free space between the
      // Contents and Abstract columns, slightly above the middle
      wide = W / H > 1.15;
      CX = W / 2; CY = wide ? H * 0.43 : H / 2; FW = W * 0.42;
      const left = document.querySelector('.toc'), right = document.querySelector('.abstract');
      if (wide && left && right) {
        const a = left.getBoundingClientRect().right - rect.left;
        const b = right.getBoundingClientRect().left - rect.left;
        if (b - a > 120) { CX = (a + b) / 2; FW = b - a - 24; }
        const lr = left.getBoundingClientRect(), rr = right.getBoundingClientRect();
        CY = (Math.min(lr.top, rr.top) + Math.max(lr.bottom, rr.bottom)) / 2 - rect.top;
      }
      fit();
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      scene && scene.layout();
      if (!running) frame(0);
    }

    let reported = false, statsAt = 0;
    function frame(dt) {
      if (statsEl && clock - statsAt > 0.25) { statsAt = clock; statsEl.textContent = scene.stats(); }
      if (!colorsReady) readColors(); // keep retrying until the stylesheet has applied
      if (dt) { clock += dt; scene.update(dt); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      try {
        scene.draw(clock);
      } catch (err) {
        // Never let one bad frame kill the animation; log once for debugging
        ctx.restore();
        if (!reported) { reported = true; console.error('hero canvas:', err); }
      }
    }

    function step(now) {
      raf = 0;
      if (!running) return;
      raf = requestAnimationFrame(step); // schedule first, so an error can't stop the loop
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      frame(dt);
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

    const onMove = e => {
      scene.pointer && scene.pointer(e);
      if (!running && scene === wave) { scene.update(1); frame(0); } // reduced motion: still respond, statically
    };
    const onLeave = () => scene.leave && scene.leave();
    const onDown = e => {
      if (!scene.down || reduceMotion.matches || e.button > 0) return;
      e.preventDefault();
      scene.down(e);
    };
    const onUp = e => scene.up && scene.up(e);
    const onCancel = () => scene.cancel && scene.cancel();
    const onVis = () => (document.hidden ? stop() : start());
    const onReduce = () => (reduceMotion.matches ? (stop(), frame(0)) : start());
    const onLoad = () => { readColors(); resize(); }; // fonts/layout settled: re-measure

    window.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    document.addEventListener('visibilitychange', onVis);
    reduceMotion.addEventListener?.('change', onReduce);
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }); io.observe(canvas);
    const mo = new MutationObserver(pickScene); mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    // Once every stylesheet has loaded, pick up the real theme colors and re-measure
    if (document.readyState === 'complete') requestAnimationFrame(onLoad);
    else window.addEventListener('load', onLoad, { once: true });

    pickScene();
    resize();
    start();

    // Unmount: stop the loop and remove every listener/observer (used by page navigation)
    return () => {
      stop();
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('load', onLoad);
      document.removeEventListener('visibilitychange', onVis);
      reduceMotion.removeEventListener?.('change', onReduce);
      ro.disconnect(); io.disconnect(); mo.disconnect();
    };
  }

  window.HeroCanvas = { mount };
})();
