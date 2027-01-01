/* Reads a formula in r and t, written plainly as 1/(1 - 1/r) or in LaTeX as \frac{1}{1-\frac{1}{r}}.
   Gives back a function of (r, t) with its LaTeX in .tex. Nothing typed is ever run as code. */
window.readFormula = text => {
  const FUN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, ln: Math.log, log: Math.log, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs };
  const s = text.toLowerCase()
    .replace(/[−–]/g, '-').replace(/[·×]/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4').replace(/π/g, ' pi ').replace(/\*\*/g, '^')
    .replace(/\\(left\s*\||lvert(?![a-z]))/g, ' abs( ').replace(/\\(right\s*\||rvert(?![a-z]))/g, ' ) ')
    .replace(/\\(left|right|displaystyle|big[lr]?)(?![a-z])/g, ' ').replace(/\\[,;:! ]|[$~]/g, ' ').replace(/\\(cdot|times|ast)(?![a-z])/g, '*').replace(/\\div(?![a-z])/g, '/')
    .replace(/\\[dtc]frac(?![a-z])/g, '\\frac').replace(/\\(mathrm|operatorname|text)\s*\{\s*([a-z]+)\s*\}/g, ' $2 ').replace(/\\(pi|sqrt|sinh?|cosh?|tanh?|ln|log|exp)(?![a-z])/g, ' $1 ');
  const list = s.match(/\\[a-z]+|\d+\.?\d*|\.\d+|[a-z]+|\S/g) || [];
  let i = 0, timed = false;
  const fail = why => { throw new Error(why); }, strange = c => fail(`“${c}” is not something I can read.`);

  // A piece of the formula: f computes it, tex shows it, and rank says how tightly it holds together.
  const piece = (f, tex, rank, more) => ({ f, tex, rank, ...more }), wrap = a => `\\left(${a.tex}\\right)`, held = (a, rank) => a.rank < rank ? wrap(a) : a.tex;
  const add = (a, b) => piece((r, t) => a.f(r, t) + b.f(r, t), a.tex + '+' + held(b, 2), 1);
  const subtract = (a, b) => piece((r, t) => a.f(r, t) - b.f(r, t), a.tex + '-' + held(b, 2), 1);
  const negate = a => piece((r, t) => -a.f(r, t), '-' + held(a, 2), 1.5, { minus: a });
  const times = (a, b) => {
    const left = a.closed && !b.fun ? a.closed : held(a, 1.2), right = held(b, 2), gap = /^\d/.test(right) || (a.number && b.over) ? '\\cdot ' : ' ';
    return piece((r, t) => a.f(r, t) * b.f(r, t), left + gap + right, a.rank < 2 ? 1.5 : 2, { closed: b.closed && left + gap + b.closed });
  };
  const over = (a, b) => a.minus ? negate(over(a.minus, b)) : piece((r, t) => a.f(r, t) / b.f(r, t), `\\frac{${a.tex}}{${b.tex}}`, 5, { over: true, flat: a.number && b.number && `${a.tex}/${b.tex}` });
  const raise = (a, b) => {
    const up = `^{${b.flat || b.tex}}`, f = (r, t) => a.f(r, t) ** b.f(r, t);
    return a.head && b.number ? piece(f, a.head + up + a.body, 7, { fun: true, closed: a.head + up + a.shut }) : piece(f, held(a, 9) + up, 7);
  };
  const apply = (name, a) => {
    const g = FUN[name], f = (r, t) => g(a.f(r, t));
    if (name === 'sqrt') return piece(f, `\\sqrt{${a.tex}}`, 9);
    if (name === 'abs') return piece(f, `\\left|${a.tex}\\right|`, 9);
    if (name === 'exp') return piece(f, `e^{${a.flat || a.tex}}`, 7);
    const head = name === 'log' ? '\\ln' : '\\' + name, shut = '\\!' + wrap(a), body = a.rank >= 9 ? ' ' + a.tex : shut;
    return piece(f, head + body, 7, { fun: true, head, body, shut, closed: head + shut });
  };

  const sum = () => { let a = product(); while (list[i] === '+' || list[i] === '-') a = list[i++] === '+' ? add(a, product()) : subtract(a, product()); return a; };
  const starts = c => c !== undefined && (/^[a-z([{]/.test(c) || c === '\\frac');
  const product = () => { let a = signed(); for (;;) { const c = list[i]; if (c === '*') { i++; a = times(a, signed()); } else if (c === '/') { i++; a = over(a, signed()); } else if (starts(c)) a = times(a, power()); else return a; } };
  const signed = () => { if (list[i] === '-') { i++; return negate(signed()); } if (list[i] === '+') { i++; return signed(); } return power(); };
  const power = () => { const a = atom(); return list[i] === '^' ? (i++, raise(a, signed())) : a; };
  const inside = close => { i++; const a = sum(); if (list[i++] !== close) fail('A bracket is not closed.'); return a; };
  const PAIR = { '(': ')', '[': ']', '{': '}', '|': '|' };
  const part = () => {                                        // what follows \frac: {…} or one sign, as in \frac12
    const c = list[i]; if (c === '{') return inside('}');
    if (c && c.length > 1 && /^(\d+|[rtxy]+)$/.test(c)) list.splice(i, 1, c[0], c.slice(1));
    return atom();
  };
  const argument = () => {                                    // what follows sin: (…), {…} or something short, as in \sin 2r
    if (PAIR[list[i]]) return inside(PAIR[list[i]]);
    let a = power(); while (/^([rtxy]+|pi)$/.test(list[i] || '')) a = times(a, power()); return a;
  };
  const atom = () => {
    const c = list[i]; if (c === undefined) fail('The formula is not complete.');
    if (c === '|') return apply('abs', inside('|'));
    if (PAIR[c]) return inside(PAIR[c]);
    i++;
    if (/^[\d.]/.test(c) && !isNaN(c)) { const v = +c; return piece(() => v, c.replace(/^\./, '0.').replace(/\.$/, ''), 9, { number: true }); }
    if (c === 'pi') return piece(() => Math.PI, '\\pi', 9);
    if (c === 'e') return piece(() => Math.E, 'e', 9);
    if (c === '\\frac') { const a = part(); return over(a, part()); }
    if (Object.hasOwn(FUN, c)) {
      if (c === 'sqrt' && list[i] === '[') { const n = inside(']'), a = part(); return piece((r, t) => a.f(r, t) ** (1 / n.f(r, t)), `\\sqrt[${n.tex}]{${a.tex}}`, 9); }
      if (list[i] === '^') { i++; const n = list[i] === '{' ? inside('}') : signed(); if (n.minus) fail(`Write 1/${c}(…) for a negative power.`); return raise(apply(c, argument()), n); }
      return apply(c, argument());
    }
    if (/^[rtxy]+$/.test(c)) {                                // x and y are other names for r and t
      if (c.length > 1) list.splice(i, 0, ...c.slice(1));
      if (c[0] === 'r' || c[0] === 'x') return piece(r => r, 'r', 9);
      timed = true; return piece((r, t) => t, 't', 9);
    }
    strange(c);
  };
  const all = sum(); if (i < list.length) strange(list[i]);
  return Object.assign((r, t) => all.f(r, t), { timed, tex: all.tex, minus: all.minus?.tex, loose: all.rank < 1.2 });
};
