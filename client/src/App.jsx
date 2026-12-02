import { CalendarRange, Compass, Globe, Heart, Info, LogOut, Menu, Settings, UserRound, X } from 'lucide-react';
import { lazy, Suspense, useContext, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api.js';
import { I18nCtx, LANGS, makeT, RTL } from './i18n.js';
import Explore from './pages/Explore.jsx';
import { AuthCtx } from './ui.jsx';

const Place = lazy(() => import('./pages/Place.jsx'));
const Favorites = lazy(() => import('./pages/Favorites.jsx'));
const Trip = lazy(() => import('./pages/Trip.jsx'));
const Auth = lazy(() => import('./pages/Auth.jsx'));
const InfoPage = lazy(() => import('./pages/Info.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const RoutePage = lazy(() => import('./pages/Route.jsx'));

const readLang = () => {
  try {
    const l = localStorage.getItem('lang');
    if (l && LANGS[l]) return l;
  } catch { /* ignore */ }
  // Brauzer tillari ro'yxatidan birinchi mos kelganini tanlaymiz
  for (const l of navigator.languages || [navigator.language || 'uz']) {
    const c = String(l).slice(0, 2).toLowerCase();
    if (LANGS[c]) return c;
  }
  return 'uz';
};

function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Sayyoh — bosh sahifa">
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#14b8a6" /><stop offset="1" stopColor="#1d4ed8" /></linearGradient></defs>
        <path d="M16 2c-6 0-10 4.3-10 10 0 7.4 10 18 10 18s10-10.6 10-18C26 6.3 22 2 16 2z" fill="url(#lg)" />
        <path d="M10.5 14.5c0-3.3 2.4-5.8 5.5-5.8s5.5 2.5 5.5 5.8" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M12.3 15v3.2M19.7 15v3.2M16 12.2v6" stroke="#fde68a" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span>Sayyoh<b>.uz</b></span>
    </Link>
  );
}

function Header() {
  const { t, lang, setLang } = useI18nValue();
  const { user, setUser } = useAuthValue();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const logout = async () => { await api.post('/auth/logout'); setUser(null); };
  const links = [
    { to: '/', icon: <Compass size={18} />, label: t('explore'), end: true },
    { to: '/sevimlilar', icon: <Heart size={18} />, label: t('favorites') },
    { to: '/sayohat', icon: <CalendarRange size={18} />, label: t('trip') },
    { to: '/foydali', icon: <Info size={18} />, label: t('info') },
  ];
  if (user?.role === 'admin') links.push({ to: '/admin', icon: <Settings size={18} />, label: t('admin') });
  return (
    <header className="header">
      <Logo />
      <nav className={`nav ${open ? 'open' : ''}`} aria-label={t('menu')}>
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className="nav-link">{l.icon}<span>{l.label}</span></NavLink>
        ))}
        <div className="nav-mobile-extra">
          <LangSelect lang={lang} setLang={setLang} />
          {user ? <button className="btn ghost" onClick={logout}><LogOut size={16} /> {t('logout')}</button>
            : <Link to="/kirish" className="btn primary">{t('login')}</Link>}
        </div>
      </nav>
      <div className="header-right">
        <LangSelect lang={lang} setLang={setLang} />
        {user ? (
          <div className="user-pill">
            <span className="avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-name">{user.name}</span>
            <button className="icon-btn" onClick={logout} title={t('logout')} aria-label={t('logout')}><LogOut size={16} /></button>
          </div>
        ) : (
          <>
            <Link to="/kirish" className="btn ghost"><UserRound size={16} /> {t('login')}</Link>
            <Link to="/royxat" className="btn primary hide-sm">{t('register')}</Link>
          </>
        )}
        <button className="icon-btn burger" onClick={() => setOpen((v) => !v)} aria-label={t('menu')} aria-expanded={open}>
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </header>
  );
}

export function LangSelect({ lang, setLang }) {
  const { t } = useI18nValue();
  return (
    <label className="lang-select" title={t('lang')}>
      <Globe size={16} aria-hidden="true" />
      <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('lang')}>
        {Object.entries(LANGS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
      </select>
    </label>
  );
}

// Kontekst qiymatlarini olish uchun kichik yordamchilar
const useI18nValue = () => useContext(I18nCtx);
const useAuthValue = () => useContext(AuthCtx);

export default function App() {
  const [lang, setLangState] = useState(readLang);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const setLang = (l) => {
    setLangState(l);
    try { localStorage.setItem('lang', l); } catch { /* ignore */ }
    if (user) api.patch('/auth/me', { lang: l }).catch(() => {});
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL.has(lang) ? 'rtl' : 'ltr';
  }, [lang]);
  useEffect(() => {
    api.get('/auth/me').then((d) => setUser(d.user)).catch(() => {}).finally(() => setLoading(false));
  }, []);
  const i18n = useMemo(() => ({ lang, setLang, t: makeT(lang) }), [lang, user]); // eslint-disable-line react-hooks/exhaustive-deps
  const auth = useMemo(() => ({ user, setUser, loading }), [user, loading]);

  return (
    <I18nCtx.Provider value={i18n}>
      <AuthCtx.Provider value={auth}>
        <div className="app">
          <Header />
          <Suspense fallback={<div className="page-loading">{i18n.t('loading')}</div>}>
            <Routes>
              <Route path="/" element={<Explore />} />
              <Route path="/joy/:slug" element={<Place />} />
              <Route path="/yol/:slug" element={<RoutePage />} />
              <Route path="/sevimlilar" element={<Favorites />} />
              <Route path="/sayohat" element={<Trip />} />
              <Route path="/foydali" element={<InfoPage />} />
              <Route path="/kirish" element={<Auth mode="login" />} />
              <Route path="/royxat" element={<Auth mode="register" />} />
              <Route path="/admin/*" element={<Admin />} />
              <Route path="*" element={<div className="page narrow"><h1>404</h1><Link to="/">← {i18n.t('explore')}</Link></div>} />
            </Routes>
          </Suspense>
        </div>
      </AuthCtx.Provider>
    </I18nCtx.Provider>
  );
}
