import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { CATEGORY_LABELS, pick, useI18n } from './i18n.js';
import { CATS, CatIcon } from './ui.jsx';

const UZ_BOUNDS = L.latLngBounds([37.1, 55.9], [45.6, 73.2]);
const iconCache = {};
function catIcon(cat, active, featured) {
  const key = `${cat}-${active}-${featured}`;
  if (!iconCache[key]) {
    const svg = renderToStaticMarkup(<CatIcon cat={cat} size={active ? 18 : 15} />);
    iconCache[key] = L.divIcon({
      className: '',
      html: `<div class="mk ${active ? 'mk-active' : ''} ${featured ? 'mk-feat' : ''}" style="--c:${CATS[cat]?.color || '#333'}">${svg}</div>`,
      iconSize: active ? [40, 40] : [32, 32],
      iconAnchor: active ? [20, 40] : [16, 32],
      popupAnchor: [0, -30],
    });
  }
  return iconCache[key];
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Server tartibi (server/src/places.js CATEGORIES) bilan bir xil bo'lishi shart
export const CAT_KEYS = ['heritage', 'museum', 'attraction', 'park', 'zoo', 'entertainment', 'theater', 'cinema', 'restaurant', 'cafe', 'hotel', 'mall', 'market', 'shop', 'transport', 'services'];
// Server /places?pins=1 ixcham formatini xarita obyektlariga aylantirish. Nom/rasm popup ochilganda yuklanadi
export const fromPins = (pins = []) => pins.map(([id, lat, lng, c, featured]) => ({
  id, lat, lng, category: CAT_KEYS[c], featured: !!featured, lazy: true,
}));

function popupInner(p, lang, t) {
  const img = p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy"/>` : '';
  return `${img}<div class="pop-b"><span class="pop-cat" style="--c:${CATS[p.category]?.color}">${esc(pick(CATEGORY_LABELS[p.category], lang))}</span>
    <strong>${esc(pick(p.name, lang))}</strong>${p.address ? `<span class="pop-addr">${esc(p.address)}</span>` : ''}
    <div class="pop-actions"><a href="/joy/${esc(p.slug)}" data-slug="${esc(p.slug)}" class="pop-link">${esc(t('details'))} →</a>
    <a href="/yol/${esc(p.slug)}" data-route="${esc(p.slug)}" class="pop-route">${esc(t('directions'))}</a></div></div>`;
}

export default function MapView({ places = [], hoverId, focus, userPos, userAcc, fitKey, polyline, routeLine, zoom = 6, center, className = '', single, onRoute }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const markers = useRef(new Map());
  const userMk = useRef(null);
  const line = useRef(null);
  const rline = useRef(null);
  const accCircle = useRef(null);
  const nav = useRef(null);
  const onRouteRef = useRef(onRoute);
  onRouteRef.current = onRoute;
  const navigate = useNavigate();
  const { lang, t } = useI18n();
  nav.current = navigate;

  useEffect(() => {
    const m = L.map(el.current, {
      zoomControl: false, minZoom: 5, maxBounds: UZ_BOUNDS.pad(0.6), worldCopyJump: false,
      scrollWheelZoom: !single, tap: true,
    }).setView(center || [41.0, 64.5], zoom);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    const osmAttr = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: osmAttr,
    }).addTo(m);
    // OSM serveri bloklasa yoki ishlamasa — CARTO xaritasiga o'tamiz
    let fails = 0;
    tiles.on('tileerror', () => {
      if (++fails !== 4) return;
      tiles.remove();
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        maxZoom: 19, subdomains: 'abcd', attribution: `${osmAttr} &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>`,
      }).addTo(m);
    });
    layer.current = single ? L.layerGroup().addTo(m) : L.markerClusterGroup({
      showCoverageOnHover: false, maxClusterRadius: 48, spiderfyOnMaxZoom: true, chunkedLoading: true,
      iconCreateFunction: (c) => L.divIcon({ html: `<div class="mk-cluster">${c.getChildCount()}</div>`, className: '', iconSize: [40, 40] }),
    }).addTo(m);
    m.getContainer().addEventListener('click', (e) => {
      const r = e.target.closest('a[data-route]');
      if (r) { e.preventDefault(); if (onRouteRef.current) onRouteRef.current(r.dataset.route); else nav.current(`/yol/${r.dataset.route}`); return; }
      const a = e.target.closest('a[data-slug]');
      if (a) { e.preventDefault(); nav.current(`/joy/${a.dataset.slug}`); }
    });
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Markerlar
  useEffect(() => {
    const lg = layer.current;
    lg.clearLayers();
    markers.current.clear();
    const list = places.map((p) => {
      const mk = L.marker([p.lat, p.lng], { icon: catIcon(p.category, false, p.featured), title: p.name ? pick(p.name, lang) : '', riseOnHover: true });
      if (!single && p.lazy) {
        // Ma'lumot faqat bosilganda so'raladi — xarita tez yuklanadi
        // Bitta element: popup.update() funksiyani qayta chaqirganda yangi so'rov ketmaydi
        let el = null;
        mk.bindPopup(() => {
          if (el) return el;
          el = document.createElement('div');
          el.className = 'pop';
          el.innerHTML = '<div class="pop-b pop-wait"><span class="spinner sm"></span></div>';
          api.get(`/pin/${p.id}?lang=${lang}`).then((b) => {
            el.innerHTML = popupInner(b, lang, t);
            mk.getPopup()?.update();
          }).catch(() => { el.innerHTML = `<div class="pop-b">${esc(t('error'))}</div>`; el = null; });
          return el;
        }, { maxWidth: 260, minWidth: 220 });
      } else if (!single) {
        mk.bindPopup(`<div class="pop">${popupInner(p, lang, t)}</div>`, { maxWidth: 260, minWidth: 220 });
      }
      markers.current.set(p.id, mk);
      return mk;
    });
    if (lg.addLayers) lg.addLayers(list); else list.forEach((mk) => lg.addLayer(mk));
  }, [places, lang, single, t]);

  // Natijalarga moslab ko'rinishni o'zgartirish
  useEffect(() => {
    const m = map.current;
    if (m && routeLine?.length > 1) { m.fitBounds(L.latLngBounds(routeLine).pad(0.15), { maxZoom: 17 }); return; }
    if (!m || !places.length) return;
    if (places.length === 1) { m.setView([places[0].lat, places[0].lng], single ? 15 : 15); return; }
    const b = L.latLngBounds(places.map((p) => [p.lat, p.lng]));
    m.fitBounds(b.pad(0.08), { maxZoom: 15, animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  // Hover
  useEffect(() => {
    markers.current.forEach((mk, id) => {
      const p = places.find((x) => x.id === id);
      if (p) mk.setIcon(catIcon(p.category, id === hoverId, p.featured));
      if (id === hoverId) mk.setZIndexOffset(1000); else mk.setZIndexOffset(0);
    });
  }, [hoverId, places]);

  // Fokus
  useEffect(() => {
    if (!focus || !map.current) return;
    const mk = markers.current.get(focus.id);
    if (mk && layer.current.zoomToShowLayer) layer.current.zoomToShowLayer(mk, () => mk.openPopup());
    else map.current.flyTo([focus.lat, focus.lng], 16);
  }, [focus]);

  // Foydalanuvchi joylashuvi
  useEffect(() => {
    if (!map.current) return;
    if (userMk.current) { userMk.current.remove(); userMk.current = null; }
    if (accCircle.current) { accCircle.current.remove(); accCircle.current = null; }
    if (userPos) {
      userMk.current = L.marker([userPos.lat, userPos.lng], {
        icon: L.divIcon({ className: '', html: '<div class="mk-me"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }),
        zIndexOffset: 2000, title: t('my_location'),
      }).addTo(map.current);
      if (userAcc && userAcc < 1500) {
        accCircle.current = L.circle([userPos.lat, userPos.lng], { radius: userAcc, color: '#2563eb', weight: 1, fillOpacity: 0.08, interactive: false }).addTo(map.current);
      }
    }
  }, [userPos, userAcc, t]);

  // Navigator yo'li
  useEffect(() => {
    if (!map.current) return;
    if (rline.current) { rline.current.remove(); rline.current = null; }
    if (routeLine?.length > 1) {
      rline.current = L.layerGroup([
        L.polyline(routeLine, { color: '#ffffff', weight: 10, opacity: 0.9, interactive: false }),
        L.polyline(routeLine, { color: '#2563eb', weight: 6, opacity: 0.95, interactive: false }),
      ]).addTo(map.current);
    }
  }, [routeLine]);

  // Sayohat chizig'i
  useEffect(() => {
    if (!map.current) return;
    if (line.current) { line.current.remove(); line.current = null; }
    if (polyline?.length > 1) {
      line.current = L.polyline(polyline, { color: '#0e7c86', weight: 4, opacity: 0.8, dashArray: '8 8' }).addTo(map.current);
    }
  }, [polyline]);

  return <div ref={el} className={`map ${className}`} role="region" aria-label="Xarita" />;
}
