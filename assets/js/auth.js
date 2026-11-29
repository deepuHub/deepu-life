/* ══════════════════════════════════════════════════════════════════
   deepu-life — one sign-in for every private page
   Every private page still builds its own Google token client the way
   it always has. This file wraps google.accounts.oauth2.initTokenClient
   so they all share one token:

   • The token Google returns is kept in localStorage with its expiry,
     so the next page (or a new tab) is signed in without asking again.
   • Every client asks for the union of what any page needs, so a token
     from one page is good for the others. Eats asks for Drive on top;
     that is only requested the first time it is actually needed.
   • When the token runs out (Google gives about an hour), the page's
     own Sign in button asks again — one tap, no account picker.

   This is convenience, not protection. The token can only read what
   your Google account can, and the Sheets themselves are shared only
   with you; hiding the private links in the nav is tidiness.

   Load it straight after the Google sign-in script:
     <script src="https://accounts.google.com/gsi/client"></script>
     <script src="assets/js/auth.js"></script>
   nav.js also loads it (and the Google script) on public pages, for the
   🔑 button in the nav.
═══════════════════════════════════════════════════════════════════ */
(() => {
  if (window.DeepuAuth) return;

  const CLIENT_ID = '501650994787-u2dosea47cv134ohefsjbskj6rc6qo5u.apps.googleusercontent.com';
  const BASE      = 'https://www.googleapis.com/auth/spreadsheets';
  const KEY_TOKEN = 'deepu.auth';   // { token, exp, scope }
  const KEY_ME    = 'deepu.me';     // '1' once signed in, until Sign out
  const GSI_SRC   = 'https://accounts.google.com/gsi/client';

  const store = {
    get(k)    { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
    del(k)    { try { localStorage.removeItem(k); } catch { /* private mode */ } },
  };

  const split = s => String(s || '').split(/\s+/).filter(Boolean);
  // A full scope covers its read-only twin.
  const covered = (granted, want) =>
    granted.includes(want) || granted.includes(want.replace(/\.readonly$/, ''));

  function saved() {
    try {
      const s = JSON.parse(store.get(KEY_TOKEN) || 'null');
      if (s && s.token && s.exp > Date.now() + 60e3) return s;   // keep a minute's margin
    } catch { /* fall through */ }
    return null;
  }
  const covers = (s, wants) => !!s && wants.every(w => covered(split(s.scope), w));

  function save(resp) {
    const scope = resp.scope || BASE;
    const ttl = (Number(resp.expires_in) || 3600) * 1000;
    store.set(KEY_TOKEN, JSON.stringify({ token: resp.access_token, exp: Date.now() + ttl, scope }));
    store.set(KEY_ME, '1');
  }
  const asResponse = s => ({
    access_token: s.token,
    scope: s.scope,
    token_type: 'Bearer',
    expires_in: Math.floor((s.exp - Date.now()) / 1000),
  });

  /* Every wrapped client on this page. A token that arrives through any
     of them (or the nav button) is handed to the rest, so signing in
     from the nav also unlocks the page you are on. */
  const clients = [];
  function broadcast(from) {
    const s = saved();
    for (const c of clients) {
      if (c !== from && covers(s, c.wants) && typeof c.callback === 'function') {
        try { c.callback(asResponse(s)); } catch (e) { console.error(e); }
      }
    }
    window.dispatchEvent(new CustomEvent('deepu-auth', { detail: { signedIn: !!s } }));
  }

  function patch() {
    const oauth2 = window.google && google.accounts && google.accounts.oauth2;
    if (!oauth2 || oauth2.__deepu) return !!oauth2;
    const original = oauth2.initTokenClient.bind(oauth2);

    oauth2.initTokenClient = cfg => {
      const wants = split(cfg.scope).length ? split(cfg.scope) : [BASE];
      // Ask for everything already granted plus what this page needs,
      // upgraded to full Sheets so one token serves every page.
      const ask = new Set([BASE, ...split((saved() || {}).scope), ...wants.map(w => w.replace(/spreadsheets\.readonly$/, 'spreadsheets'))]);

      const wrapper = {
        wants,
        callback: cfg.callback,
        requestAccessToken(opts = {}) {
          const s = saved();
          if (covers(s, wants)) { setTimeout(() => wrapper.callback && wrapper.callback(asResponse(s)), 0); return; }
          real.requestAccessToken(opts);
        },
      };
      const real = original({
        ...cfg,
        client_id: cfg.client_id || CLIENT_ID,
        scope: [...ask].join(' '),
        include_granted_scopes: true,
        callback: resp => {
          if (resp && resp.access_token) save(resp);
          if (typeof wrapper.callback === 'function') wrapper.callback(resp);
          if (resp && resp.access_token) broadcast(wrapper);
        },
      });
      clients.push(wrapper);

      // Already signed in on another page: unlock this one straight away.
      const s = saved();
      if (covers(s, wants)) setTimeout(() => wrapper.callback && wrapper.callback(asResponse(s)), 0);
      return wrapper;
    };
    oauth2.__deepu = true;
    return true;
  }

  // The Google script may load before or after this one (some pages load it async).
  if (!patch()) {
    const prev = window.onGoogleLibraryLoad;
    window.onGoogleLibraryLoad = function () { patch(); if (typeof prev === 'function') prev.apply(this, arguments); };
    const t = setInterval(() => { if (patch()) clearInterval(t); }, 50);
    setTimeout(() => clearInterval(t), 20000);
    if (!document.querySelector(`script[src^="${GSI_SRC}"]`)) {
      const el = document.createElement('script');
      el.src = GSI_SRC; el.async = true;
      document.head.appendChild(el);
    }
  }

  let navClient = null;
  window.DeepuAuth = {
    /** Signed in at some point and not signed out — decides whether the nav shows private links. */
    known: () => store.get(KEY_ME) === '1',
    /** A live token, or null. */
    token: () => (saved() || {}).token || null,
    /** For the nav's 🔑 button. Resolves once a token is in hand. */
    signIn() {
      return new Promise((resolve, reject) => {
        if (!patch()) return reject(new Error('Google sign-in is still loading — try again in a moment.'));
        navClient = navClient || google.accounts.oauth2.initTokenClient({ scope: BASE, callback: () => {} });
        navClient.callback = r => (r && r.access_token ? resolve(r) : reject(new Error('Sign-in was cancelled.')));
        navClient.requestAccessToken({ prompt: '' });
      });
    },
    signOut() {
      const t = this.token();
      store.del(KEY_TOKEN);
      store.del(KEY_ME);
      try { if (t && window.google && google.accounts) google.accounts.oauth2.revoke(t, () => {}); } catch { /* best effort */ }
      window.dispatchEvent(new CustomEvent('deepu-auth', { detail: { signedIn: false } }));
    },
    /** How many token clients this page set up — 0 on public pages. */
    pageClients: () => clients.filter(c => c !== navClient).length,
  };
})();
