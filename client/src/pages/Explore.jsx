import { ChevronDown, Clock, Info as InfoIc, List, LocateFixed, Map as MapIcon, Navigation, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, qs } from '../api.js';
import { CATEGORY_LABELS, pick, useI18n } from '../i18n.js';
import MapView, { fromPins } from '../MapView.jsx';
import { CAT_ORDER, CATS, CatIcon, Empty, PlaceCard } from '../ui.jsx';
import Welcome, { CityChips, QuickActions } from '../Welcome.jsx';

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
        <button type="button" className="icon-btn" aria-label={t('clear')} onClick={() => { setText(''); onSubmit(''); setItems([]); }}><X size={16} /></button>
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

function Legend({ counts }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(() => {
    try {
      const v = localStorage.getItem('legend');
      return v ? v === '1' : window.innerWidth > 1280; // kichik ekranda yopiq holda
    } catch { return window.innerWidth > 1280; }
  });
  const toggle = () => setOpen((v) => { try { localStorage.setItem('legend', v ? '0' : '1'); } catch { /* */ } return !v; });
  return (
    <div className={`legend ${open ? 'open' : ''}`}>
      <button className="legend-head" onClick={toggle} aria-expanded={open}><InfoIc size={15} /> {t('legend')} <ChevronDown size={15} className="chev" /></button>
      {open && (
        <ul>
          {CAT_ORDER.map((c) => (
            <li key={c}><span className="lg-pin" style={{ '--c': CATS[c].color }}><CatIcon cat={c} size={12} /></span>{pick(CATEGORY_LABELS[c], lang)}{counts?.[c] ? <small>{counts[c].toLocaleString()}</small> : null}</li>
          ))}
          <li><span className="lg-cluster">12</span>{t('cluster_hint')}</li>
          <li><span className="lg-me" />{t('you_here')}</li>
          <li><span className="lg-route" />{t('route_line')}</li>
          <li><span className="lg-pin lg-feat" style={{ '--c': '#d97706' }}>★</span>{t('featured')}</li>
        </ul>
      )}
    </div>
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
  const [pins, setPins] = useState([]);
  const [pinsLoading, setPinsLoading] = useState(true);
  const [moreBusy, setMoreBusy] = useState(false);
  const [nearBusy, setNearBusy] = useState(false);
  const navigate = useNavigate();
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
  const [welcome, setWelcome] = useState(() => {
    try { return !localStorage.getItem('welcomed') && !window.location.search; } catch { return false; }
  });
  const closeWelcome = () => { setWelcome(false); try { localStorage.setItem('welcomed', '1'); } catch { /* */ } };

  const update = (patch) => {
    const n = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    setSp(n, { replace: true });
  };

  useEffect(() => { api.get('/meta').then(setMeta).catch(() => {}); }, []);

  const baseParams = { q, category: cats.join(','), city, open, sort: near && !sort ? 'distance' : sort, lang };
  if (pos) Object.assign(baseParams, { lat: pos.lat, lng: pos.lng });
  if (near && pos) baseParams.radius = 5;

  const loadMore = async () => {
    setMoreBusy(true);
    try {
      const d = await api.get('/places' + qs({ ...baseParams, limit: PAGE, offset: data.items.length }));
      setData((x) => ({ ...x, items: [...x.items, ...d.items] }));
      setShown((s) => s + PAGE);
    } finally { setMoreBusy(false); }
  };

  // Joriy qidiruv/filtr bo'yicha foydalanuvchiga eng yaqin joyga yo'l
  const routeNearest = () => {
    if (!navigator.geolocation) { alert(t('geo_denied_help')); return; }
    setNearBusy(true);
    navigator.geolocation.getCurrentPosition(async (p) => {
      const me = { lat: p.coords.latitude, lng: p.coords.longitude };
      setPos(me);
      try {
        const d = await api.get('/places' + qs({ ...baseParams, lat: me.lat, lng: me.lng, radius: '', sort: 'distance', limit: 1 }));
        if (d.items[0]) navigate(`/yol/${d.items[0].slug}`);
        else alert(t('nothing'));
      } finally { setNearBusy(false); }
    }, () => { setNearBusy(false); alert(t('geo_denied_help')); }, { enableHighAccuracy: true, timeout: 15000 });
  };

  // Ro'yxat (kichik, tez) va xarita nuqtalari (katta, keshlanadi) alohida so'raladi
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr('');
    api.get('/places' + qs({ ...baseParams, limit: PAGE }))
      .then((d) => { if (alive) { setData(d); setShown(PAGE); } })
      .catch(() => alive && setErr(t('error')))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cats.join(','), city, open, sort, near, pos, lang]);

  useEffect(() => {
    let alive = true;
    setPinsLoading(true);
    const pp = { q, category: cats.join(','), city, open, limit: 0, pins: 1 };
    if (near && pos) Object.assign(pp, { lat: pos.lat, lng: pos.lng, radius: 5 });
    api.get('/places' + qs(pp))
      .then((d) => { if (alive) { setPins(d.pins); setFitKey((k) => k + 1); } })
      .catch(() => {})
      .finally(() => alive && setPinsLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cats.join(','), city, open, near, pos]);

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

  // Tezkor tugmalar: kategoriya to'plami, shahar yoki "yaqinimda"
  const quickPick = (p) => {
    if (p.near) { if (!near) locate(); return; }
    if (p.city) update({ city: p.city });
    else update({ cat: p.cat, q: '' });
  };

  const items = data.items;
  const hasFilters = q || cats.length || city || open || near;
  const cityList = meta ? Object.entries(meta.cities) : [];
  const focusOnMap = (p) => { setFocus({ ...p, _t: Date.now() }); setView('map'); };
  const mapPlaces = useMemo(() => fromPins(pins), [pins]);

  return (
    <main className={`explore view-${view}`}>
      <aside className="side" aria-label={t('list')}>
        {!hasFilters && (
          <section className="hero">
            <h1>{t('hero_title')}</h1>
            <p>{t('hero_sub')}</p>
            <QuickActions onPick={quickPick} />
            <CityChips onPick={quickPick} />
            {meta && <p className="hero-stat"><b>{meta.total.toLocaleString()}</b> {t('places_count')} · {Object.keys(meta.cities).length} {t('regions')}</p>}
          </section>
        )}
        <div className="side-controls">
          <SearchBox value={q} onSubmit={(v) => update({ q: v })} />
          <div className="chips" role="group" aria-label={t('categories')}>
            <button className={`chip ${cats.length === 0 ? 'on' : ''}`} onClick={() => update({ cat: '' })}>{t('all')}</button>
            {[...CAT_ORDER].sort((a, b) => cats.includes(b) - cats.includes(a)).map((c) => (
              <button key={c} className={`chip ${cats.includes(c) ? 'on' : ''}`} style={{ '--c': CATS[c].color }} onClick={() => toggleCat(c)} aria-pressed={cats.includes(c)}>
                <CatIcon cat={c} size={14} /> {pick(CATEGORY_LABELS[c], lang)}
                {meta?.byCat?.[c] ? <span className="chip-n">{meta.byCat[c]}</span> : null}
              </button>
            ))}
          </div>
          <div className="filters">
            <select value={city} onChange={(e) => update({ city: e.target.value })} aria-label={t('all_cities')}>
              <option value="">{t('all_cities')}</option>
              {cityList.map(([k, c]) => <option key={k} value={k}>{pick(c, lang)}{meta.byCity[k] ? ` (${meta.byCity[k]})` : ''}</option>)}
            </select>
            <button className={`toggle ${open ? 'on' : ''}`} onClick={() => update({ open: open ? '' : '1' })} aria-pressed={open}><Clock size={15} /> {t('open_now')}</button>
            <button className={`toggle ${near ? 'on' : ''}`} onClick={locate} aria-pressed={near}><LocateFixed size={15} /> {t('near_me')}</button>
            <button className="toggle more" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}><SlidersHorizontal size={15} /> {t('sort')}</button>
          </div>
          {showFilters && (
            <div className="sortbar">
              {[['', 'sort_relevance'], ['distance', 'sort_distance'], ['rating', 'sort_rating']].map(([v, k]) => (
                <button key={k} className={`seg ${sort === v ? 'on' : ''}`} disabled={v === 'distance' && !pos} onClick={() => update({ sort: v })}>{t(k)}</button>
              ))}
            </div>
          )}
        </div>
        <div className="results-head">
          <span>{loading ? t('loading') : `${data.total.toLocaleString()} ${t('results')}`}</span>
          {hasFilters && data.total > 0 && (
            <button className="btn primary small near-btn" onClick={routeNearest} disabled={nearBusy}>
              <Navigation size={14} /> {nearBusy ? t('route_finding_near') : t('nearest')}
            </button>
          )}
          {hasFilters && <button className="link-btn" onClick={() => { setNear(false); setSp(new URLSearchParams(), { replace: true }); }}>✕ {t('all')}</button>}
        </div>
        <div className="results" aria-live="polite">
          {err && <p className="error">{err}</p>}
          {!loading && !items.length && <Empty title={t('nothing')} hint={t('nothing_hint')} icon={<Search size={34} />} />}
          {items.map((p) => <PlaceCard key={p.id} p={p} onHover={setHover} onFocusMap={focusOnMap} />)}
          {items.length < data.total && <button className="btn ghost wide" onClick={loadMore} disabled={moreBusy}>{moreBusy ? t('loading') : `${t('show_more')} (${(data.total - items.length).toLocaleString()})`}</button>}
        </div>
      </aside>
      <section className="map-wrap" aria-label={t('map')}>
        <MapView places={mapPlaces} hoverId={hover} focus={focus} userPos={pos} fitKey={fitKey} />
        <Legend counts={meta?.byCat} />
        {hasFilters && data.total > 0 && !loading && (
          <button className="btn primary near-fab" onClick={routeNearest} disabled={nearBusy}>
            <Navigation size={16} /> {nearBusy ? t('route_finding_near') : t('nearest')}
          </button>
        )}
        {pinsLoading && <div className="map-loading"><span className="spinner" /></div>}
      </section>
      {welcome && <Welcome onClose={closeWelcome} onPick={quickPick} />}
      <button className="view-toggle" onClick={() => setView((v) => (v === 'map' ? 'list' : 'map'))}>
        {view === 'map' ? <><List size={18} /> {t('list')} · {data.total.toLocaleString()}</> : <><MapIcon size={18} /> {t('map')}</>}
      </button>
    </main>
  );
}
