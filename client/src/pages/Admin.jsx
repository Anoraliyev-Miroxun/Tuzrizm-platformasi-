import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertTriangle, Eye, EyeOff, LocateFixed, MapPin, MessageSquare, Pencil, Plus, Search, Settings, Shield, Star, Trash2, Upload, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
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
    if (!Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) return;
    if (!mk.current) mk.current = L.circleMarker(ll, { radius: 9, color: '#0e7c86', fillOpacity: 0.8 }).addTo(m.current);
    else mk.current.setLatLng(ll);
    if (!m.current.getBounds().contains(ll)) m.current.setView(ll, 16);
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
        <label className="check"><input type="checkbox" checked={!!p.hidden} onChange={(e) => set('hidden', e.target.checked)} /> Yashirin (foydalanuvchilarga ko'rinmaydi)</label>
      </div>
      <fieldset className="services-pick">
        <legend>Xizmatlar</legend>
        {Object.keys(SERVICE_LABELS).map((s) => (
          <label key={s} className="check"><input type="checkbox" checked={p.services.includes(s)}
            onChange={(e) => set('services', e.target.checked ? [...p.services, s] : p.services.filter((x) => x !== s))} /> {SERVICE_LABELS[s].uz}</label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Joylashuv * — manzilni qidiring yoki xaritada bosing</legend>
        <Geocode onPick={(lat, lng) => setP((x) => ({ ...x, lat, lng }))} />
        <div className="form-grid"><label>Kenglik (lat){inp('lat', { required: true })}</label><label>Uzunlik (lng){inp('lng', { required: true })}</label></div>
        <PickMap lat={p.lat} lng={p.lng} onPick={(lat, lng) => setP((x) => ({ ...x, lat, lng }))} />
        <NearCheck lat={p.lat} lng={p.lng} selfId={p.id} onCity={(c) => !id && setP((x) => ({ ...x, city: c }))} />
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
          <label className="upload-btn"><Upload size={20} /> {busy ? '…' : 'Yuklash'}<input type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} /></label>
        </div>
        <p className="muted small">JPG/PNG/WEBP, har biri 12 MB gacha. Birinchi rasm — asosiy (muqova) rasm.</p>
      </fieldset>
      {err && <p className="error">{err}</p>}
      <div className="row-end"><Link to="/admin" className="btn ghost">Bekor qilish</Link><button className="btn primary" disabled={busy}>{busy ? '…' : 'Saqlash'}</button></div>
    </form>
  );
}

function Geocode({ onPick }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (q.trim().length < 3) return;
    setBusy(true);
    try { setItems((await api.get('/admin/geocode' + qs({ q }))).items); } catch (e) { setItems([]); window.alert(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="geocode">
      <div className="geocode-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Masalan: Amir Temur ko'chasi 1, Toshkent  yoki  Ark qal'asi Buxoro"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } }} />
        <button type="button" className="btn" onClick={go} disabled={busy}><Search size={16} /> {busy ? '…' : 'Topish'}</button>
        <button type="button" className="btn ghost" title="Mening joylashuvim" onClick={() => navigator.geolocation?.getCurrentPosition(
          (pos) => onPick(Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6))), () => window.alert('Joylashuvni aniqlab bo\'lmadi'))}><LocateFixed size={16} /></button>
      </div>
      {items && (
        <ul className="geocode-list">
          {items.length === 0 && <li className="muted">Hech narsa topilmadi — xaritada qo'lda belgilang.</li>}
          {items.map((it, i) => (
            <li key={i}><button type="button" onClick={() => { onPick(Number(it.lat.toFixed(6)), Number(it.lng.toFixed(6))); setItems(null); }}><MapPin size={14} /> {it.name}</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Tanlangan nuqta atrofida allaqachon bor joylarni ko'rsatadi (dublikatning oldini olish)
function NearCheck({ lat, lng, selfId, onCity }) {
  const { lang } = useI18n();
  const [near, setNear] = useState([]);
  useEffect(() => {
    if (lat === '' || lng === '' || lat == null) return undefined;
    const t = setTimeout(() => api.get('/admin/near' + qs({ lat, lng })).then((d) => {
      setNear(d.items.filter((x) => x.id !== selfId));
      if (d.city) onCity?.(d.city);
    }).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [lat, lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!near.length) return null;
  return (
    <div className="near-warn">
      <AlertTriangle size={16} /> <b>300 m radiusda {near.length} ta joy bor.</b> Shu joy allaqachon qo'shilmaganini tekshiring:
      <ul>{near.map((x) => <li key={x.id}><Link to={`/joy/${x.slug}`} target="_blank">{pick(x.name, lang)}</Link> <span className="muted small">· {Math.round(x.distance * 1000)} m · <Link to={`/admin/tahrir/${x.id}`}>tahrirlash</Link></span></li>)}</ul>
    </div>
  );
}

const SOURCES = { '': 'Barcha manbalar', admin: "Admin qo'shgan", edited: 'Tahrirlanganlar', curated: 'Asosiy obidalar', wikidata: 'Madaniy meros (Wikidata)', osm: 'OpenStreetMap' };
const PAGE = 50;

function Dashboard() {
  const { lang } = useI18n();
  const [stats, setStats] = useState(null);
  const [f, setF] = useState({ q: '', city: '', category: '', source: '' });
  const [list, setList] = useState({ items: [], total: 0 });
  const [limit, setLimit] = useState(PAGE);
  const load = () => api.get('/places' + qs({ ...f, all: 1, limit })).then(setList);
  useEffect(() => { api.get('/admin/stats').then(setStats); }, []);
  useEffect(() => { const id = setTimeout(load, 200); return () => clearTimeout(id); }, [f, limit]); // eslint-disable-line react-hooks/exhaustive-deps
  const upd = (k, v) => { setF((x) => ({ ...x, [k]: v })); setLimit(PAGE); };
  const del = async (p) => {
    if (!window.confirm(`“${pick(p.name, lang)}” o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.`)) return;
    await api.del(`/admin/places/${p.id}`);
    load();
  };
  const toggle = async (p, key) => { await api.patch(`/admin/places/${p.id}`, { [key]: !p[key] }); load(); };
  return (
    <>
      {stats && (
        <div className="stat-row">
          <div className="stat"><b>{stats.total.toLocaleString()}</b><span>joy</span></div>
          <div className="stat"><b>{stats.users}</b><span>foydalanuvchi</span></div>
          <div className="stat"><b>{stats.reviews}</b><span>sharh</span></div>
          {CAT_ORDER.slice(0, 5).map((c) => <div key={c} className="stat"><b>{(stats.byCat[c] || 0).toLocaleString()}</b><span>{pick(CATEGORY_LABELS[c], lang)}</span></div>)}
        </div>
      )}
      <div className="admin-bar">
        <div className="search small-search"><Search size={16} className="search-ic" /><input value={f.q} onChange={(e) => upd('q', e.target.value)} placeholder="Joy qidirish…" /></div>
        <Link to="/admin/yangi" className="btn primary"><Plus size={16} /> Yangi joy qo'shish</Link>
      </div>
      <div className="admin-filters">
        <select value={f.category} onChange={(e) => upd('category', e.target.value)}><option value="">Barcha kategoriyalar</option>{CAT_ORDER.map((c) => <option key={c} value={c}>{pick(CATEGORY_LABELS[c], lang)}</option>)}</select>
        <select value={f.city} onChange={(e) => upd('city', e.target.value)}><option value="">Barcha hududlar</option>{Object.entries(CITIES_FALLBACK).map(([k, c]) => <option key={k} value={k}>{c.uz}{stats?.byCity?.[k] ? ` (${stats.byCity[k]})` : ''}</option>)}</select>
        <select value={f.source} onChange={(e) => upd('source', e.target.value)}>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <span className="muted small">{list.total.toLocaleString()} ta topildi</span>
      </div>
      <div className="table-wrap">
        <table className="admin-table">
          <thead><tr><th>Nomi</th><th>Kategoriya</th><th>Hudud</th><th>Holat</th><th /></tr></thead>
          <tbody>
            {list.items.map((p) => (
              <tr key={p.id} className={p.hidden ? 'is-hidden' : ''}>
                <td><Link to={`/joy/${p.slug}`}>{pick(p.name, lang)}</Link>{!p.photo && <span className="muted small"> · rasmsiz</span>}</td>
                <td><CatBadge cat={p.category} /></td>
                <td>{CITIES_FALLBACK[p.city]?.uz || p.city}</td>
                <td className="muted small">{p.hidden ? 'yashirin' : p.featured ? 'tavsiya' : ''}</td>
                <td className="row-end nowrap">
                  <button className={`icon-btn ${p.featured ? 'on' : ''}`} onClick={() => toggle(p, 'featured')} title="Tavsiya etish" aria-label="Tavsiya etish"><Star size={16} /></button>
                  <button className="icon-btn" onClick={() => toggle(p, 'hidden')} title={p.hidden ? "Ko'rsatish" : 'Yashirish'} aria-label="Yashirish">{p.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  <Link to={`/admin/tahrir/${p.id}`} className="icon-btn" aria-label="Tahrirlash" title="Tahrirlash"><Pencil size={16} /></Link>
                  <button className="icon-btn danger" onClick={() => del(p)} aria-label="O'chirish" title="O'chirish"><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.total > list.items.length && <div className="center"><button className="btn" onClick={() => setLimit((l) => l + PAGE * 2)}>Yana ko'rsatish ({(list.total - list.items.length).toLocaleString()})</button></div>}
    </>
  );
}

function UsersTab() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const load = () => api.get('/admin/users').then((d) => setItems(d.items));
  useEffect(() => { load(); }, []);
  const setRole = async (u, role) => {
    if (!window.confirm(`${u.name} (${u.email}) — ${role === 'admin' ? 'admin qilinsinmi' : 'adminlikdan olinsinmi'}?`)) return;
    try { await api.patch(`/admin/users/${u.id}`, { role }); load(); } catch (e) { window.alert(e.message); }
  };
  return (
    <div className="table-wrap">
      <table className="admin-table">
        <thead><tr><th>Ism</th><th>Email</th><th>Ro'yxatdan o'tgan</th><th>Faollik</th><th /></tr></thead>
        <tbody>
          {items.map((u) => (
            <tr key={u.id}>
              <td>{u.name} {u.role === 'admin' && <span className="chip-soft"><Shield size={12} /> admin</span>}</td>
              <td className="muted">{u.email}</td>
              <td className="muted small">{u.created_at?.slice(0, 10)}</td>
              <td className="muted small">{u.reviews} sharh · {u.favorites} sevimli</td>
              <td className="row-end">{u.id !== user.id && (u.role === 'admin'
                ? <button className="btn ghost small" onClick={() => setRole(u, 'user')}>Adminlikdan olish</button>
                : <button className="btn ghost small" onClick={() => setRole(u, 'admin')}>Admin qilish</button>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReviewsTab() {
  const [items, setItems] = useState([]);
  const load = () => api.get('/admin/reviews').then((d) => setItems(d.items));
  useEffect(() => { load(); }, []);
  const del = async (r) => {
    if (!window.confirm("Sharh o'chirilsinmi?")) return;
    await api.del(`/reviews/${r.id}`);
    load();
  };
  if (!items.length) return <p className="muted">Hozircha sharhlar yo'q.</p>;
  return (
    <ul className="review-admin">
      {items.map((r) => (
        <li key={r.id} className="card">
          <div className="row-between">
            <div><b>{r.user_name}</b> <span className="muted small">{r.email}</span> → <Link to={`/joy/${r.slug}`}>{r.place}</Link></div>
            <button className="icon-btn danger" onClick={() => del(r)} aria-label="O'chirish"><Trash2 size={16} /></button>
          </div>
          <div className="stars">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} <span className="muted small">{r.created_at?.slice(0, 16)}</span></div>
          {r.text && <p>{r.text}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function Admin() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user?.role !== 'admin') return <main className="page narrow"><h1>403</h1><p>Bu sahifa faqat administratorlar uchun.</p></main>;
  return (
    <main className="page admin">
      <h1 className="page-title"><Settings size={26} /> Boshqaruv paneli</h1>
      <nav className="admin-tabs">
        <NavLink to="/admin" end><MapPin size={16} /> Joylar</NavLink>
        <NavLink to="/admin/yangi"><Plus size={16} /> Joy qo'shish</NavLink>
        <NavLink to="/admin/foydalanuvchilar"><Users size={16} /> Foydalanuvchilar</NavLink>
        <NavLink to="/admin/sharhlar"><MessageSquare size={16} /> Sharhlar</NavLink>
      </nav>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="yangi" element={<PlaceForm key="new" />} />
        <Route path="tahrir/:id" element={<PlaceForm />} />
        <Route path="foydalanuvchilar" element={<UsersTab />} />
        <Route path="sharhlar" element={<ReviewsTab />} />
      </Routes>
    </main>
  );
}
