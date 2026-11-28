# Sayyoh.uz — O'zbekiston turizm platformasi

O'zbekistondagi obidalar, muzeylar, teatrlar, kinoteatrlar, bog'lar, ko'ngilochar maskanlar, savdo markazlari, restoranlar va mehmonxonalarni **bitta xaritada** ko'rsatadigan veb-sayt.

## Imkoniyatlar

- **Interaktiv xarita**: barcha joylar kategoriya rangidagi belgilar bilan chiqadi. Yaqin joylar guruhlanadi, belgini bossangiz qisqa kartochka ochiladi.
- **Aqlli qidiruv**:
  - lotin va kirill yozuvida ishlaydi;
  - `x/h`, `q/k` farqini va kichik xatolarni kechiradi (masalan, `toshkent sirty mall` → Tashkent City Mall);
  - yozish paytida takliflar chiqadi.
- **Navigator**: istalgan joyga foydalanuvchi turgan joydan yo'l chiziladi (piyoda yoki mashinada). Sahifa joylashuvga ruxsat so'raydi, masofa, vaqt va bosqichma-bosqich yo'nalishlarni ko'rsatadi, harakatni kuzatib boradi va yo'ldan chiqilsa qayta hisoblaydi. Yo'l OpenStreetMap ma'lumotlari asosida OSRM (routing.openstreetmap.de) orqali hisoblanadi.
- **Eng yaqiniga yo'l**: masalan "dorixona", "bankomat", "Korzinka" yoki "restoran" deb qidirsangiz, bitta tugma bilan eng yaqin natijaga yo'l chiziladi.
- **Shartli belgilar** paneli: har bir kategoriyaning rangi va belgisi xarita ustida ko'rsatiladi.
- **Kategoriyalar va filtrlar**: shahar bo'yicha, "Hozir ochiq", "Yaqinimda" (GPS) va saralash (moslik, masofa, reyting, narx).
- **Joy sahifasi**:
  - rasm galereyasi (to'liq ekranda ko'rish bilan);
  - ish vaqti jadvali va hozir ochiq/yopiqligi (Toshkent vaqti bo'yicha);
  - narxlar va xizmatlar;
  - manzil, telefon va sayt;
  - Google va Yandex xaritalarida yo'nalish;
  - **yaqin atrofdagi restoran, mehmonxona va diqqatga sazovor joylar**.
- **Ro'yxatdan o'tish va kirish**: parol bcrypt bilan shifrlanadi, sessiya httpOnly cookie'da saqlanadi.
- **Sevimlilar**: joylarni saqlab, xaritada ko'rish.
- **Sayohat rejasi**:
  - joylarni kunlarga bo'lish va tartibini o'zgartirish;
  - xaritada marshrut chizig'i va umumiy masofa;
  - kunning yo'nalishini Google Maps'da ochish.
- **Sharh va reyting** (1–5 yulduz).
- **Foydali ma'lumot**: favqulodda raqamlar, pul, transport, hujjatlar, ob-havo va foydali iboralar.
- **3 til**: o'zbek, rus va ingliz.
- **Moslashuvchan dizayn**: kompyuter va telefonda ishlaydi, tungi rejim avtomatik yoqiladi.
- **Admin panel** (`/admin`):
  - joy qo'shish, tahrirlash, yashirish va o'chirish;
  - manzil yoki nom bo'yicha joyni topish (OpenStreetMap) va xaritada bosib koordinata tanlash;
  - yaqin 300 m dagi mavjud joylarni ko'rsatib, dublikatning oldini olish (hudud avtomatik tanlanadi);
  - rasm yuklash (avtomatik siqiladi);
  - kategoriya, hudud va manba bo'yicha filtr; tavsiya etish;
  - foydalanuvchilar ro'yxati va admin huquqini berish;
  - sharhlarni ko'rish va o'chirish;
  - statistika.
  Admin qo'shgan yoki tahrirlagan joylarni seed yangilanganda ham hech narsa qayta yozmaydi, admin o'chirgan joylar esa qaytib kelmaydi.

## Ma'lumot manbalari

| Manba | Nima olinadi |
|---|---|
| Wikidata | O'zbekiston moddiy madaniy meros obyektlari davlat ro'yxati (~1400 ta) va boshqa obidalar: masjid, madrasa, maqbara, qal'a, arxeologik yodgorliklar, muzeylar (CC0) |
| `data/curated.json` | 40 ta asosiy obida: o'zbek va ingliz tilidagi tavsif, narx, ish vaqti va xizmatlar (qo'lda tayyorlangan) |
| Wikipedia / Wikimedia Commons | Koordinata va rasmlar (muallif va litsenziya saqlanadi) |
| OpenStreetMap (Geofabrik `uzbekistan-latest.osm.pbf`) | Butun mamlakat bo'yicha ~15 000 joy: restoran, kafe va choyxona, mehmonxona, bozor, do'kon, savdo markazi, bog', hayvonot bog'i, sirk, attraksion, kinoteatr, teatr, vokzal, aeroport, metro, dorixona, bank, valyuta ayirboshlash (ODbL) |

> Narx va ish vaqtlari taxminiy. Saytda ham shunday ogohlantirish chiqadi. Aniq ma'lumotni admin paneldan tahrirlang.

## Texnologiyalar

- **Backend**: Node.js 20, Express 5, SQLite (better-sqlite3), JWT, sharp
- **Frontend**: React 18, React Router, Leaflet va MarkerCluster, Vite, lucide ikonkalari
- **Joylash**: Docker va docker-compose

## Lokal ishga tushirish

```bash
npm install
npm run build          # frontendni yig'ish
npm start              # http://localhost:3000
```

Ishlab chiqish rejimi (avtomatik qayta yuklash bilan):

```bash
npm run dev            # API :3000, sayt :5173
```

Lokal rejimda birinchi ro'yxatdan o'tgan foydalanuvchi admin bo'ladi. Serverda esa faqat `ADMIN_EMAILS` ro'yxatidagi emaillar admin bo'ladi.

## Serverga joylash (Docker)

```bash
git clone https://github.com/Anoraliyev-Miroxun/Tuzrizm-platformasi-.git /opt/sayyoh && cd /opt/sayyoh
cp .env.example .env   # ADMIN_EMAILS va HOST_PORT ni o'zgartiring
./deploy.sh            # yoki: docker compose up -d --build
```

Baza va yuklangan rasmlar `sayyoh-data` Docker volume'ida saqlanadi. Yangilash: `git pull && ./deploy.sh`.

## Ma'lumotlarni yangilash

```bash
python3 scripts/fetch_wikidata.py      # Wikidata: barcha obidalar
curl -L -o data/raw/uzbekistan-latest.osm.pbf https://download.geofabrik.de/asia/uzbekistan-latest.osm.pbf
python3 scripts/extract_osm.py         # OSM'dan kerakli joylarni ajratish (pip install osmium)
python3 scripts/build_seed.py          # curated + Wikipedia + OSM -> data/seed.json
node scripts/prepare_seed.js           # rasmlarni siqish -> server/seed/
python3 scripts/check_coverage.py      # mashhur obidalar borligini tekshirish
npm run seed                           # bazaga yozish (server ishga tushganda ham avtomatik)
```

## Tuzilishi

```
server/src/      index.js (API), places.js (qidiruv), auth.js, db.js, seed.js
server/seed/     places.json + images/  (boshlang'ich ma'lumotlar)
client/src/      App, pages/ (Explore, Place, Trip, Favorites, Auth, Info, Admin), MapView, i18n
scripts/         ma'lumot yig'ish skriptlari
```
