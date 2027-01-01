/* Turns the text at the top of conventions.html into the page: every "# Name" is a subtab, and $...$ is LaTeX.
   How to write the text is explained above the text. */
(() => {
  const page = document.getElementById('notes'), tabs = document.getElementById('subtabs'), sub = document.querySelector('.banner p'), macros = {};
  const safe = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // \newcommand and \def hold for everything that follows, so a notation can be defined once.
  // It may also take a name that LaTeX already uses, such as \braket: the definition in the text wins.
  const mine = tex => tex.replace(/\\(?:re)?newcommand\*?\s*(\{\s*\\(?:[A-Za-z]+|.)\s*\}|\\(?:[A-Za-z]+|.))/g, (_, name) => `\\providecommand${name}{}\\renewcommand${name}`);
  const math = (tex, big) => katex.renderToString(mine(tex), { displayMode: big, throwOnError: false, errorColor: '#ae5a10', macros, globalGroup: true, trust: false });
  const words = s => safe(s)
    .replace(/\[([^\]]+)\]\(((?:https?:|mailto:|[\w./#-]+)[^\s)]*)\)/g, (_, text, to) => /^javascript:/i.test(to) ? text : `<a href="${to}">${text}</a>`)
    .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '<b>$1</b>').replace(/\*(\S(?:.*?\S)?)\*/g, '<i>$1</i>');
  function line(s) {                                         // formulas are set aside first, so that * and _ in them stay as they are
    const kept = [], keep = html => `\u0001${kept.push(html) - 1}\u0002`;
    s = s.replace(/\\\$/g, '\u0003').replace(/\$([^$]+)\$([.,;:!?)]*)/g, (_, tex, end) => keep(end ? `<span class="nb">${math(tex, false)}${end}</span>` : math(tex, false)));
    return words(s).replace(/\u0001(\d+)\u0002/g, (_, i) => kept[i]).replace(/\u0003/g, '$');
  }
  function body(text) {
    const out = [], big = [];
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => `\n\n\u0004${big.push(tex.trim()) - 1}\n\n`);
    for (const block of text.split(/\n\s*\n/)) {
      let list = [], para = [];
      const flush = () => { if (para.length) out.push(`<p>${line(para.join(' '))}</p>`); if (list.length) out.push(`<ul class="items">${list.map(i => `<li>${line(i)}</li>`).join('')}</ul>`); para = []; list = []; };
      for (const row of block.split('\n').map(r => r.trim()).filter(Boolean)) {
        if (row[0] === '\u0004') { flush(); out.push(`<div class="formula">${math(big[+row.slice(1)], true)}</div>`); }
        else if (/^##+\s/.test(row)) { flush(); out.push(`<h2>${line(row.replace(/^#+\s+/, ''))}</h2>`); }
        else if (/^\[exam chart\]$/i.test(row)) { flush(); out.push('<div data-chart></div>'); }
        else if (/^[-•]\s/.test(row)) { if (para.length) flush(); list.push(row.replace(/^[-•]\s+/, '')); }
        else if (list.length) list[list.length - 1] += ' ' + row;
        else para.push(row);
      }
      flush();
    }
    return out.join('\n');
  }
  function show(push) {
    const all = [...page.children], wanted = all.find(s => '#' + s.dataset.name === decodeURIComponent(push || location.hash)) || all[0];
    all.forEach(s => { s.hidden = s !== wanted; });
    for (const a of tabs.children) decodeURIComponent(a.hash) === '#' + wanted.dataset.name ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  }
  tabs.addEventListener('click', e => { const a = e.target.closest('a'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (a.hash !== location.hash) history.pushState(null, '', a.hash); show(a.hash); });
  addEventListener('popstate', () => show()); addEventListener('hashchange', () => show());

  {
    const text = document.getElementById('text').textContent;
    const parts = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n').split(/^#[ \t]+/m), under = parts.shift().trim();
    if (under) sub.innerHTML = line(under.replace(/\s*\n\s*/g, ' '));
    const names = new Set();
    page.innerHTML = tabs.innerHTML = '';
    for (const part of parts) {
      const end = (part + '\n').indexOf('\n'), title = part.slice(0, end).trim(), html = body(part.slice(end + 1));
      let name = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'part'; while (names.has(name)) name += '-2'; names.add(name);
      const a = document.createElement('a'); a.href = '#' + name; a.innerHTML = line(title); tabs.append(a);
      const s = document.createElement('section'); s.dataset.name = name; s.innerHTML = html || '<p class="note">Nothing here yet.</p>'; page.append(s);
    }
    tabs.hidden = parts.length < 2; if (!parts.length) { page.innerHTML = '<p class="note">Nothing here yet.</p>'; return; }
    show();
    const places = page.querySelectorAll('[data-chart]');
    places.forEach((p, i) => i ? p.remove() : p.replaceWith(document.getElementById('exam-chart').content.cloneNode(true)));
    if (places.length) { const s = document.createElement('script'); s.src = page.dataset.chart; document.body.append(s); }
    page.querySelectorAll('.formula, .toy').forEach(e => fit.observe(e));
  }
})();
