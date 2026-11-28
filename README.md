# Sayyoh.uz — O'zbekiston turizm platformasi

O'zbekistondagi obidalar, muzeylar, teatrlar, kinoteatrlar, bog'lar, ko'ngilochar maskanlar, savdo markazlari, restoranlar va mehmonxonalarni **bitta xaritada** ko'rsatadigan veb-sayt.

## Imkoniyatlar

- **Interaktiv xarita**: barcha joylar kategoriya rangidagi belgilar bilan chiqadi. Yaqin joylar guruhlanadi, belgini bossangiz qisqa kartochka ochiladi.
- **Aqlli qidiruv**:
  - lotin va kirill yozuvida ishlaydi;
  - `x/h`, `q/k` farqini va kichik xatolarni kechiradi (masalan, `toshkent sirty mall` → Tashkent City Mall);
  - yozish paytida takliflar chiqadi.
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
  - joy qo'shish, tahrirlash va o'chirish;
  - rasm yuklash (avtomatik siqiladi);
  - xaritada bosib koordinata tanlash;
  - statistika.

## Ma'lumot manbalari

| Manba | Nima olinadi |
|---|---|
| `data/curated.json` | 40 ta asosiy obida: o'zbek va ingliz tilidagi tavsif, narx, ish vaqti va xizmatlar (qo'lda tayyorlangan) |
| Wikipedia / Wikimedia Commons | Koordinata va rasmlar (muallif va litsenziya saqlanadi) |
| OpenStreetMap (Overpass) | Kinoteatrlar, teatrlar, muzeylar, restoranlar, mehmonxonalar, savdo markazlari va bog'lar (ODbL) |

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
python3 scripts/fetch_osm.py --force   # OSM dan qayta yuklash
python3 scripts/build_seed.py          # curated + Wikipedia + OSM -> data/seed.json
node scripts/prepare_seed.js           # rasmlarni siqish -> server/seed/
npm run seed                           # bazaga yozish (slug bo'yicha yangilaydi)
```

## Tuzilishi

```
server/src/      index.js (API), places.js (qidiruv), auth.js, db.js, seed.js
server/seed/     places.json + images/  (boshlang'ich ma'lumotlar)
client/src/      App, pages/ (Explore, Place, Trip, Favorites, Auth, Info, Admin), MapView, i18n
scripts/         ma'lumot yig'ish skriptlari
```
