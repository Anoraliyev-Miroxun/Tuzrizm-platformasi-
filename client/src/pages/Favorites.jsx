import { Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.js';
import MapView from '../MapView.jsx';
import { Empty, PlaceCard, useAuth } from '../ui.jsx';

export function LoginNeeded() {
  const { t } = useI18n();
  return (
    <main className="page narrow">
      <Empty title={t('login_needed')} hint={t('join_sub')} icon={<Heart size={36} />} />
      <div className="center-row">
        <Link className="btn primary" to="/kirish" state={{ from: window.location.pathname }}>{t('login')}</Link>
        <Link className="btn ghost" to="/royxat" state={{ from: window.location.pathname }}>{t('register')}</Link>
      </div>
    </main>
  );
}

export default function Favorites() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const [items, setItems] = useState(null);
  const [hover, setHover] = useState(null);
  useEffect(() => { if (user) api.get('/favorites').then((d) => setItems(d.items)); }, [user]);
  if (loading) return null;
  if (!user) return <LoginNeeded />;
  return (
    <main className="page">
      <h1 className="page-title"><Heart size={26} /> {t('favorites')}</h1>
      {items && !items.length && <Empty title={t('empty_fav')} hint={t('empty_fav_hint')} icon={<Heart size={36} />} />}
      {items?.length > 0 && (
        <div className="split">
          <div className="grid-cards">{items.map((p) => <PlaceCard key={p.id} p={p} onHover={setHover} />)}</div>
          <div className="sticky-map"><MapView places={items} hoverId={hover} fitKey={items.length} className="map-md" /></div>
        </div>
      )}
    </main>
  );
}
