import {
  ArrowLeft, ArrowRight, ArrowUp, Car, CornerUpLeft, CornerUpRight, ExternalLink, Flag, Footprints, LocateFixed,
  MapPin, Navigation, RefreshCw, RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, qs } from '../api.js';
import { pick, useI18n } from '../i18n.js';
import MapView from '../MapView.jsx';
import { CatBadge, useFormat } from '../ui.jsx';

// Ikki nuqta orasidagi masofa (metr)
export function meters(a, b) {
  const R = 6371000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Foydalanuvchiga eng yaqin yo'l nuqtasi va undan manzilgacha qolgan masofa
function progressOn(line, p) {
  if (!line?.length) return { idx: 0, off: Infinity, left: 0 };
  let idx = 0;
  let best = Infinity;
  for (let i = 0; i < line.length; i++) {
    const d = meters(line[i], p);
    if (d < best) { best = d; idx = i; }
  }
  let left = 0;
  for (let i = idx; i < line.length - 1; i++) left += meters(line[i], line[i + 1]);
  return { idx, off: best, left: left + best };
}

function StepIcon({ s }) {
  const z = 18;
  if (s.type === 'arrive') return <Flag size={z} />;
  if (s.type === 'depart') return <Navigation size={z} />;
  if (s.type === 'roundabout' || s.type === 'rotary' || s.type === 'exit roundabout') return <RefreshCw size={z} />;
  if (s.mod === 'uturn') return <RotateCcw size={z} />;
  if (s.mod === 'left' || s.mod === 'sharp left') return <ArrowLeft size={z} />;
  if (s.mod === 'right' || s.mod === 'sharp right') return <ArrowRight size={z} />;
  if (s.mod === 'slight left') return <CornerUpLeft size={z} />;
  if (s.mod === 'slight right') return <CornerUpRight size={z} />;
  return <ArrowUp size={z} />;
}

function useStepText() {
  const { t } = useI18n();
  return (s) => {
    let base;
    if (s.type === 'depart') base = t('st_depart');
    else if (s.type === 'arrive') return t('st_arrive');
    else if (s.type === 'roundabout' || s.type === 'rotary') base = t('st_roundabout').replace('{n}', s.exit || 1);
    else if (s.mod && t(`st_${s.mod.replace(' ', '_')}`) !== `st_${s.mod.replace(' ', '_')}`) base = t(`st_${s.mod.replace(' ', '_')}`);
    else base = t('st_continue');
    return s.name ? `${base}, ${t('st_onto').replace('{s}', s.name)}` : base;
  };
}

export function useDuration() {
  const { t } = useI18n();
  return (sec) => {
    const m = Math.max(1, Math.round(sec / 60));
    return m < 60 ? `${m} ${t('route_min')}` : `${Math.floor(m / 60)} ${t('route_h')} ${m % 60} ${t('route_min')}`;
  };
}

export default function RoutePage() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const f = useFormat();
  const dur = useDuration();
  const stepText = useStepText();
  const [place, setPlace] = useState(null);
  const [err, setErr] = useState('');
  const [geo, setGeo] = useState('idle'); // idle | asking | ok | denied
  const [pos, setPos] = useState(null);
  const [acc, setAcc] = useState(null);
  const [mode, setMode] = useState(null);
  const [route, setRoute] = useState(null);
  const [routeErr, setRouteErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const watchId = useRef(null);
  const lastRouteAt = useRef(0);
  const routedFrom = useRef(null);

  useEffect(() => {
    setPlace(null);
    api.get(`/places/${slug}`).then((d) => setPlace(d.place)).catch((e) => setErr(e.message));
  }, [slug]);

  const dest = place ? [place.lat, place.lng] : null;

  // Joylashuvni so'rash va kuzatish
  const startGeo = useCallback(() => {
    if (!navigator.geolocation) { setGeo('denied'); return; }
    setGeo('asking');
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = navigator.geolocation.watchPosition(
      (p) => { setPos([p.coords.latitude, p.coords.longitude]); setAcc(p.coords.accuracy); setGeo('ok'); },
      (e) => { if (e.code === 1) setGeo('denied'); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }, []);
  useEffect(() => {
    startGeo(); // sahifa ochilishi bilan ruxsat so'raladi
    return () => { if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current); };
  }, [startGeo]);

  // Transport turini masofaga qarab avtomatik tanlash
  useEffect(() => {
    if (!mode && pos && dest) setMode(meters(pos, dest) > 2500 ? 'car' : 'foot');
  }, [pos, dest, mode]);

  const fetchRoute = useCallback(async (from, m) => {
    if (!from || !dest || !m) return;
    setBusy(true);
    setRouteErr('');
    lastRouteAt.current = Date.now();
    routedFrom.current = from;
    try {
      const r = await api.get('/route' + qs({ flat: from[0], flng: from[1], tlat: dest[0], tlng: dest[1], mode: m }));
      setRoute(r);
      setFitKey((k) => k + 1);
    } catch {
      setRoute(null);
      setRouteErr(t('route_fail'));
    } finally { setBusy(false); }
  }, [dest?.[0], dest?.[1], t]); // eslint-disable-line react-hooks/exhaustive-deps

  // Birinchi yo'l va transport turi o'zgarganda
  useEffect(() => { if (pos && mode) fetchRoute(pos, mode); }, [mode, place?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pos && mode && !route && !busy && !routeErr) fetchRoute(pos, mode); }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps

  const prog = useMemo(() => (route && pos ? progressOn(route.line, pos) : null), [route, pos]);
  const arrived = pos && dest && meters(pos, dest) < 35;

  // Yo'ldan chiqib ketilsa — qayta hisoblash (ko'pi bilan 20 soniyada bir marta)
  useEffect(() => {
    if (!prog || busy || arrived) return;
    const offLimit = Math.max(60, (acc || 0) * 1.5);
    if (prog.off > offLimit && Date.now() - lastRouteAt.current > 20000) fetchRoute(pos, mode);
  }, [prog]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyingi burilish
  const nextStep = useMemo(() => {
    if (!route || !prog) return 0;
    let best = route.steps.length - 1;
    for (let i = 0; i < route.steps.length; i++) {
      const s = route.steps[i];
      const li = progressOn(route.line, s.loc).idx;
      if (li > prog.idx) { best = i; break; }
    }
    return best;
  }, [route, prog]);

  const remainM = prog ? prog.left : route?.distance;
  const remainS = route && remainM != null ? (route.duration * remainM) / Math.max(route.distance, 1) : null;
  const eta = remainS != null ? new Date(Date.now() + remainS * 1000).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }) : null;
  const gUrl = dest && `https://www.google.com/maps/dir/?api=1${pos ? `&origin=${pos[0]},${pos[1]}` : ''}&destination=${dest[0]},${dest[1]}&travelmode=${mode === 'car' ? 'driving' : 'walking'}`;
  const yUrl = dest && `https://yandex.uz/maps/?rtext=${pos ? `${pos[0]},${pos[1]}` : ''}~${dest[0]},${dest[1]}&rtt=${mode === 'car' ? 'auto' : 'pd'}`;

  if (err) return <main className="page narrow"><p className="error">{err}</p><Link to="/" className="btn">{t('back')}</Link></main>;
  if (!place) return <main className="page narrow"><p>{t('loading')}</p></main>;

  return (
    <main className="route-page">
      <section className="route-panel" aria-label={t('route_title')}>
        <div className="route-dest">
          <Link to={`/joy/${place.slug}`} className="link-btn small">← {t('back')}</Link>
          <span className="route-label"><MapPin size={14} /> {t('route_to')}</span>
          <h1>{pick(place.name, lang)}</h1>
          <div className="route-meta"><CatBadge cat={place.category} /> {place.address && <span className="muted small">{place.address}</span>}</div>
        </div>

        <div className="seg-row" role="group" aria-label="Transport">
          <button className={`seg ${mode === 'foot' ? 'on' : ''}`} onClick={() => setMode('foot')} aria-pressed={mode === 'foot'}><Footprints size={16} /> {t('walk')}</button>
          <button className={`seg ${mode === 'car' ? 'on' : ''}`} onClick={() => setMode('car')} aria-pressed={mode === 'car'}><Car size={16} /> {t('drive')}</button>
        </div>

        {geo !== 'ok' && (
          <div className={`route-ask ${geo === 'denied' ? 'denied' : ''}`}>
            <LocateFixed size={22} />
            <p>{geo === 'denied' ? t('geo_denied_help') : t('route_ask')}</p>
            <button className="btn primary" onClick={startGeo}>{geo === 'asking' ? t('loading') : t('route_allow')}</button>
          </div>
        )}

        {arrived && <div className="route-arrived"><Flag size={20} /> {t('route_arrived')}</div>}

        {geo === 'ok' && busy && !route && <p className="muted route-busy"><span className="spinner sm" /> {t('route_finding')}</p>}
        {routeErr && <p className="error">{routeErr}</p>}

        {route && (
          <>
            <div className="route-sum">
              <div><b>{dur(remainS ?? route.duration)}</b><span>{f.dist((remainM ?? route.distance) / 1000)}{eta ? ` · ${eta}` : ''}</span></div>
              <button className="icon-btn" onClick={() => fetchRoute(pos, mode)} title={t('route_recalc')} aria-label={t('route_recalc')} disabled={busy}><RefreshCw size={16} className={busy ? 'spin' : ''} /></button>
            </div>
            {!arrived && route.steps[nextStep] && (
              <div className="route-next">
                <span className="route-next-ic"><StepIcon s={route.steps[nextStep]} /></span>
                <div><b>{stepText(route.steps[nextStep])}</b>{prog && <span className="muted small"> · {f.dist(meters(pos, route.steps[nextStep].loc) / 1000)}</span>}</div>
              </div>
            )}
            <p className="muted small live-note"><span className="live-dot" /> {t('route_live_on')}</p>
            <h2 className="small-h">{t('route_steps')}</h2>
            <ol className="steps">
              {route.steps.map((s, i) => (
                <li key={i} className={i === nextStep ? 'on' : i < nextStep ? 'done' : ''}>
                  <span className="step-ic"><StepIcon s={s} /></span>
                  <span className="step-txt">{stepText(s)}</span>
                  {s.distance > 0 && <span className="muted small">{f.dist(s.distance / 1000)}</span>}
                </li>
              ))}
            </ol>
          </>
        )}

        <div className="route-ext">
          <a className="btn ghost" href={gUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> {t('route_open_g')}</a>
          <a className="btn ghost" href={yUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> {t('route_open_y')}</a>
        </div>
      </section>
      <section className="route-map">
        <MapView places={[{ ...place, photo: place.photos?.[0]?.src }]} single userPos={pos ? { lat: pos[0], lng: pos[1] } : null} userAcc={acc}
          routeLine={route?.line} fitKey={fitKey} zoom={14} center={dest} />
        {pos && (
          <button className="map-fab" onClick={() => setFitKey((k) => k + 1)} aria-label={t('my_location')} title={t('route_line')}><Navigation size={18} /></button>
        )}
      </section>
    </main>
  );
}
