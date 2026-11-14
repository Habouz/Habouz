(function () {
  const root = document.documentElement;
  root.classList.add('js');

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  };

  document.addEventListener('DOMContentLoaded', () => {
    // Footer year
    document.querySelectorAll('[data-year]').forEach(el => (el.textContent = new Date().getFullYear()));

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
    const setMenu = open => {
      header.classList.toggle('menu-open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
    };
    if (header && menuBtn) {
      menuBtn.addEventListener('click', () => setMenu(!header.classList.contains('menu-open')));
      document.addEventListener('click', e => { if (!header.contains(e.target)) setMenu(false); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
      header.querySelectorAll('.nav-link').forEach(a => a.addEventListener('click', () => setMenu(false)));
    }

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
      const norm = str => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const index = new Map(items.map(el => [el, {
        tags: (el.dataset.tags || '').split(/\s+/).filter(Boolean),
        text: norm(el.textContent + ' ' + (el.dataset.keywords || '')),
      }]));

      const syncUrl = () => {
        const url = new URL(location.href);
        const q = search.value.trim();
        q ? url.searchParams.set('q', q) : url.searchParams.delete('q');
        active.size ? url.searchParams.set('tags', [...active].join(',')) : url.searchParams.delete('tags');
        history.replaceState(null, '', url);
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
      // "/" jumps to the search box
      document.addEventListener('keydown', e => {
        const typing = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable;
        if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); search.focus(); }
      });

      apply();
    }
  });
})();
