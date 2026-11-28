import {
  BedDouble, Camera, Clapperboard, Coffee, Drama, FerrisWheel, Landmark, Library, PawPrint, Pill, Plane, ShoppingBag,
  ShoppingBasket, Star, Store, Trees, UtensilsCrossed,
} from 'lucide-react';
import { createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_LABELS, pick, useI18n } from './i18n.js';
import { fmtMin, openStatus } from './lib/hours.js';

export const CATS = {
  heritage: { color: '#1d4ed8', Icon: Landmark },
  museum: { color: '#7c3aed', Icon: Library },
  attraction: { color: '#0e7c86', Icon: Camera },
  park: { color: '#15803d', Icon: Trees },
  zoo: { color: '#65a30d', Icon: PawPrint },
  entertainment: { color: '#db2777', Icon: FerrisWheel },
  theater: { color: '#b45309', Icon: Drama },
  cinema: { color: '#475569', Icon: Clapperboard },
  restaurant: { color: '#dc2626', Icon: UtensilsCrossed },
  cafe: { color: '#a16207', Icon: Coffee },
  hotel: { color: '#0f766e', Icon: BedDouble },
  mall: { color: '#0369a1', Icon: ShoppingBag },
  market: { color: '#ea580c', Icon: ShoppingBasket },
  shop: { color: '#9333ea', Icon: Store },
  transport: { color: '#334155', Icon: Plane },
  services: { color: '#059669', Icon: Pill },
};
export const CAT_ORDER = Object.keys(CATS);

export const AuthCtx = createContext({ user: null, setUser: () => {}, loading: true });
export const useAuth = () => useContext(AuthCtx);

export function CatIcon({ cat, size = 16 }) {
  const C = CATS[cat]?.Icon || Camera;
  return <C size={size} strokeWidth={2} aria-hidden="true" />;
}

export function CatBadge({ cat }) {
  const { lang } = useI18n();
  return (
    <span className="cat-badge" style={{ '--c': CATS[cat]?.color }}>
      <CatIcon cat={cat} size={13} /> {pick(CATEGORY_LABELS[cat], lang)}
    </span>
  );
}

export function useStatusText() {
  const { t } = useI18n();
  return (hours) => {
    const st = openStatus(hours);
    if (st.state === 'unknown') return { cls: 'unknown', text: t('unknown_hours') };
    if (st.state === 'open') return { cls: 'open', text: st.always ? t('open_24') : t('open_until').replace('{t}', fmtMin(st.closesAt)) };
    if (st.opensAt) {
      const when = st.opensAt.inDays === 0 ? '' : st.opensAt.inDays === 1 ? t('tomorrow') + ' ' : t('days_short')[st.opensAt.day] + ' ';
      return { cls: 'closed', text: t('closed_opens').replace('{w}', when).replace('{t}', fmtMin(st.opensAt.min)) };
    }
    return { cls: 'closed', text: t('closed') };
  };
}

export function OpenDot({ state }) {
  const { t } = useI18n();
  if (!state || state === 'unknown') return null;
  return <span className={`open-dot ${state}`}>{state === 'open' ? t('open') : t('closed')}</span>;
}

export function Stars({ value, count, size = 14 }) {
  if (!value) return null;
  return (
    <span className="stars" title={`${value} / 5`}>
      <Star size={size} fill="currentColor" strokeWidth={0} /> {value.toFixed(1)}
      {count ? <span className="muted"> ({count})</span> : null}
    </span>
  );
}

export function useFormat() {
  const { t, lang } = useI18n();
  return {
    price: (from) => (from === 0 ? t('free') : from ? `${new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU').format(from)} ${t('som')}${lang === 'ru' || lang === 'en' ? '' : ' ' + t('from')}` : null),
    dist: (km) => (km == null ? null : km < 1 ? `${Math.round(km * 1000)} ${t('m')}` : `${km.toFixed(km < 10 ? 1 : 0)} ${t('km')}`),
  };
}

export function Cover({ src, cat, alt, className = '' }) {
  if (src) return <img className={`cover ${className}`} src={src} alt={alt} loading="lazy" decoding="async" />;
  return (
    <div className={`cover cover-ph ${className}`} style={{ '--c': CATS[cat]?.color }} aria-hidden="true">
      <CatIcon cat={cat} size={30} />
    </div>
  );
}

export function PlaceCard({ p, onHover, onFocusMap, compact }) {
  const { lang, t } = useI18n();
  const f = useFormat();
  const price = f.price(p.priceFrom);
  return (
    <article className={`pcard ${compact ? 'compact' : ''}`} onMouseEnter={() => onHover?.(p.id)} onMouseLeave={() => onHover?.(null)}>
      <Link to={`/joy/${p.slug}`} className="pcard-media"><Cover src={p.photo} cat={p.category} alt={pick(p.name, lang)} /></Link>
      <div className="pcard-body">
        <div className="pcard-top">
          <CatBadge cat={p.category} />
          {p.featured && <span className="feat">★ {t('featured')}</span>}
        </div>
        <h3><Link to={`/joy/${p.slug}`}>{pick(p.name, lang)}</Link></h3>
        {!compact && p.short && <p className="pcard-desc">{p.short}</p>}
        <div className="pcard-meta">
          <OpenDot state={p.open} />
          <Stars value={p.rating} count={p.reviews} />
          {price && <span className="chip-soft">{price}</span>}
          {p.cuisine && <span className="muted small">{p.cuisine}</span>}
          {p.distance != null && <span className="muted small">{f.dist(p.distance)}</span>}
          {onFocusMap && (
            <button type="button" className="link-btn small" onClick={() => onFocusMap(p)}>{t('zoom_to')}</button>
          )}
          {!compact && <Link to={`/yol/${p.slug}`} className="route-chip" title={t('directions')}>➤ {t('directions')}</Link>}
        </div>
      </div>
    </article>
  );
}

export function Empty({ title, hint, icon }) {
  return (
    <div className="empty">
      {icon}
      <h3>{title}</h3>
      {hint && <p className="muted">{hint}</p>}
    </div>
  );
}
