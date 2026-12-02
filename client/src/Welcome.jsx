import { BedDouble, Landmark, LocateFixed, PartyPopper, ShoppingBag, UtensilsCrossed, X } from 'lucide-react';
import { useEffect } from 'react';
import { CITIES_FALLBACK } from './cities.js';
import { LANGS, pick, useI18n } from './i18n.js';

// Sayyoh uchun eng ko'p kerak bo'ladigan qidiruvlar — bir bosishda filtr
export const QUICK = [
  { key: 'q_see', icon: Landmark, cat: 'heritage,museum,attraction', color: '#1d4ed8' },
  { key: 'q_eat', icon: UtensilsCrossed, cat: 'restaurant,cafe', color: '#dc2626' },
  { key: 'q_stay', icon: BedDouble, cat: 'hotel', color: '#7c3aed' },
  { key: 'q_fun', icon: PartyPopper, cat: 'park,zoo,entertainment,theater,cinema', color: '#db2777' },
  { key: 'q_shop', icon: ShoppingBag, cat: 'mall,market,shop', color: '#d97706' },
  { key: 'q_near', icon: LocateFixed, near: true, color: '#0e7c86' },
];
export const TOP_CITIES = ['toshkent', 'samarqand', 'buxoro', 'xiva'];

export function QuickActions({ onPick, compact }) {
  const { t } = useI18n();
  return (
    <div className={`quick ${compact ? 'compact' : ''}`}>
      {QUICK.map(({ key, icon: Icon, color, ...rest }) => (
        <button key={key} className="quick-btn" style={{ '--c': color }} onClick={() => onPick(rest)}>
          <span className="quick-ic"><Icon size={compact ? 17 : 20} /></span>
          <span>{t(key)}</span>
        </button>
      ))}
    </div>
  );
}

export function CityChips({ onPick }) {
  const { lang } = useI18n();
  return (
    <div className="city-chips">
      {TOP_CITIES.map((c) => (
        <button key={c} className="city-chip" onClick={() => onPick({ city: c })}>{pick(CITIES_FALLBACK[c], lang)}</button>
      ))}
    </div>
  );
}

// Birinchi tashrifda: til tanlash + tezkor boshlash
export default function Welcome({ onClose, onPick }) {
  const { t, lang, setLang } = useI18n();
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);
  const go = (p) => { onPick(p); onClose(); };
  return (
    <div className="welcome-bg" onClick={onClose}>
      <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-h" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn welcome-x" onClick={onClose} aria-label={t('skip')}><X size={20} /></button>
        <h2 id="welcome-h">{t('welcome_title')}</h2>
        <p className="muted">{t('welcome_sub')}</p>
        <h3>{t('choose_lang')}</h3>
        <div className="welcome-langs">
          {Object.entries(LANGS).map(([k, name]) => (
            <button key={k} className={k === lang ? 'on' : ''} onClick={() => setLang(k)} aria-pressed={k === lang} lang={k}>{name}</button>
          ))}
        </div>
        <h3>{t('q_title')}</h3>
        <QuickActions onPick={go} compact />
        <h3>{t('popular_cities')}</h3>
        <CityChips onPick={go} />
        <button className="btn primary wide welcome-go" onClick={onClose}>{t('start_explore')}</button>
      </div>
    </div>
  );
}
