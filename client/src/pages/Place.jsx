import {
  ArrowLeft, CalendarPlus, CalendarCheck, ChevronLeft, ChevronRight, Clock, ExternalLink, Globe, Heart, MapPin,
  Navigation, Phone, Share2, Star, Ticket, X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { CITIES_FALLBACK } from '../cities.js';
import { pick, SERVICE_LABELS, useI18n } from '../i18n.js';
import { fmtMin, parseHours, tashkentNow } from '../lib/hours.js';
import MapView from '../MapView.jsx';
import { CatBadge, Cover, PlaceCard, Stars, useAuth, useFormat, useStatusText } from '../ui.jsx';

function Gallery({ photos, name, cat }) {
  const [i, setI] = useState(0);
  const [lb, setLb] = useState(false);
  useEffect(() => {
    if (!lb) return;
    const h = (e) => {
      if (e.key === 'Escape') setLb(false);
      if (e.key === 'ArrowRight') setI((x) => (x + 1) % photos.length);
      if (e.key === 'ArrowLeft') setI((x) => (x - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [lb, photos.length]);
  if (!photos.length) return <div className="gallery"><Cover cat={cat} alt={name} className="gallery-main" /></div>;
  return (
    <div className="gallery">
      <button className="gallery-main-btn" onClick={() => setLb(true)} aria-label="Kattalashtirish">
        <img className="gallery-main" src={photos[i].src} alt={name} />
      </button>
      {photos.length > 1 && (
        <div className="thumbs">
          {photos.map((p, k) => (
            <button key={p.src} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`${k + 1}-rasm`}>
              <img src={p.src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {lb && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setLb(false)}>
          <button className="lb-close" aria-label="Yopish"><X size={26} /></button>
          {photos.length > 1 && <button className="lb-nav l" onClick={(e) => { e.stopPropagation(); setI((x) => (x - 1 + photos.length) % photos.length); }} aria-label="Oldingi"><ChevronLeft size={32} /></button>}
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={photos[i].src} alt={name} />
            {(photos[i].author || photos[i].license) && (
              <figcaption>© {photos[i].author || '—'} {photos[i].license && `· ${photos[i].license}`} {photos[i].page && <a href={photos[i].page} target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>}</figcaption>
            )}
          </figure>
          {photos.length > 1 && <button className="lb-nav r" onClick={(e) => { e.stopPropagation(); setI((x) => (x + 1) % photos.length); }} aria-label="Keyingi"><ChevronRight size={32} /></button>}
        </div>
      )}
    </div>
  );
}

function HoursTable({ hours }) {
  const { t } = useI18n();
  const week = parseHours(hours);
  const today = tashkentNow().day;
  if (!week) return hours ? <p className="mono small">{hours}</p> : <p className="muted">{t('unknown_hours')}</p>;
  return (
    <table className="hours">
      <tbody>
        {week.map((ranges, d) => (
          <tr key={d} className={d === today ? 'today' : ''}>
            <th>{t('days')[d]}</th>
            <td>{ranges.length ? ranges.map(([a, b]) => (a === 0 && b >= 1440 ? '24 soat' : `${fmtMin(a)} – ${fmtMin(b)}`)).join(', ') : <span className="muted">{t('day_off')}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ReviewForm({ slug, onDone, existing }) {
  const { t } = useI18n();
  const [rating, setRating] = useState(existing?.rating || 0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState(existing?.text || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return setErr(t('your_rating') + '?');
    setBusy(true);
    try { await api.post(`/places/${slug}/reviews`, { rating, text }); onDone(); } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <form className="review-form" onSubmit={submit}>
      <div className="rate" role="radiogroup" aria-label={t('your_rating')}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n}`}
            onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => setRating(n)}
            className={(hover || rating) >= n ? 'on' : ''}><Star size={26} fill="currentColor" strokeWidth={0} /></button>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t('review_ph')} rows={3} maxLength={1000} />
      {err && <p className="error">{err}</p>}
      <button className="btn primary" disabled={busy}>{t('send')}</button>
    </form>
  );
}

export default function Place() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const f = useFormat();
  const statusText = useStatusText();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');

  const load = () => api.get(`/places/${slug}`).then(setD).catch((e) => setErr(e.status === 404 ? '404' : t('error')));
  useEffect(() => { setD(null); setErr(''); load(); window.scrollTo(0, 0); }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d) document.title = `${pick(d.place.name, lang)} — Sayyoh.uz`; return () => { document.title = 'Sayyoh.uz'; }; }, [d, lang]);
  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2200); };

  if (err) return <main className="page narrow"><h1>{err === '404' ? '404' : t('error')}</h1><Link to="/">← {t('explore')}</Link></main>;
  if (!d) return <main className="page narrow"><div className="skeleton tall" /><div className="skeleton" /><div className="skeleton" /></main>;

  const p = d.place;
  const name = pick(p.name, lang);
  const desc = lang === 'en' ? p.desc.en || p.desc.uz : p.desc.uz || p.desc.en;
  const price = lang === 'en' ? p.price.en || p.price.uz : p.price.uz || p.price.en;
  const st = statusText(p.hours);
  const cityName = CITIES_FALLBACK[p.city]?.[lang] || p.city;
  const gUrl = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  const yUrl = `https://yandex.uz/maps/?rtext=~${p.lat},${p.lng}&rtt=auto`;
  const myReview = user && d.reviews.find((r) => r.user_id === user.id);

  const needLogin = () => navigate('/kirish', { state: { from: `/joy/${slug}` } });
  const toggleFav = async () => {
    if (!user) return needLogin();
    if (d.me?.favorite) await api.del(`/favorites/${p.id}`); else await api.put(`/favorites/${p.id}`);
    setD({ ...d, me: { ...d.me, favorite: !d.me?.favorite } });
    flash(d.me?.favorite ? '✓' : `♥ ${t('in_fav')}`);
  };
  const toggleTrip = async () => {
    if (!user) return needLogin();
    if (d.me?.inTrip) await api.del(`/trip/${p.id}`); else await api.put(`/trip/${p.id}`, { day: 1 });
    setD({ ...d, me: { ...d.me, inTrip: !d.me?.inTrip } });
    flash(d.me?.inTrip ? '✓' : t('in_trip'));
  };
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: name, url });
      else { await navigator.clipboard.writeText(url); flash(t('copied')); }
    } catch { /* bekor qilindi */ }
  };

  return (
    <main className="page place">
      <button className="link-btn back" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}><ArrowLeft size={16} /> {t('back')}</button>
      <div className="place-grid">
        <div className="place-main">
          <Gallery photos={p.photos} name={name} cat={p.category} />
          <header className="place-head">
            <div className="place-badges">
              <CatBadge cat={p.category} />
              <span className="chip-soft"><MapPin size={13} /> {cityName}</span>
              {p.extra?.stars && <span className="chip-soft">{'★'.repeat(Math.min(5, Number(p.extra.stars) || 0))} {p.extra.stars} {t('stars')}</span>}
            </div>
            <h1>{name}</h1>
            {lang !== 'uz' && p.name.uz !== name && <p className="muted alt-name">{p.name.uz}</p>}
            <div className="place-sub">
              <span className={`status ${st.cls}`}><Clock size={15} /> {st.text}</span>
              {p.rating && <Stars value={p.rating} count={p.reviews} size={16} />}
            </div>
            <div className="actions">
              <a className="btn primary" href={gUrl} target="_blank" rel="noopener noreferrer"><Navigation size={16} /> {t('route')}</a>
              <button className={`btn ${d.me?.favorite ? 'fav-on' : 'ghost'}`} onClick={toggleFav} aria-pressed={!!d.me?.favorite}>
                <Heart size={16} fill={d.me?.favorite ? 'currentColor' : 'none'} /> {d.me?.favorite ? t('in_fav') : t('add_fav')}
              </button>
              <button className={`btn ${d.me?.inTrip ? 'trip-on' : 'ghost'}`} onClick={toggleTrip} aria-pressed={!!d.me?.inTrip}>
                {d.me?.inTrip ? <CalendarCheck size={16} /> : <CalendarPlus size={16} />} {d.me?.inTrip ? t('in_trip') : t('add_trip')}
              </button>
              <button className="btn ghost" onClick={share}><Share2 size={16} /> {t('share')}</button>
            </div>
          </header>

          {desc && <section className="card"><h2>{t('about')}</h2><p className="lead">{desc}</p></section>}

          {p.services?.length > 0 && (
            <section className="card">
              <h2>{t('services')}</h2>
              <ul className="services">{p.services.map((s) => <li key={s}>✓ {pick(SERVICE_LABELS[s], lang) || s}</li>)}</ul>
            </section>
          )}

          <section className="card nearby">
            <h2>{t('nearby')}</h2>
            {[['restaurant', 'nearby_restaurants'], ['hotel', 'nearby_hotels'], ['other', 'nearby_other']].map(([k, label]) => d.nearby[k]?.length > 0 && (
              <div key={k} className="nearby-group">
                <h3>{t(label)}</h3>
                <div className="hscroll">{d.nearby[k].map((x) => <PlaceCard key={x.id} p={x} compact />)}</div>
              </div>
            ))}
            {!d.nearby.restaurant.length && !d.nearby.hotel.length && !d.nearby.other.length && <p className="muted">—</p>}
          </section>

          <section className="card" id="reviews">
            <h2>{t('reviews')} {d.reviews.length > 0 && <span className="muted">({d.reviews.length})</span>}</h2>
            {user ? (
              <><h3 className="small-h">{t('write_review')}</h3><ReviewForm slug={slug} existing={myReview} onDone={load} /></>
            ) : <p><Link to="/kirish" state={{ from: `/joy/${slug}` }}>{t('login_to_review')} →</Link></p>}
            <ul className="reviews">
              {d.reviews.map((r) => (
                <li key={r.id}>
                  <div className="rv-head"><span className="avatar sm">{r.name.slice(0, 1).toUpperCase()}</span><b>{r.name}</b>
                    <span className="rv-stars" aria-label={`${r.rating}/5`}>{'★'.repeat(r.rating)}<span className="muted">{'★'.repeat(5 - r.rating)}</span></span>
                    <span className="muted small">{new Date(r.created_at + 'Z').toLocaleDateString(lang === 'en' ? 'en-GB' : 'ru-RU')}</span></div>
                  {r.text && <p>{r.text}</p>}
                </li>
              ))}
            </ul>
            {!d.reviews.length && <p className="muted">{t('no_reviews')}</p>}
          </section>
        </div>

        <aside className="place-side">
          <section className="card info-list">
            <div className="info-row"><MapPin size={18} /><div><b>{t('address')}</b><span>{p.address || cityName}</span>
              <span className="route-links"><a href={gUrl} target="_blank" rel="noopener noreferrer">{t('route_google')} <ExternalLink size={12} /></a> · <a href={yUrl} target="_blank" rel="noopener noreferrer">{t('route_yandex')} <ExternalLink size={12} /></a></span></div></div>
            <div className="info-row"><Clock size={18} /><div><b>{t('hours')}</b><span className={`status ${st.cls}`}>{st.text}</span><HoursTable hours={p.hours} /></div></div>
            {(price || p.price.from != null) && <div className="info-row"><Ticket size={18} /><div><b>{t('price')}</b><span>{price || f.price(p.price.from)}</span></div></div>}
            {p.extra?.cuisine && <div className="info-row"><span className="ic-text">🍽</span><div><b>{t('cuisine')}</b><span>{p.extra.cuisine}</span></div></div>}
            {p.phone && <div className="info-row"><Phone size={18} /><div><b>{t('phone')}</b><a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`}>{p.phone}</a></div></div>}
            {p.website && <div className="info-row"><Globe size={18} /><div><b>{t('website')}</b><a href={p.website.startsWith('http') ? p.website : `https://${p.website}`} target="_blank" rel="noopener noreferrer">{p.website.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}</a></div></div>}
            <p className="note">ⓘ {t('data_note')}</p>
          </section>
          <section className="card mini-map">
            <MapView places={[{ ...p, photo: null }]} single fitKey={p.id} className="map-sm" />
          </section>
          <p className="muted small source">
            {t('source')}: {p.source === 'osm' ? <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
              : p.sourceUrl ? <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer">Wikipedia</a> : 'Sayyoh.uz'}
            {p.photos.length > 0 && p.photos[0].page && <> · {t('photos_credit')}: Wikimedia Commons</>}
          </p>
        </aside>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
