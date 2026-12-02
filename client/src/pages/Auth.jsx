import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.js';
import { useAuth } from '../ui.jsx';

export default function Auth({ mode }) {
  const { t, lang } = useI18n();
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const from = loc.state?.from || '/';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={from} replace />;
  const isReg = mode === 'register';
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const d = await api.post(isReg ? '/auth/register' : '/auth/login', { ...form, lang });
      setUser(d.user);
      navigate(from, { replace: true });
    } catch (ex) {
      // Server xato kodini foydalanuvchi tiliga o'giramiz
      const code = ex.data?.error;
      const key = { name: 'err_name', email: 'err_email', password: 'err_password', exists: 'err_exists', invalid: 'err_invalid' }[code]
        || (ex.status === 429 ? 'err_many' : null);
      setErr(key ? t(key) : t('error'));
    } finally { setBusy(false); }
  };
  return (
    <main className="auth-page">
      <div className="auth-art" aria-hidden="true">
        <div className="tile-pattern" />
        <div className="auth-art-text">
          <h2>{t('join_title')}</h2>
          <p>{t('join_sub')}</p>
          <ul><li>♥ {t('favorites')}</li><li>🗓 {t('trip')}</li><li>★ {t('reviews')}</li></ul>
        </div>
      </div>
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>{isReg ? t('register') : t('welcome_back')}</h1>
        {isReg && (
          <label>{t('name')}<input value={form.name} onChange={set('name')} autoComplete="name" required minLength={2} maxLength={60} /></label>
        )}
        <label>{t('email')}<input type="email" value={form.email} onChange={set('email')} autoComplete="email" required /></label>
        <label>{t('password')}
          <input type="password" value={form.password} onChange={set('password')} autoComplete={isReg ? 'new-password' : 'current-password'} required minLength={8} />
          {isReg && <small className="muted">{t('password_hint')}</small>}
        </label>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? '…' : isReg ? t('register') : t('login')}</button>
        <p className="muted center">
          {isReg ? t('have_account') : t('no_account')}{' '}
          <Link to={isReg ? '/kirish' : '/royxat'} state={loc.state}>{isReg ? t('login') : t('register')}</Link>
        </p>
      </form>
    </main>
  );
}
