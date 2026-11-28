import { Clock, List, LocateFixed, Map as MapIcon, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, qs } from '../api.js';
import { CATEGORY_LABELS, pick, useI18n } from '../i18n.js';
import MapView from '../MapView.jsx';
import { CAT_ORDER, CATS, CatIcon, Empty, PlaceCard } from '../ui.jsx';

const PAGE = 30;

function useDebounced(v, ms) {
  const [d, setD] = useState(v);
  useEffect(() => { const id = setTimeout(() => setD(v), ms); return () => clearTimeout(id); }, [v, ms]);
  return d;
}

function SearchBox({ value, onSubmit }) {
  const { t, lang } = useI18n();
  const [text, setText] = useState(value);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const navigate = useNavigate();
  const dq = useDebounced(text, 180);
  const boxRef = useRef(null);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (dq.trim().length < 2) { setItems([]); return; }
    let alive = true;
    api.get('/suggest' + qs({ q: dq, lang })).then((d) => alive && setItems(d.items)).catch(() => {});
    return () => { alive = false; };
  }, [dq, lang]);
  useEffect(() => {
    const h = (e) => !boxRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, []);
  const submit = (e) => {
    e?.preventDefault();
    if (active >= 0 && items[active]) { navigate(`/joy/${items[active].slug}`); return; }
    setOpen(false);
    onSubmit(text.trim());
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
    else if (e.key === 'Escape') setOpen(false);
  };
  return (
    <form className="search" onSubmit={submit} ref={boxRef} role="search">
      <Search size={18} className="search-ic" aria-hidden="true" />
      <input
        value={text} onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }} onFocus={() => setOpen(true)}
        onKeyDown={onKey} placeholder={t('search_ph')} aria-label={t('search_ph')} autoComplete="off" enterKeyHint="search"
        role="combobox" aria-expanded={open && items.length > 0} aria-controls="suggest-list"
      />
      {text && (
        <button type="button" className="icon-btn" aria-label="Tozalash" onClick={() => { setText(''); onSubmit(''); setItems([]); }}><X size={16} /></button>
      )}
      <button type="submit" className="btn primary search-go">{t('search')}</button>
      {open && items.length > 0 && (
        <ul className="suggest" id="suggest-list" role="listbox">
          {items.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button type="button" className={i === active ? 'on' : ''} onMouseEnter={() => setActive(i)} onClick={() => navigate(`/joy/${p.slug}`)}>
                <span className="sg-ic" style={{ '--c': CATS[p.category]?.color }}><CatIcon cat={p.category} size={15} /></span>
                <span className="sg-txt"><b>{pick(p.name, lang)}</b><small>{pick(CATEGORY_LABELS[p.category], lang)}{p.address ? ' · ' + p.address : ''}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export default function Explore() {
  const { t, lang } = useI18n();
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '';
  const cats = (sp.get('cat') || '').split(',').filter(Boolean);
  const city = sp.get('city') || '';
  const open = sp.get('open') === '1';
  const sort = sp.get('sort') || '';
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [hover, setHover] = useState(null);
  const [focus, setFocus] = useState(null);
  const [pos, setPos] = useState(null);
  const [near, setNear] = useState(false);
  const [view, setView] = useState('map'); // mobil uchun
  const [fitKey, setFitKey] = useState(0);
  const [showFilters, setShowFilters] = useState(false);

  const update = (patch) => {
    const n = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    setSp(n, { replace: true });
  };

  useEffect(() => { api.get('/meta').then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr('');
    const params = { q, category: cats.join(','), city, open, sort: near && !sort ? 'distance' : sort, limit: 3000, lang };
    if (pos) Object.assign(params, { lat: pos.lat, lng: pos.lng });
    if (near && pos) params.radius = 5;
    api.get('/places' + qs(params))
      .then((d) => { if (alive) { setData(d); setShown(PAGE); setFitKey((k) => k + 1); } })
      .catch(() => alive && setErr(t('error')))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cats.join(','), city, open, sort, near, pos, lang]);

  const toggleCat = (c) => {
    const set = new Set(cats);
    set.has(c) ? set.delete(c) : set.add(c);
    update({ cat: [...set].join(',') });
  };

  const locate = () => {
    if (near) { setNear(false); return; }
    if (!navigator.geolocation) return alert(t('geo_denied'));
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setNear(true); },
      () => alert(t('geo_denied')),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const items = data.items;
  const hasFilters = q || cats.length || city || open || near;
  const cityList = meta ? Object.entries(meta.cities) : [];
  const focusOnMap = (p) => { setFocus({ ...p, _t: Date.now() }); setView('map'); };
  const mapPlaces = useMemo(() => items, [items]);

  return (
    <main className={`explore view-${view}`}>
      <aside className="side" aria-label={t('list')}>
        {!hasFilters && (
          <section className="hero">
            <h1>{t('hero_title')}</h1>
            <p>{t('hero_sub')}</p>
            {meta && <p className="hero-stat"><b>{meta.total.toLocaleString()}</b> {t('places_count')} · {Object.keys(meta.cities).length} {lang === 'en' ? 'regions' : lang === 'ru' ? 'регионов' : 'hudud'}</p>}
          </section>
        )}
        <div className="side-controls">
          <SearchBox value={q} onSubmit={(v) => update({ q: v })} />
          <div className="chips" role="group" aria-label="Kategoriyalar">
            <button className={`chip ${cats.length === 0 ? 'on' : ''}`} onClick={() => update({ cat: '' })}>{t('all')}</button>
            {CAT_ORDER.map((c) => (
              <button key={c} className={`chip ${cats.includes(c) ? 'on' : ''}`} style={{ '--c': CATS[c].color }} onClick={() => toggleCat(c)} aria-pressed={cats.includes(c)}>
                <CatIcon cat={c} size={14} /> {pick(CATEGORY_LABELS[c], lang)}
                {meta?.byCat?.[c] ? <span className="chip-n">{meta.byCat[c]}</span> : null}
              </button>
            ))}
          </div>
          <div className="filters">
            <select value={city} onChange={(e) => update({ city: e.target.value })} aria-label={t('all_cities')}>
              <option value="">{t('all_cities')}</option>
              {cityList.map(([k, c]) => <option key={k} value={k}>{c[lang] || c.uz}{meta.byCity[k] ? ` (${meta.byCity[k]})` : ''}</option>)}
            </select>
            <button className={`toggle ${open ? 'on' : ''}`} onClick={() => update({ open: open ? '' : '1' })} aria-pressed={open}><Clock size={15} /> {t('open_now')}</button>
            <button className={`toggle ${near ? 'on' : ''}`} onClick={locate} aria-pressed={near}><LocateFixed size={15} /> {t('near_me')}</button>
            <button className="toggle more" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}><SlidersHorizontal size={15} /> {t('sort')}</button>
          </div>
          {showFilters && (
            <div className="sortbar">
              {[['', 'sort_relevance'], ['distance', 'sort_distance'], ['rating', 'sort_rating'], ['price', 'sort_price']].map(([v, k]) => (
                <button key={k} className={`seg ${sort === v ? 'on' : ''}`} disabled={v === 'distance' && !pos} onClick={() => update({ sort: v })}>{t(k)}</button>
              ))}
            </div>
          )}
        </div>
        <div className="results-head">
          <span>{loading ? t('loading') : `${data.total.toLocaleString()} ${t('results')}`}</span>
          {hasFilters && <button className="link-btn" onClick={() => { setNear(false); setSp(new URLSearchParams(), { replace: true }); }}>✕ {t('all')}</button>}
        </div>
        <div className="results" aria-live="polite">
          {err && <p className="error">{err}</p>}
          {!loading && !items.length && <Empty title={t('nothing')} hint={t('nothing_hint')} icon={<Search size={34} />} />}
          {items.slice(0, shown).map((p) => <PlaceCard key={p.id} p={p} onHover={setHover} onFocusMap={focusOnMap} />)}
          {shown < items.length && <button className="btn ghost wide" onClick={() => setShown((s) => s + PAGE)}>{t('show_more')} ({items.length - shown})</button>}
        </div>
      </aside>
      <section className="map-wrap" aria-label={t('map')}>
        <MapView places={mapPlaces} hoverId={hover} focus={focus} userPos={pos} fitKey={fitKey} />
        {loading && <div className="map-loading"><span className="spinner" /></div>}
      </section>
      <button className="view-toggle" onClick={() => setView((v) => (v === 'map' ? 'list' : 'map'))}>
        {view === 'map' ? <><List size={18} /> {t('list')} · {data.total}</> : <><MapIcon size={18} /> {t('map')}</>}
      </button>
    </main>
  );
}
