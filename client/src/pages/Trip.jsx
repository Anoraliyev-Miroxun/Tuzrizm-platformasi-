import { ArrowDown, ArrowUp, CalendarRange, ExternalLink, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { pick, useI18n } from '../i18n.js';
import MapView from '../MapView.jsx';
import { CatBadge, Cover, Empty, OpenDot, useAuth, useFormat } from '../ui.jsx';
import { LoginNeeded } from './Favorites.jsx';

const hav = (a, b) => {
  const R = 6371, r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export default function Trip() {
  const { t, lang } = useI18n();
  const { user, loading } = useAuth();
  const f = useFormat();
  const [items, setItems] = useState(null);
  const [hover, setHover] = useState(null);
  useEffect(() => { if (user) api.get('/trip').then((d) => setItems(d.items)); }, [user]);

  const days = useMemo(() => {
    const m = new Map();
    (items || []).forEach((it) => { if (!m.has(it.day)) m.set(it.day, []); m.get(it.day).push(it); });
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [items]);

  if (loading) return null;
  if (!user) return <LoginNeeded />;

  const save = async (next) => {
    setItems(next);
    const d = await api.post('/trip/reorder', { items: next.map((x) => ({ id: x.id, day: x.day })) });
    setItems(d.items);
  };
  const move = (it, dir) => {
    const list = [...items];
    const same = list.filter((x) => x.day === it.day);
    const i = same.indexOf(it);
    const j = i + dir;
    if (j < 0 || j >= same.length) return;
    [same[i], same[j]] = [same[j], same[i]];
    save([...list.filter((x) => x.day < it.day), ...same, ...list.filter((x) => x.day > it.day)]);
  };
  const setDay = (it, day) => save(items.map((x) => (x.id === it.id ? { ...x, day } : x)).sort((a, b) => a.day - b.day));
  const remove = async (it) => setItems((await api.del(`/trip/${it.id}`)).items);

  const maxDay = Math.max(1, ...(items || []).map((x) => x.day)) + 1;
  const ordered = days.flatMap(([, list]) => list);
  const line = ordered.map((x) => [x.lat, x.lng]);
  const total = ordered.reduce((s, x, i) => (i ? s + hav(ordered[i - 1], x) : 0), 0);

  return (
    <main className="page">
      <h1 className="page-title"><CalendarRange size={26} /> {t('trip')}</h1>
      {items && !items.length && (
        <>
          <Empty title={t('empty_trip')} hint={t('empty_trip_hint')} icon={<CalendarRange size={36} />} />
          <div className="center-row"><Link className="btn primary" to="/">{t('explore')}</Link></div>
        </>
      )}
      {items?.length > 0 && (
        <div className="split">
          <div>
            <p className="muted">{t('total_distance')}: <b>{f.dist(total)}</b></p>
            {days.map(([day, list]) => {
              const gUrl = 'https://www.google.com/maps/dir/' + list.map((x) => `${x.lat},${x.lng}`).join('/');
              return (
                <section key={day} className="day-block">
                  <header>
                    <h2>{day}-{t('day')}</h2>
                    {list.length > 0 && <a className="link-btn" href={gUrl} target="_blank" rel="noopener noreferrer">{t('open_route_day')} <ExternalLink size={13} /></a>}
                  </header>
                  <ol className="trip-list">
                    {list.map((it, i) => (
                      <li key={it.id} onMouseEnter={() => setHover(it.id)} onMouseLeave={() => setHover(null)}>
                        <span className="trip-n">{i + 1}</span>
                        <Link to={`/joy/${it.slug}`} className="trip-img"><Cover src={it.photo} cat={it.category} alt="" /></Link>
                        <div className="trip-body">
                          <Link to={`/joy/${it.slug}`}><b>{pick(it.name, lang)}</b></Link>
                          <div className="pcard-meta"><CatBadge cat={it.category} /><OpenDot state={it.open} />
                            {i > 0 && <span className="muted small">+{f.dist(hav(list[i - 1], it))}</span>}</div>
                        </div>
                        <div className="trip-tools">
                          <select value={it.day} onChange={(e) => setDay(it, Number(e.target.value))} aria-label={t('move_day')}>
                            {Array.from({ length: maxDay }, (_, k) => <option key={k + 1} value={k + 1}>{k + 1}-{t('day')}</option>)}
                          </select>
                          <button className="icon-btn" onClick={() => move(it, -1)} disabled={i === 0} aria-label="Yuqoriga"><ArrowUp size={16} /></button>
                          <button className="icon-btn" onClick={() => move(it, 1)} disabled={i === list.length - 1} aria-label="Pastga"><ArrowDown size={16} /></button>
                          <button className="icon-btn danger" onClick={() => remove(it)} aria-label={t('remove')}><Trash2 size={16} /></button>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              );
            })}
          </div>
          <div className="sticky-map"><MapView places={ordered} hoverId={hover} polyline={line} fitKey={ordered.length} className="map-md" /></div>
        </div>
      )}
    </main>
  );
}
