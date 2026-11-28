import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Pencil, Plus, Search, Settings, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { api, qs } from '../api.js';
import { CITIES_FALLBACK } from '../cities.js';
import { CATEGORY_LABELS, pick, SERVICE_LABELS, useI18n } from '../i18n.js';
import { parseHours } from '../lib/hours.js';
import { CAT_ORDER, CatBadge, useAuth } from '../ui.jsx';

function PickMap({ lat, lng, onPick }) {
  const el = useRef(null);
  const m = useRef(null);
  const mk = useRef(null);
  useEffect(() => {
    m.current = L.map(el.current).setView(lat ? [lat, lng] : [41.31, 69.28], lat ? 15 : 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m.current);
    m.current.on('click', (e) => onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))));
    return () => m.current.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!m.current || lat === '' || lat == null) return;
    const ll = [Number(lat), Number(lng)];
    if (!mk.current) mk.current = L.circleMarker(ll, { radius: 9, color: '#0e7c86', fillOpacity: 0.8 }).addTo(m.current);
    else mk.current.setLatLng(ll);
  }, [lat, lng]);
  return <div ref={el} className="map map-pick" />;
}

const EMPTY = {
  category: 'heritage', city: 'toshkent', name: { uz: '', ru: '', en: '' }, aliases: '', desc: { uz: '', en: '' },
  lat: '', lng: '', address: '', hours: '', price: { uz: '', en: '', from: '' }, services: [], phone: '', website: '',
  photos: [], featured: false, extra: {},
};

