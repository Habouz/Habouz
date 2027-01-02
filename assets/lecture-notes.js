/* The interactive notes: three views, proofs, definitions, previews, pictures and notes of your own. */
(function(){
  // ---------- formulas ----------
  // Writes the $…$ and $$…$$ in an element as formulas. What is done already is left alone.
  function math(root){
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, function(n){
      if(n.nodeType === 1) return /^(TEXTAREA|SCRIPT)$/.test(n.tagName) || n.classList.contains('katex') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      return n.data.indexOf('$') < 0 ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_ACCEPT;
    });
    var todo = []; while(walk.nextNode()) todo.push(walk.currentNode);
    todo.forEach(function(n){
      var html = document.createElement('span');
      html.innerHTML = n.data.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/).map(function(s, i){
        if(i % 2 === 0) return s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
        var big = s.charAt(1) === '$';
        return katex.renderToString(s.slice(big ? 2 : 1, big ? -2 : -1), {displayMode: big, throwOnError: false, errorColor: 'var(--secondary-deep)'});
      }).join('');
      html.querySelectorAll('.katex-strut').forEach(function(s){ if(parseFloat(s.style.height) > 2.3) s.parentNode.classList.add('tall'); });
      // A full stop or comma after a formula stays on the same line as its end.
      html.querySelectorAll(':scope > .katex').forEach(function(k){
        var next = k.nextSibling, end = next && next.nodeType === 3 && next.data.match(/^[.,;:!?)]+/), bases = k.querySelectorAll('.katex-base');
        if(end && bases.length && !k.querySelector('.katex-display')){ bases[bases.length - 1].append(end[0]); next.data = next.data.slice(end[0].length); }
      });
      n.replaceWith.apply(n, Array.from(html.childNodes));
    });
  }
  // Blocks with a very tall or very wide formula take up whole rows, so the text below stays on the ruled lines.
  var ROW = 30, BLOCK = 'p, li, td, th, .nl, h3';
  function rows(){
    var view = document.querySelector('[data-view]:not([hidden])'), last = [], wide = [];
    view.querySelectorAll('.katex.wide').forEach(function(k){ k.classList.remove('wide'); });
    view.querySelectorAll('.katex').forEach(function(k){
      var b = k.closest(BLOCK); if(!b) return;
      if(b !== last[0]) last = [b, b.getBoundingClientRect().right + 1];
      if(k.getBoundingClientRect().right > last[1]) wide.push(k);
    });
    wide.forEach(function(k){ k.classList.add('wide'); });
    var blocks = new Set(Array.from(view.querySelectorAll('.tall, .wide'), function(k){ return k.closest(BLOCK); }));
    blocks.forEach(function(b){ if(b) b.style.paddingBottom = ''; });
    Array.from(blocks, function(b){ return b && [b, (ROW - b.getBoundingClientRect().height % ROW) % ROW]; }).forEach(function(x){ if(x && x[1] > .5) x[0].style.paddingBottom = x[1] + 'px'; });
  }
  function draw(){ math(document.querySelector('[data-view]:not([hidden])')); rows(); }
  window.addEventListener('resize', rows);
  // On small screens the contents stand above the notes, and take up whole rows as well.
  new ResizeObserver(function(all){ var e = all[0].target; e.style.marginBottom = narrow.matches ? 2 * ROW - e.getBoundingClientRect().height % ROW + 'px' : ''; }).observe(document.querySelector('.course-side'));

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var back = document.getElementById('back');
  var pop = document.getElementById('pop');
  var stack = [];

  function flash(el){
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(function(){ el.classList.remove('flash'); }, 60);
  }
  var curTab = 'map';
  function setTab(name){
    if(name !== 'map' && name !== 'toolbox' && name !== 'exercises') name = 'map';
    if(typeof hide === 'function') hide();
    if(typeof dHide === 'function') dHide();
    if(typeof hidePop === 'function') hidePop();
    curTab = name;
    document.querySelectorAll('[data-view]').forEach(function(v){ v.hidden = v.dataset.view !== name; });
    document.querySelectorAll('[data-nav]').forEach(function(v){ v.hidden = v.dataset.nav !== name; });
    document.querySelectorAll('[data-tab]').forEach(function(b){ b.setAttribute('aria-selected', b.dataset.tab === name ? 'true' : 'false'); });
    draw();
  }
  function pushPos(){ stack.push({tab: curTab, y: window.scrollY}); back.classList.add('on'); }
  function go(id, push){
    var el = document.getElementById(id);
    if(!el) return;
    if(push) pushPos();
    var view = el.closest('[data-view]');
    if(view && view.dataset.view !== curTab) setTab(view.dataset.view);
    el.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'start'});
    if(el.classList.contains('item') || el.classList.contains('tbsec')) flash(el);
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-tab]');
    if(!b) return;
    if(b.dataset.tab === curTab) return;
    setTab(b.dataset.tab);
    try{ history.replaceState(null, '', '#' + b.dataset.tab); }catch(err){}
    var main = document.querySelector('.views');
    window.scrollTo({top: Math.max(0, main.getBoundingClientRect().top + window.scrollY - 16)});
  });
  document.addEventListener('click', function(e){
    var a = e.target.closest('a.ref, a.jump, a.num');
    if(!a) return;
    var href = a.getAttribute('href') || '';
    if(href.charAt(0) !== '#') return;
    e.preventDefault();
    hidePop();
    go(href.slice(1), a.classList.contains('ref'));
  });
  back.addEventListener('click', function(){
    if(!stack.length) return;
    var p = stack.pop();
    var other = p.tab !== curTab;
    if(other) setTab(p.tab);
    window.scrollTo({top: p.y, behavior: (reduce || other) ? 'auto' : 'smooth'});
    if(!stack.length) back.classList.remove('on');
  });

  // hover preview (pointer devices only)
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  function hidePop(){ pop.style.display = 'none'; }
  if(canHover){
    document.addEventListener('mouseover', function(e){
      var a = e.target.closest('a.ref');
      if(!a) return;
      var x = a.dataset.x, el = document.getElementById(x ? 'e' + x.replace('.', '-') : 'i' + a.dataset.n);
      if(!el) return;
      math(el);
      pop.innerHTML = '';
      var n = document.createElement('span'); n.className = 'pn'; n.textContent = x ? 'Ex ' + x : a.dataset.n;
      pop.appendChild(n);
      var s = el.querySelector('.stmt'); if(s) pop.appendChild(s.cloneNode(true));
      var h = el.querySelector('.hyp'); if(h) pop.appendChild(h.cloneNode(true));
      pop.style.display = 'block';
      var r = a.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
      var left = Math.min(Math.max(8, r.left), window.innerWidth - pw - 8);
      var top = r.bottom + 8;
      if(top + ph > window.innerHeight - 8) top = r.top - ph - 8;
      pop.style.left = left + 'px'; pop.style.top = Math.max(8, top) + 'px';
    });
    document.addEventListener('mouseout', function(e){
      if(e.target.closest && e.target.closest('a.ref')) hidePop();
    });
    window.addEventListener('scroll', hidePop, {passive:true});
  }


  // ---------- proof peek ----------
  var peek = document.getElementById('peek');
  var pt = peek.querySelector('.pt'), pb = peek.querySelector('.pb'), pclose = peek.querySelector('.pclose');
  var holder = document.getElementById('proofs');
  var cur = null, pinned = false, showT = null, hideT = null;
  var narrow = window.matchMedia('(max-width: 66rem)');

  function place(){
    if(!cur) return;
    var item = document.getElementById('i' + cur);
    var body = item.querySelector('.body'), st = item.querySelector('.stmt');
    var vw = window.innerWidth, vh = window.innerHeight;
    peek.style.left = peek.style.top = peek.style.bottom = peek.style.right = peek.style.width = ''; peek.style.maxHeight = '';
    if(narrow.matches){
      peek.style.left = document.querySelector('.page').getBoundingClientRect().left + 8 + 'px'; peek.style.right = '8px';
      peek.style.bottom = 'calc(8px + env(safe-area-inset-bottom, 0px))';
      peek.style.maxHeight = Math.round(vh * 0.62) + 'px';
      return;
    }
    var br = body.getBoundingClientRect(), sr = st.getBoundingClientRect();
    var room = vw - br.right - 24;
    if(room >= 340){
      var w = Math.min(560, room);
      peek.style.left = (br.right + 16) + 'px'; peek.style.width = w + 'px';
      var top = Math.max(12, Math.min(sr.top - 4, vh - 260));
      peek.style.top = top + 'px'; peek.style.maxHeight = (vh - top - 16) + 'px';
    } else {
      var w2 = Math.min(br.width, vw - 16);
      peek.style.left = Math.max(8, br.left) + 'px'; peek.style.width = w2 + 'px';
      var below = vh - sr.bottom - 16, above = sr.top - 16;
      if(below >= 240 || below >= above){
        peek.style.top = (sr.bottom + 8) + 'px'; peek.style.maxHeight = Math.min(below, vh * 0.65) + 'px';
      } else {
        peek.style.bottom = (vh - sr.top + 8) + 'px'; peek.style.maxHeight = Math.min(above, vh * 0.65) + 'px';
      }
    }
  }
  function show(n, pin){
    clearTimeout(hideT); clearTimeout(showT);
    if(cur !== n){
      if(cur) detach();
      cur = n;
      var node = document.getElementById('p' + n);
      pt.textContent = 'Proof of item ' + n;
      pb.innerHTML = '';
      if(typeof notes !== 'undefined' && notes[n]){ var pn = document.createElement('div'); pn.className = 'pnote'; var pl = document.createElement('b'); pl.textContent = 'My note'; var ptx = document.createElement('span'); ptx.textContent = notes[n]; pn.appendChild(pl); pn.appendChild(ptx); pb.appendChild(pn); typeset(ptx); }
      if(node){
        if(!node.textContent.trim()) node.innerHTML = '<p><em>No proof in the notes.</em></p>';
        pb.appendChild(node);
        if(!node.dataset.done){
          node.dataset.done = '1';
          math(node);
        }
      }
      pb.scrollTop = 0;
      var item = document.getElementById('i' + n);
      item.classList.add('peeking');
      var btn = item.querySelector('.pbtn'); if(btn) btn.setAttribute('aria-expanded', 'true');
    }
    if(pin){ pinned = true; peek.classList.add('pinned'); }
    peek.classList.add('on');
    place();
  }
  function detach(){
    var node = pb.querySelector('.proof'); if(node) holder.appendChild(node);
    var item = document.getElementById('i' + cur);
    if(item){ item.classList.remove('peeking'); var btn = item.querySelector('.pbtn'); if(btn) btn.setAttribute('aria-expanded','false'); }
  }
  function hide(){
    clearTimeout(showT); clearTimeout(hideT);
    if(!cur) return;
    detach(); cur = null; pinned = false;
    peek.classList.remove('on', 'pinned');
  }
  function laterHide(){ if(pinned) return; clearTimeout(hideT); hideT = setTimeout(hide, 260); }

  document.addEventListener('click', function(e){
    var b = e.target.closest('.pbtn');
    if(b){ e.preventDefault(); var n = b.dataset.n; if(cur === n && pinned) hide(); else show(n, true); return; }
    if(e.target.closest('a.ref, a.jump, a.num') && !pinned) hide();
  });
  pclose.addEventListener('click', hide);
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape') hide(); });

  if(canHover){
    document.addEventListener('mouseover', function(e){
      if(e.target.closest('#peek')){ clearTimeout(hideT); return; }
      if(pinned) return;
      if(e.target.closest('a.ref, .term')) { clearTimeout(showT); return; }
      var trig = e.target.closest('.stmt, .gut');
      if(!trig){ return; }
      var item = trig.closest('.item'); if(!item || item.classList.contains('ex')) return;
      var n = item.id.slice(1);
      clearTimeout(hideT);
      if(cur === n) return;
      clearTimeout(showT);
      showT = setTimeout(function(){ show(n, false); }, cur ? 120 : 320);
    });
    document.addEventListener('mouseout', function(e){
      if(pinned) return;
      var from = e.target.closest('.stmt, .gut, #peek');
      if(!from) return;
      var to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.stmt, .gut, #peek') : null;
      if(to && (to === from || (to.closest('.item') && from.closest('.item') && to.closest('.item') === from.closest('.item')))) return;
      clearTimeout(showT);
      if(cur) laterHide();
    });
  }
  window.addEventListener('scroll', function(){ if(!pinned) hide(); }, {passive:true});
  window.addEventListener('resize', place);


  // ---------- definitions ----------
  function settle(cb){
    var last = -1, still = 0;
    (function tick(){
      var y = window.scrollY;
      if(y === last){ still++; } else { still = 0; last = y; }
      if(still >= 4) cb(); else requestAnimationFrame(tick);
    })();
  }
  (function(){ var d = document.querySelector('details.defs'); if(d && narrow.matches) d.open = false; })();
  var defpop = document.getElementById('defpop'), defsHolder = document.getElementById('defs');
  var dterm = null, dShowT = null, dHideT = null;
  function dPlace(){
    if(!dterm) return;
    var r = dterm.getBoundingClientRect(), w = defpop.offsetWidth, h = defpop.offsetHeight;
    var left, top;
    if(dterm.classList.contains('dlink') && !narrow.matches){
      left = r.right + 12; top = Math.min(r.top - 6, window.innerHeight - h - 8);
    } else {
      left = r.left; top = r.bottom + 6;
      if(top + h > window.innerHeight - 8) top = r.top - h - 6;
    }
    left = Math.min(Math.max(8, left), window.innerWidth - w - 8);
    defpop.style.left = left + 'px'; defpop.style.top = Math.max(8, top) + 'px';
  }
  function dHide(){
    clearTimeout(dShowT); clearTimeout(dHideT);
    if(!dterm) return;
    Array.prototype.slice.call(defpop.children).forEach(function(n){ defsHolder.appendChild(n); });
    dterm.classList.remove('open'); dterm = null;
    defpop.classList.remove('on');
  }
  function dShow(el){
    clearTimeout(dHideT);
    if(dterm === el) return;
    dHide();
    dterm = el; el.classList.add('open');
    var nodes = el.dataset.def.split(' ').map(function(k){ return document.getElementById('d-' + k); }).filter(Boolean);
    nodes.forEach(function(n){ defpop.appendChild(n); });
    defpop.scrollTop = 0;
    defpop.classList.add('on'); dPlace();
    var todo = nodes.filter(function(n){ return !n.dataset.done; });
    if(todo.length){
      todo.forEach(function(n){ n.dataset.done = '1'; math(n); });
      dPlace();
    }
  }
  if(canHover){
    document.addEventListener('mouseover', function(e){
      if(e.target.closest('#defpop')){ clearTimeout(dHideT); return; }
      var tm = e.target.closest('.term, .dlink');
      if(!tm) return;
      if(tm.closest('#pop')) return;
      clearTimeout(dHideT); clearTimeout(dShowT);
      dShowT = setTimeout(function(){ dShow(tm); }, dterm ? 60 : 180);
    });
    document.addEventListener('mouseout', function(e){
      var from = e.target.closest('.term, .dlink, #defpop');
      if(!from) return;
      var to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.term, .dlink, #defpop') : null;
      if(to === from || (to && to.id === 'defpop' && from === dterm) || (to === dterm && from.id === 'defpop')) return;
      clearTimeout(dShowT);
      clearTimeout(dHideT); dHideT = setTimeout(dHide, 220);
    });
  }
  document.addEventListener('click', function(e){
    var dl = e.target.closest('a.dlink');
    if(dl){
      e.preventDefault(); e.stopPropagation(); dHide(); hide();
      var target = document.getElementById(dl.dataset.t);
      if(!target) return;
      var it = target.closest('.item');
      if(it) go(it.id, true); else { pushPos(); target.scrollIntoView({block:'center'}); }
      settle(function(){ dShow(target); });
      return;
    }
    var tm = e.target.closest('.term');
    if(tm && !tm.closest('#pop')){ e.stopPropagation(); if(dterm === tm) dHide(); else dShow(tm); return; }
    if(!e.target.closest('#defpop')) dHide();
  }, true);
  document.addEventListener('focusin', function(e){ var tm = e.target.closest && e.target.closest('.term'); if(tm) dShow(tm); });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape') dHide(); });
  window.addEventListener('scroll', dHide, {passive:true});


  // ---------- personal notes ----------
  var notes = {};            // item number -> text
  var store = null;          // {save(n, text, label), kind}
  var mnStatus = document.getElementById('mn-status');
  function setStatus(s){ if(mnStatus) mnStatus.textContent = s; }
  function typeset(el){ math(el); }
  function renderNote(n){
    var box = document.querySelector('.mn[data-n="' + n + '"]');
    if(!box || box.querySelector('.mn-form')) return;
    box.innerHTML = '';
    var txt = notes[n];
    if(!store){ return; }
    if(txt){
      var d = document.createElement('div'); d.className = 'mn-box';
      var lab = document.createElement('div'); lab.className = 'mn-lab';
      var l1 = document.createElement('span'); l1.textContent = 'My note';
      var eb = document.createElement('button'); eb.type = 'button'; eb.className = 'mn-edit'; eb.textContent = 'edit';
      eb.addEventListener('click', function(){ openEditor(n); });
      lab.appendChild(l1); lab.appendChild(eb);
      var tx = document.createElement('div'); tx.className = 'mn-text'; tx.textContent = txt;
      d.appendChild(lab); d.appendChild(tx); box.appendChild(d);
      typeset(tx);
    } else {
      var a = document.createElement('button'); a.type = 'button'; a.className = 'mn-add'; a.textContent = '+ add a note';
      a.addEventListener('click', function(){ openEditor(n); });
      box.appendChild(a);
    }
  }
  function openEditor(n){
    var box = document.querySelector('.mn[data-n="' + n + '"]');
    if(!box) return;
    box.innerHTML = '';
    var f = document.createElement('div'); f.className = 'mn-form';
    var ta = document.createElement('textarea'); ta.value = notes[n] || '';
    ta.placeholder = 'A phrase that reminds you of the proof… ($…$ for math)';
    ta.setAttribute('aria-label', 'Note for item ' + n);
    var row = document.createElement('div'); row.className = 'mn-row';
    var sv = document.createElement('button'); sv.type = 'button'; sv.className = 'primary'; sv.textContent = 'Save';
    var cc = document.createElement('button'); cc.type = 'button'; cc.textContent = 'Cancel';
    var info = document.createElement('span'); info.textContent = '⌘/Ctrl+Enter to save';
    row.appendChild(sv); row.appendChild(cc); row.appendChild(info);
    f.appendChild(ta); f.appendChild(row); box.appendChild(f);
    ta.focus();
    function close(){ box.innerHTML = ''; renderNote(n); }
    function save(){
      var v = ta.value.replace(/\s+$/, '');
      if(v === (notes[n] || '')){ close(); return; }
      sv.disabled = true; info.textContent = 'Saving…';
      var label = (document.querySelector('#i' + n + ' .nl') || {}).textContent || '';
      store.save(n, v, label).then(function(){
        if(v) notes[n] = v; else delete notes[n];
        close();
      }, function(err){
        sv.disabled = false;
        info.textContent = 'Could not save' + (err && err.code ? ' (' + err.code + ')' : '') + '. Your text is still here.';
      });
    }
    sv.addEventListener('click', save);
    cc.addEventListener('click', close);
    ta.addEventListener('keydown', function(e){
      if(e.key === 'Enter' && (e.metaKey || e.ctrlKey)){ e.preventDefault(); save(); }
      if(e.key === 'Escape'){ e.stopPropagation(); close(); }
    });
  }
  function renderAll(){ document.querySelectorAll('.mn[data-n]').forEach(function(b){ renderNote(b.dataset.n); }); }

  function useLocal(msg){
    var KEY = 'notes:' + location.pathname.split('/').pop();
    // This course used to be on lecture-notes.html: keep the notes that were written there.
    try{ var before = localStorage.getItem('notes:lecture-notes.html');
      if(before && KEY === 'notes:functional-analysis-1.html' && !localStorage.getItem(KEY)) localStorage.setItem(KEY, before); }catch(e){}
    try{ notes = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }catch(e){ notes = {}; }
    store = { kind: 'local', save: function(n, v){
      return new Promise(function(res, rej){
        try{ var all = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
          if(v) all[n] = v; else delete all[n];
          localStorage.setItem(KEY, JSON.stringify(all)); res();
        }catch(e){ rej({code: 'storage'}); }
      });
    }};
    setStatus(msg);
    renderAll();
  }
  useLocal('You can add notes of your own. They are saved in this browser only.');


  // ---------- pictures of counterexamples ----------
  var FIGS = window.FIGURES || {};
  var figpop = document.getElementById('figpop'), fsvg = figpop.querySelector('.fsvg'), frange = figpop.querySelector('input'), fout = figpop.querySelector('output');
  var finfo = figpop.querySelector('.finfo'), fcap = figpop.querySelector('.fcap'), ftitle = figpop.querySelector('.ft');
  var curFig = null, figAnchor = null;
  var SVGNS = 'http://www.w3.org/2000/svg';
  function el(name, attrs, parent){ var e = document.createElementNS(SVGNS, name); for(var k in attrs) e.setAttribute(k, attrs[k]); if(parent) parent.appendChild(e); return e; }
  function drawFig(){
    var F = FIGS[curFig], v = +frange.value, P = F.plot(v);
    var W = 460, H = 220, L = 34, R = 12, T = 12, B = 26;
    fsvg.innerHTML = '';
    var svg = el('svg', {viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': F.title.replace(/\$/g, '') + ', ' + F.lab(v)}, fsvg);
    var x0, x1;
    if(P.kind === 'seq'){ x0 = 0; x1 = P.n + 1; } else { x0 = P.x[0]; x1 = P.x[1]; }
    var y0 = P.y[0], y1 = P.y[1];
    function X(x){ return L + (x - x0) / (x1 - x0) * (W - L - R); }
    function Y(y){ return T + (y1 - y) / (y1 - y0) * (H - T - B); }
    var zy = Y(Math.max(y0, Math.min(0, y1)));
    el('line', {x1: L, y1: zy, x2: W - R, y2: zy, 'class': 'fax'}, svg);
    el('line', {x1: L, y1: T, x2: L, y2: H - B, 'class': 'fax'}, svg);
    function tick(y, txt){ el('line', {x1: L - 4, y1: Y(y), x2: L, y2: Y(y), 'class': 'fax'}, svg); var tx = el('text', {x: L - 7, y: Y(y) + 4, 'text-anchor': 'end', 'class': 'ftxt'}, svg); tx.textContent = txt; }
    function xt(x, txt){ var tx = el('text', {x: X(x), y: H - 8, 'text-anchor': 'middle', 'class': 'ftxt'}, svg); tx.textContent = txt; }
    if(P.kind === 'seq'){
      tick(1, '1');
      (P.ghost || []).forEach(function(p){ el('line', {x1: X(p[0]), y1: Y(0), x2: X(p[0]), y2: Y(p[1]), 'class': 'fghost'}, svg); });
      (P.stems2 || []).forEach(function(p){ if(!p[1]) return; el('line', {x1: X(p[0]) + 3, y1: Y(0), x2: X(p[0]) + 3, y2: Y(p[1]), 'class': 'fstem2'}, svg); el('circle', {cx: X(p[0]) + 3, cy: Y(p[1]), r: 3, 'class': 'fdot2'}, svg); });
      P.stems.forEach(function(p){ el('line', {x1: X(p[0]), y1: Y(0), x2: X(p[0]), y2: Y(p[1]), 'class': 'fstem'}, svg); el('circle', {cx: X(p[0]), cy: Y(p[1]), r: 3.2, 'class': 'fdot'}, svg); });
      [1, 5, 10, 15, 20, 25, 30].forEach(function(k){ if(k <= P.n) xt(k, String(k)); });
    } else {
      if(y1 > 2.5){ var st = y1 > 15 ? 5 : 2; for(var yy = st; yy < y1; yy += st) tick(yy, String(yy)); } else { tick(1, '1'); if(y0 < 0) tick(-1, '−1'); }
      (P.dashed || []).forEach(function(seg){ el('polyline', {points: seg.map(function(p){ return X(p[0]) + ',' + Y(p[1]); }).join(' '), 'class': 'fl2'}, svg); });
      P.segs.forEach(function(seg){ el('polyline', {points: seg.map(function(p){ return X(p[0]) + ',' + Y(p[1]); }).join(' '), 'class': 'fl'}, svg); });
      if(P.xt){ P.xt.forEach(function(q){ xt(q[0], q[1]); }); }
      else if(x0 === 0 && x1 === 1){ xt(0, '0'); xt(1, '1'); }
      else if(x0 === -1){ xt(-1, '−1'); xt(0, 'x₀'); xt(1, '1'); }
      else { xt(0, '0'); xt(Math.PI, 'π'); xt(2*Math.PI, '2π'); }
    }
    fout.textContent = F.lab(v);
    finfo.textContent = F.info ? F.info(v) : '';
  }
  function placeFig(){
    if(!figAnchor) return;
    var r = figAnchor.getBoundingClientRect(), w = figpop.offsetWidth, h = figpop.offsetHeight;
    var left = Math.min(Math.max(8, r.left - 40), window.innerWidth - w - 8);
    var top = r.bottom + 8;
    if(top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
    figpop.style.left = left + 'px'; figpop.style.top = top + 'px';
  }
  function openFig(name, anchor){
    var F = FIGS[name]; if(!F) return;
    curFig = name; figAnchor = anchor;
    ftitle.textContent = F.title;
    frange.min = F.min; frange.max = F.max; frange.step = 1; frange.value = F.start;
    fcap.textContent = F.cap;
    drawFig();
    figpop.classList.add('on');
    math(ftitle); math(fcap);
    placeFig();
  }
  function closeFig(){ figpop.classList.remove('on'); curFig = null; figAnchor = null; }
  frange.addEventListener('input', drawFig);
  figpop.querySelector('.fx').addEventListener('click', closeFig);
  document.addEventListener('click', function(e){
    var b = e.target.closest('.figbtn');
    if(b){ e.preventDefault(); e.stopPropagation(); if(curFig === b.dataset.fig && figAnchor === b) closeFig(); else openFig(b.dataset.fig, b); return; }
    if(curFig && !e.target.closest('#figpop')) closeFig();
  }, true);
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && curFig) closeFig(); });
  window.addEventListener('resize', placeFig);

  function initialHash(){
    var h = (location.hash || '').slice(1);
    if(h === 'map' || h === 'toolbox' || h === 'exercises'){ if(h !== curTab) setTab(h); return; }
    if(h && document.getElementById(h)) go(h, false);
  }
  (function(){ var h = (location.hash || '').slice(1);
    if(h === 'toolbox' || h.indexOf('tb-') === 0) setTab('toolbox');
    else if(h === 'exercises' || /^(e\d+-\d+|part-\d+)$/.test(h)) setTab('exercises'); })();
  math(document.querySelector('.course-side'));
  draw();
  initialHash();
  // Once the fonts are there, everything has its final size.
  document.fonts.ready.then(function(){ rows(); if(!stack.length) initialHash(); });
  window.addEventListener('hashchange', function(){ initialHash(); });
})();
