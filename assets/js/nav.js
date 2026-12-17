/* ══════════════════════════════════════════════════════════════════
   deepu-life — <deepu-nav> web component
   Single source of truth for the site nav: the pill row (mobile-only
   now), the persistent left sidebar (desktop), the mobile hamburger
   drawer, and the Public/Private grouping. Every page just drops in
   <deepu-nav active="key"></deepu-nav> — add a new page here once and
   it shows up everywhere, instead of hand-editing every HTML file's
   copy-pasted nav block.
═══════════════════════════════════════════════════════════════════ */
(() => {
  const LINKS = [
    { key: 'index',    href: 'index.html',                 icon: '🏠', label: 'Home',          group: 'public' },
    { key: 'run',      href: 'run.html',                    icon: '🏃', label: 'Run',           group: 'public',  desc: 'Race log, pace and timeline' },
    { key: 'read',     href: 'read.html',                   icon: '📚', label: 'Read',          group: 'public',  desc: 'Book list and saved quotes' },
    { key: 'todo',     href: 'todo.html',                   icon: '✅', label: 'To-Do',         group: 'public',  desc: 'Checklists, saved on this device' },
    { key: 'tripitems',href: 'trip-items.html',             icon: '✈️', label: 'Trip Items',    group: 'public',  desc: 'Packing checklists — tap to tick off' },
    { key: 'quotes',   href: 'quotes.html',                 icon: '💬', label: 'Quotes',        group: 'public',  desc: 'Quotes worth keeping' },
    { key: 'school',   href: '2026_school.html',            icon: '🏫', label: 'School',        group: 'public',  desc: 'Timings, menu, homework and notices' },
    { key: 'exam',     href: 'exam.html',                   icon: '🧮', label: 'Exams',         group: 'public',  desc: 'Practice tests, auto-scored' },
    { key: 'food',     href: 'food.html',                   icon: '🍽️', label: 'Food',          group: 'public',  desc: 'Run-day fuel, fish and eating out' },
    { key: 'eats',     href: 'eats.html',                   icon: '🍛', label: 'Eats',          group: 'public',  desc: 'Photo log of everything I ate' },
    { key: 'piepoints',href: 'https://pie-pulse-play.lovable.app', icon: '🥧', label: 'PiePoints', group: 'public',  desc: 'Score tracker, opens in new tab', external: true },
    { key: 'archive',  href: 'archive.html',                icon: '🗄️', label: 'Archive',       group: 'public',  desc: 'Past pages, kept with their dates' },
    { key: 'kid',      href: 'kid-private.html',            icon: '🎒', label: 'Kid',           group: 'private', desc: 'Report cards and CA results' },
    { key: 'races',    href: 'races-private.html',          icon: '🏅', label: 'Races',         group: 'private', desc: 'Race results, certificates and splits' },
    { key: 'health',   href: 'health-private.html',         icon: '🩺', label: 'Health',        group: 'private', desc: 'Vitals, labs and trend flags' },
    { key: 'results',  href: 'results-private.html',        icon: '🎓', label: 'BEd Results',   group: 'private', desc: 'Semester results, subject by subject' },
    { key: 'apple',    href: 'apple-health-private.html',   icon: '🍎', label: 'Apple Health',  group: 'private', desc: 'Activity, sleep and heart trends' },
    { key: 'bucket',   href: 'bucket-private.html',         icon: '✶', label: 'Bucket List',   group: 'private', desc: 'Life list as constellations' },
    { key: 'carnatic', href: 'carnatic-private.html',       icon: '🎙️', label: 'Carnatic',      group: 'private', desc: 'Vocal journey at Artium' },
    { key: 'ideas',    href: 'ideas-private.html',          icon: '💡', label: 'Ideas',         group: 'private', desc: 'Ideas and projects, with verdicts' },
    { key: 'goals',    href: 'health-goals-private.html',   icon: '🎯', label: 'Health Goals',  group: 'private', desc: 'Friends’ health goals for Dec 2027' },
    { key: 'gifts',    href: 'gifts-private.html',          icon: '🎁', label: 'Gifts',         group: 'private', desc: 'December book gifts, year by year' },
    { key: 'trips',    href: 'trips-private.html',          icon: '🧳', label: 'Trips',         group: 'private', desc: 'Group trips from Splitwise, across years' },
    { key: 'travel',   href: 'travel-private.html',         icon: '🚇', label: 'Travel',        group: 'private', desc: 'Where I went: network, map and calendar' },
    { key: 'passport', href: 'passport-private.html',       icon: '🛂', label: 'Passport',      group: 'private', desc: 'Rail, Road and Sky passports, a stamp per journey' },
    { key: 'embers',   href: 'embers-tides-private.html',   icon: '🔥', label: 'Embers',        group: 'private', desc: 'Coded intake index' },
  ];
  /* Archived pages: out of the main nav, listed on archive.html (newest
     first). Each archived page uses <deepu-nav active="archive"> so the
     Archive link lights up. To archive another page: rename it to
     name-dd-mon-yyyy.html, leave a redirect stub at the old name, move its
     LINKS entry here with the date. */
  const ARCHIVE = [
    { key: 'marathon', href: 'half-marathon-05-dec-2026.html', icon: '🏅', label: 'Half Marathon', date: '2026-12-05', desc: 'Training plan and countdown for the Pune half marathon' },
    { key: 'cycle',    href: 'cycling-25-apr-2026.html',       icon: '🚴', label: 'Cycling',       date: '2026-04-25', desc: 'Ride log and the 25 km virtual race training plan' },
  ];
  window.DEEPU_ARCHIVE = ARCHIVE;

  /* Private links show only once you've signed in on this browser (see
     auth.js). That keeps the nav tidy for visitors; it isn't the lock —
     the private Sheets are shared only with you. */
  const known = () => { try { return localStorage.getItem('deepu.me') === '1'; } catch { return false; } };
  const visible = () => LINKS.filter(l => l.group !== 'private' || known());

  // index.html builds its launcher cards from this same list.
  window.DEEPU_LINKS = visible();

  /* One sign-in for the whole site: make sure auth.js is on every page.
     Private pages load it themselves straight after Google's script (it
     must wrap the token client before the page builds one), so wait for
     the parser to finish before deciding it's missing. */
  const ensureAuth = () => {
    if (window.DeepuAuth || document.querySelector('script[src$="assets/js/auth.js"]')) return;
    const el = document.createElement('script');
    el.src = 'assets/js/auth.js';
    document.head.appendChild(el);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureAuth);
  else ensureAuth();

  function pillHTML(link, active) {
    const isActive = link.key === active;
    const ext = link.external ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${link.href}" class="nav-pill${isActive ? ' active' : ''}"${isActive ? ' aria-current="page"' : ''}${ext}>${link.icon} ${link.label}</a>`;
  }

  function groupHTML(group, label, active) {
    if (group === 'private' && !known()) return '';
    const items = visible().filter(l => l.group === group).map(l => pillHTML(l, active)).join('');
    return `<div class="nav-drawer-group">
      <div class="nav-drawer-label">${label}</div>
      <div class="nav-drawer-list">${items}</div>
    </div>`;
  }

  class DeepuNav extends HTMLElement {
    connectedCallback() {
      // Page-specific extras (e.g. todo.html's Trash button) authored as
      // light-dom children of <deepu-nav> get slotted into .nav-right.
      if (this._extra === undefined) this._extra = this.innerHTML.trim();
      this._render();
      if (!this._listening) {
        this._listening = true;
        window.addEventListener('deepu-auth', () => this._render());
      }
    }

    _render() {
      const active = this.getAttribute('active') || '';
      const extra = this._extra;
      const signedIn = known();

      this.innerHTML = `
<nav aria-label="Primary">
  <a class="nav-logo" href="index.html">deepu<span>-life</span></a>
  <div class="nav-right">
    <div class="nav-pills">${visible().map(l => pillHTML(l, active)).join('')}</div>
    ${extra}
    <button class="theme-toggle" aria-label="Toggle theme" title="Toggle theme">☀️</button>
    <button class="theme-toggle nav-auth" type="button" aria-label="${signedIn ? 'Sign out' : 'Sign in'}" title="${signedIn ? 'Signed in — tap to sign out' : 'Sign in to see private pages'}">${signedIn ? '🔓' : '🔑'}</button>
    <button class="nav-toggle" aria-label="Menu" aria-expanded="false">☰</button>
  </div>
</nav>
<div class="nav-drawer-backdrop"></div>
<div class="nav-drawer">
  <div class="nav-drawer-inner">
    ${groupHTML('public', 'Public', active)}
    ${groupHTML('private', '🔒 Private', active)}
  </div>
</div>
<aside class="nav-sidebar" aria-label="Sections">
  <div class="nav-sidebar-inner">
    ${groupHTML('public', 'Public', active)}
    ${groupHTML('private', '🔒 Private', active)}
  </div>
</aside>`.trim();

      this._wireDrawer();
      this._wireAuth(signedIn);
      // theme.js wires the theme button once on load; a re-render (after
      // signing in from the nav) replaces it, so wire the new one here.
      // The 🔑 button sits after it, so theme.js's querySelector still
      // finds the theme button first.
      if (this._rendered && typeof toggleTheme === 'function') {
        const t = this.querySelector('.theme-toggle:not(.nav-auth)');
        if (t) t.addEventListener('click', toggleTheme);
        if (typeof applyTheme === 'function') applyTheme(document.documentElement.dataset.theme || 'dark');
      }
      this._rendered = true;
    }

    _wireAuth(signedIn) {
      const btn = this.querySelector('.nav-auth');
      if (!btn) return;
      btn.addEventListener('click', async () => {
        if (!window.DeepuAuth) { alert('Sign-in is still loading — try again in a moment.'); return; }
        if (signedIn) {
          if (!confirm('Sign out of the private pages on this browser?')) return;
          DeepuAuth.signOut();
          location.reload();
          return;
        }
        try {
          await DeepuAuth.signIn();
          // Public pages (and Home's cards) were built without the private
          // links — reload to show them. Private pages unlock in place.
          if (!DeepuAuth.pageClients()) location.reload();
        } catch (e) { alert(e.message); }
      });
    }

    _wireDrawer() {
      const toggle = this.querySelector('.nav-toggle');
      const drawer = this.querySelector('.nav-drawer');
      const backdrop = this.querySelector('.nav-drawer-backdrop');
      if (!toggle || !drawer) return;

      const close = () => {
        drawer.classList.remove('open');
        if (backdrop) backdrop.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      };
      const open = () => {
        drawer.classList.add('open');
        if (backdrop) backdrop.classList.add('open');
        toggle.setAttribute('aria-expanded', 'true');
      };

      toggle.addEventListener('click', () => {
        drawer.classList.contains('open') ? close() : open();
      });
      if (backdrop) backdrop.addEventListener('click', close);
      drawer.addEventListener('click', (e) => { if (e.target.closest('a,button')) close(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    }
  }

  customElements.define('deepu-nav', DeepuNav);
})();