function PlaceForm() {
  const { id } = useParams();
  const { lang } = useI18n();
  const navigate = useNavigate();
  const [p, setP] = useState(id ? null : EMPTY);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (id) api.get(`/admin/places/${id}`).then((d) => setP({ ...EMPTY, ...d.place })).catch((e) => setErr(e.message)); }, [id]);
  if (!p) return <p>{err || '…'}</p>;
  const set = (path, v) => {
    const n = structuredClone(p);
    const ks = path.split('.');
    let o = n;
    ks.slice(0, -1).forEach((k) => { o[k] = o[k] ?? {}; o = o[k]; });
    o[ks.at(-1)] = v;
    setP(n);
  };
  const inp = (path, props = {}) => {
    const v = path.split('.').reduce((o, k) => o?.[k], p) ?? '';
    return <input value={v} onChange={(e) => set(path, e.target.value)} {...props} />;
  };
  const upload = async (files) => {
    const fd = new FormData();
    [...files].forEach((f) => fd.append('photos', f));
    setBusy(true);
    try { const d = await api.post('/admin/upload', fd); setP({ ...p, photos: [...p.photos, ...d.photos] }); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const body = { ...p, lat: Number(p.lat), lng: Number(p.lng) };
      const d = id ? await api.put(`/admin/places/${id}`, body) : await api.post('/admin/places', body);
      navigate(`/joy/${d.slug}`);
    } catch (ex) { setErr(ex.message + (ex.data?.fields ? ': ' + ex.data.fields.join(', ') : '')); } finally { setBusy(false); }
  };
  const hoursOk = !p.hours || parseHours(p.hours);
  return (
    <form className="admin-form card" onSubmit={save}>
      <h2>{id ? 'Joyni tahrirlash' : "Yangi joy qo'shish"}</h2>
      <div className="form-grid">
        <label>Kategoriya<select value={p.category} onChange={(e) => set('category', e.target.value)}>{CAT_ORDER.map((c) => <option key={c} value={c}>{pick(CATEGORY_LABELS[c], lang)}</option>)}</select></label>
        <label>Shahar / hudud<select value={p.city} onChange={(e) => set('city', e.target.value)}>{Object.entries(CITIES_FALLBACK).map(([k, c]) => <option key={k} value={k}>{c.uz}</option>)}</select></label>
        <label>Nomi (o'zbekcha) *{inp('name.uz', { required: true })}</label>
        <label>Nomi (ruscha){inp('name.ru')}</label>
        <label>Nomi (inglizcha){inp('name.en')}</label>
        <label>Qidiruv uchun boshqa nomlar{inp('aliases', { placeholder: 'masalan: siti moll, city mall' })}</label>
        <label className="full">Tavsif (o'zbekcha)<textarea rows={3} value={p.desc.uz} onChange={(e) => set('desc.uz', e.target.value)} /></label>
        <label className="full">Tavsif (inglizcha)<textarea rows={3} value={p.desc.en} onChange={(e) => set('desc.en', e.target.value)} /></label>
        <label>Manzil{inp('address')}</label>
        <label>Ish vaqti {!hoursOk && <span className="error">format noto'g'ri</span>}
          {inp('hours', { placeholder: '1-7 09:00-18:00  yoki  Mo-Fr 09:00-18:00; Sa 10:00-15:00  yoki  24/7' })}</label>
        <label>Narx matni (o'zbekcha){inp('price.uz')}</label>
        <label>Narx matni (inglizcha){inp('price.en')}</label>
        <label>Eng past narx (so'm, 0 = bepul){inp('price.from', { type: 'number', min: 0 })}</label>
        <label>Telefon{inp('phone')}</label>
        <label>Sayt / Instagram{inp('website')}</label>
        <label className="check"><input type="checkbox" checked={!!p.featured} onChange={(e) => set('featured', e.target.checked)} /> Tavsiya etiladi (bosh sahifada yuqorida)</label>
      </div>
      <fieldset className="services-pick">
        <legend>Xizmatlar</legend>
        {Object.keys(SERVICE_LABELS).map((s) => (
          <label key={s} className="check"><input type="checkbox" checked={p.services.includes(s)}
            onChange={(e) => set('services', e.target.checked ? [...p.services, s] : p.services.filter((x) => x !== s))} /> {SERVICE_LABELS[s].uz}</label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Joylashuv * — xaritada bosing</legend>
        <div className="form-grid"><label>Kenglik (lat){inp('lat', { required: true })}</label><label>Uzunlik (lng){inp('lng', { required: true })}</label></div>
        <PickMap lat={p.lat} lng={p.lng} onPick={(lat, lng) => setP((x) => ({ ...x, lat, lng }))} />
      </fieldset>
      <fieldset>
        <legend>Rasmlar</legend>
        <div className="photo-grid">
          {p.photos.map((ph, i) => (
            <div key={ph.src} className="photo-item">
              <img src={ph.src} alt="" />
              <button type="button" className="icon-btn danger" aria-label="O'chirish" onClick={() => setP({ ...p, photos: p.photos.filter((_, k) => k !== i) })}><X size={14} /></button>
              {i > 0 && <button type="button" className="mk-cover" onClick={() => setP({ ...p, photos: [ph, ...p.photos.filter((_, k) => k !== i)] })}>Asosiy qilish</button>}
            </div>
          ))}
          <label className="upload-btn"><Upload size={20} /> Yuklash<input type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} /></label>
        </div>
      </fieldset>
      {err && <p className="error">{err}</p>}
      <div className="row-end"><Link to="/admin" className="btn ghost">Bekor qilish</Link><button className="btn primary" disabled={busy}>{busy ? '…' : 'Saqlash'}</button></div>
    </form>
  );
}

function Dashboard() {
  const { lang } = useI18n();
  const [stats, setStats] = useState(null);
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const load = () => api.get('/places' + qs({ q, limit: 60 })).then((d) => setList(d.items));
  useEffect(() => { api.get('/admin/stats').then(setStats); }, []);
  useEffect(() => { const id = setTimeout(load, 200); return () => clearTimeout(id); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const del = async (p) => {
    if (!window.confirm(`“${pick(p.name, lang)}” o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.`)) return;
    await api.del(`/admin/places/${p.id}`);
    load();
  };
  return (
    <>
      {stats && (
        <div className="stat-row">
          <div className="stat"><b>{stats.total}</b><span>joy</span></div>
          <div className="stat"><b>{stats.users}</b><span>foydalanuvchi</span></div>
          <div className="stat"><b>{stats.reviews}</b><span>sharh</span></div>
          {CAT_ORDER.slice(0, 5).map((c) => <div key={c} className="stat"><b>{stats.byCat[c] || 0}</b><span>{pick(CATEGORY_LABELS[c], lang)}</span></div>)}
        </div>
      )}
      <div className="admin-bar">
        <div className="search small-search"><Search size={16} className="search-ic" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Joy qidirish…" /></div>
        <Link to="/admin/yangi" className="btn primary"><Plus size={16} /> Yangi joy</Link>
      </div>
      <table className="admin-table">
        <thead><tr><th>Nomi</th><th>Kategoriya</th><th>Shahar</th><th>Manba</th><th /></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id}>
              <td><Link to={`/joy/${p.slug}`}>{pick(p.name, lang)}</Link></td>
              <td><CatBadge cat={p.category} /></td>
              <td>{CITIES_FALLBACK[p.city]?.uz || p.city}</td>
              <td className="muted small">{p.featured ? 'tanlangan' : ''}</td>
              <td className="row-end">
                <Link to={`/admin/tahrir/${p.id}`} className="icon-btn" aria-label="Tahrirlash"><Pencil size={16} /></Link>
                <button className="icon-btn danger" onClick={() => del(p)} aria-label="O'chirish"><Trash2 size={16} /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {stats?.latestUsers?.length > 0 && (
        <section className="card">
          <h2>So'nggi foydalanuvchilar</h2>
          <ul className="plain">{stats.latestUsers.map((u) => <li key={u.id}>{u.name} — <span className="muted">{u.email}</span> {u.role === 'admin' && <b>(admin)</b>}</li>)}</ul>
        </section>
      )}
    </>
  );
}

export default function Admin() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user?.role !== 'admin') return <main className="page narrow"><h1>403</h1><p>Bu sahifa faqat administratorlar uchun.</p></main>;
  return (
    <main className="page admin">
      <h1 className="page-title"><Settings size={26} /> Boshqaruv paneli</h1>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="yangi" element={<PlaceForm />} />
        <Route path="tahrir/:id" element={<PlaceForm />} />
      </Routes>
    </main>
  );
}
