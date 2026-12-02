"""Butun O'zbekiston bo'yicha obidalar: Wikidata (rasmiy madaniy meros ro'yxati) + OSM.

build_seed.py ichidan chaqiriladi:
  wikidata_places(existing) — data/raw/wikidata_entities.json dan joylar (Wikipedia tavsifi, Commons rasmlari)
  osm_country_places(existing) — data/raw/osm_country_historic.json dan qolgan obidalar
Mavjud joylar bilan dublikat bo'lsa, yangisi qo'shilmaydi — mavjudiga rasm/nom/tavsif qo'shiladi.
"""
import json
import math
import re
import sys
import urllib.parse
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
CITIES = json.loads((ROOT / "data" / "cities.json").read_text())
CITY_EN = {"toshkent": "Tashkent", "chimyon": "Tashkent Region", "angren": "Tashkent Region", "samarqand": "Samarkand",
           "buxoro": "Bukhara", "navoiy": "Navoi", "nurota": "Nurata", "xiva": "Khiva", "urganch": "Urgench",
           "nukus": "Nukus", "moynoq": "Moynaq", "shahrisabz": "Shahrisabz", "qarshi": "Karshi", "termiz": "Termez",
           "denov": "Denau", "jizzax": "Jizzakh", "zomin": "Zaamin", "guliston": "Gulistan", "fargona": "Fergana",
           "margilon": "Margilan", "qoqon": "Kokand", "andijon": "Andijan", "namangan": "Namangan"}
CITY_UZ = {"toshkent": "Toshkent", "chimyon": "Toshkent viloyati", "angren": "Toshkent viloyati", "samarqand": "Samarqand",
           "buxoro": "Buxoro", "navoiy": "Navoiy", "nurota": "Nurota", "xiva": "Xiva", "urganch": "Urganch", "nukus": "Nukus",
           "moynoq": "Mo'ynoq", "shahrisabz": "Shahrisabz", "qarshi": "Qarshi", "termiz": "Termiz", "denov": "Denov",
           "jizzax": "Jizzax", "zomin": "Zomin", "guliston": "Guliston", "fargona": "Farg'ona", "margilon": "Marg'ilon",
           "qoqon": "Qo'qon", "andijon": "Andijon", "namangan": "Namangan"}

# Turizmga aloqasi yo'q turlar
SKIP_CLASSES = {"battle", "city", "human settlement", "enclave", "mountain range", "lake", "dam", "swimming pool",
                "apartment building", "policlinic", "water tower", "facility", "yard", "artificial pond",
                "fixed construction", "village", "big city", "district of Uzbekistan", "river", "reservoir"}
# Tur nomi -> (o'zbekcha, inglizcha)
TYPE_NAMES = [
    ("archaeological", "arxeologik yodgorlik", "Archaeological site"),
    ("ancient city", "qadimiy shahar xarobalari", "Ancient city"),
    ("hillfort", "qadimiy qal'a xarobalari", "Ancient hillfort"),
    ("petroglyph", "qoyatosh rasmlari", "Petroglyph site"),
    ("mausoleum", "maqbara", "Mausoleum"), ("tomb", "maqbara", "Tomb"), ("grave", "qabr", "Grave"),
    ("necropolis", "nekropol (qabriston majmuasi)", "Necropolis"), ("burial", "qabriston", "Burial site"),
    ("madrasa", "madrasa", "Madrasa"), ("minaret", "minora", "Minaret"), ("mosque", "masjid", "Mosque"),
    ("sufi lodge", "xonaqoh", "Sufi lodge (khanqah)"), ("khanqah", "xonaqoh", "Khanqah"),
    ("synagogue", "sinagoga", "Synagogue"), ("church", "cherkov", "Church"), ("chapel", "cherkov", "Chapel"),
    ("monastery", "monastir", "Monastery"), ("stupa", "buddaviy stupa", "Buddhist stupa"), ("temple", "ibodatxona", "Temple"),
    ("caravanserai", "karvonsaroy", "Caravanserai"), ("palace", "saroy", "Palace"),
    ("fortress", "qal'a", "Fortress"), ("castle", "qal'a", "Castle"), ("fortification", "mudofaa inshooti", "Fortification"),
    ("city wall", "shahar devori", "City walls"), ("city gate", "shahar darvozasi", "City gate"), ("gate", "darvoza", "Gate"),
    ("ab anbar", "sardoba (suv ombori)", "Sardoba (water reservoir)"), ("hammam", "hammom", "Hammam"),
    ("bathhouse", "hammom", "Bathhouse"), ("howz", "hovuz", "Pool (hauz)"),
    ("tower of silence", "zardushtiylar dahmasi", "Zoroastrian tower of silence"),
    ("ensemble", "me'moriy majmua", "Architectural ensemble"), ("complex", "majmua", "Complex"),
    ("museum", "muzey", "Museum"), ("theatre", "teatr binosi", "Theatre building"), ("library", "kutubxona binosi", "Library building"),
    ("bust", "byust (haykal)", "Bust"), ("statue", "haykal", "Statue"), ("sculpture", "haykal", "Sculpture"),
    ("memorial", "yodgorlik majmuasi", "Memorial"), ("monument", "yodgorlik", "Monument"),
    ("cave", "g'or", "Cave"), ("national park", "milliy bog'", "National park"), ("protected area", "qo'riqlanadigan hudud", "Protected area"),
    ("bridge", "ko'prik", "Bridge"), ("old town", "eski shahar", "Old town"), ("house", "tarixiy uy", "Historic house"),
    ("mansion", "tarixiy qasr", "Mansion"), ("school", "tarixiy maktab binosi", "Historic school building"),
    ("hospital", "tarixiy shifoxona binosi", "Historic hospital building"), ("bank", "tarixiy bank binosi", "Historic bank building"),
    ("hotel", "tarixiy mehmonxona binosi", "Historic hotel building"),
    ("building", "me'moriy yodgorlik", "Historic building"), ("landmark", "me'moriy yodgorlik", "Architectural landmark"),
]


def km(a, b):
    R = 6371
    dlat = math.radians(b[0] - a[0]); dlng = math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlng / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def nearest_city(lat, lng):
    return min(CITIES, key=lambda k: km((lat, lng), CITIES[k]))


CYR = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюяўқғҳ",
               ["a", "b", "v", "g", "d", "e", "yo", "j", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r", "s", "t", "u", "f",
                "x", "ts", "ch", "sh", "sh", "", "i", "", "e", "yu", "ya", "o", "q", "g", "h"]))
GENERIC = set("""masjid masjidi jome jomе mosque mechet мечеть madrasa madrasasi madrasah medrese медресе maqbara maqbarasi mausoleum
mavzoley мавзолей majmua majmuasi ansambl ansambli ensemble complex kompleks комплекс ансамбль the of va and xonaqoh minora minorasi
minaret минарет tepa tepasi tepe qal'a qala qalasi kala fortress krepost крепость shahar city gorodishche городище xarobalari ruins
yodgorlik yodgorligi monument памятник muzey muzeyi museum музей binosi building здание uy uyi house dom дом hazrat hazrati xoja xo'ja""".split())


def norm(s):
    s = (s or "").lower()
    s = "".join(CYR.get(ch, ch) for ch in s)
    s = re.sub(r"[ʻʼ'’`‘]", "", s).replace("kh", "x").replace("h", "x").replace("q", "k").replace("dj", "j")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def core_tokens(names):
    out = set()
    for n in names:
        for t in norm(n).split():
            if len(t) >= 4 and t not in {norm(g) for g in GENERIC}:
                out.add(t)
    return out


TYPE_WORDS = {
    "mosque": "masjid masjidi jome mosque mechet мечеть",
    "madrasa": "madrasa madrasasi madrasah medrese медресе",
    "minaret": "minora minorasi minaret минарет",
    "mausoleum": "maqbara maqbarasi mausoleum mavzoley мавзолей dahma daxma",
    "museum": "muzey muzeyi museum музей",
    "observatory": "rasadxona rasadxonasi observatory обсерватория",
    "bath": "hammom hammomi hammam bath баня",
    "caravanserai": "karvonsaroy caravanserai караван-сарай",
    "gate": "darvoza darvozasi gate ворота",
    "pool": "hovuz hovuzi hauz хауз",
    "palace": "saroy saroyi palace дворец",
    "khanqah": "xonaqoh xonaqohi khanqah ханака",
}
TYPE_OF_WORD = {}
for _t, _ws in TYPE_WORDS.items():
    for _w in _ws.split():
        TYPE_OF_WORD[_w] = _t


def types_in(names):
    out = set()
    for n in names:
        for w in (n or "").lower().replace("ʻ", "").replace("'", "").split():
            if w in TYPE_OF_WORD and TYPE_OF_WORD[w]:
                out.add(TYPE_OF_WORD[w])
    return out


def similar(names_a, names_b):
    tya, tyb = types_in(names_a[:3]), types_in(names_b[:3])
    if tya and tyb and not (tya & tyb):
        return False  # masalan "Kalon masjidi" va "Kalon minorasi" — boshqa-boshqa obidalar
    ta, tb = core_tokens(names_a[:3]), core_tokens(names_b[:3])
    if ta and tb and (ta <= tb or tb <= ta or len(ta & tb) >= 2):
        return True
    for x in ta:
        for y in tb:
            if len(x) >= 5 and len(y) >= 5 and SequenceMatcher(None, x, y).ratio() >= 0.8:
                return True
    na = [norm(n) for n in names_a[:3] if n]; nb = [norm(n) for n in names_b[:3] if n]
    return any(SequenceMatcher(None, a, b).ratio() >= 0.75 for a in na for b in nb)


def place_names(p):
    return [p["name"].get("uz"), p["name"].get("ru"), p["name"].get("en")] + (p.get("aliases") or "").split("|")


class Index:
    """Koordinata bo'yicha tez qidirish uchun oddiy to'r (≈1 km katak)."""

    def __init__(self, places):
        self.cells = {}
        for p in places:
            self.add(p)

    def add(self, p):
        self.cells.setdefault((round(p["lat"] * 100), round(p["lng"] * 100)), []).append(p)

    def near(self, lat, lng, r_km):
        ci, cj = round(lat * 100), round(lng * 100)
        out = []
        for i in range(ci - 1, ci + 2):
            for j in range(cj - 1, cj + 2):
                for p in self.cells.get((i, j), []):
                    d = km((lat, lng), (p["lat"], p["lng"]))
                    if d <= r_km:
                        out.append((d, p))
        return sorted(out, key=lambda x: x[0])


def find_dup(idx, lat, lng, names, cat):
    for d, p in idx.near(lat, lng, 0.4):
        if similar(names, place_names(p)):
            return p
        # Juda yaqin va ikkalasi ham obida/muzey — bir xil joy deb hisoblaymiz
        if d < 0.03 and p["category"] == cat and cat in ("heritage", "museum"):
            return p
    return None


def slugify(s):
    s = "".join(CYR.get(ch, ch) for ch in (s or "").lower())
    s = re.sub(r"[ʻʼ'’`‘]", "", s)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:55] or "obida"


def type_of(labels):
    joined = " | ".join(l.lower() for l in labels)
    for key, uz, en in TYPE_NAMES:
        if key in joined:
            return uz, en
    return "tarixiy obida", "Historic site"


def category_of(labels):
    j = " | ".join(l.lower() for l in labels)
    if "museum" in j:
        return "museum"
    if "theatre" in j:
        return "theater"
    if "national park" in j or "protected area" in j:
        return "park"
    if any(k in j for k in ("cave", "petroglyph", "bridge")):
        return "attraction"
    return "heritage"


def batched(xs, n):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


def wiki_extracts(get_json, lang, titles):
    out = {}
    for chunk in batched(sorted(set(titles)), 20):
        url = f"https://{lang}.wikipedia.org/w/api.php?format=json&redirects=1&" + urllib.parse.urlencode({
            "action": "query", "prop": "extracts", "exintro": 1, "explaintext": 1, "exsentences": 3, "exlimit": 20,
            "titles": "|".join(chunk)})
        d = get_json(url)
        if not d:
            continue
        norm_map = {n["to"]: n["from"] for n in d["query"].get("normalized", [])}
        redir = {r["to"]: r["from"] for r in d["query"].get("redirects", [])}
        for pg in d["query"]["pages"].values():
            t = pg.get("title", "")
            orig = redir.get(t, t)
            orig = norm_map.get(orig, orig)
            ex = re.sub(r"\s+", " ", pg.get("extract", "") or "").strip()
            ex = re.sub(r"\s*\([^()]*\)", "", ex) if len(ex) > 400 else ex
            if len(ex) > 40:
                out[orig] = ex[:600]
    return out


def commons_info(get_json, files, strip_html):
    out = {}
    for chunk in batched(sorted(set(files)), 40):
        url = "https://commons.wikimedia.org/w/api.php?format=json&" + urllib.parse.urlencode({
            "action": "query", "titles": "|".join("File:" + f for f in chunk), "prop": "imageinfo",
            "iiprop": "url|extmetadata|size", "iiurlwidth": 1280})
        d = get_json(url)
        if not d:
            continue
        nm = {n["to"]: n["from"] for n in d["query"].get("normalized", [])}
        for pg in d["query"]["pages"].values():
            if "imageinfo" not in pg:
                continue
            ii = pg["imageinfo"][0]
            if ii.get("width", 0) < 500:
                continue
            md = ii.get("extmetadata", {})
            key = nm.get(pg["title"], pg["title"]).replace("File:", "", 1)
            out[key.replace("_", " ")] = {
                "src": ii.get("thumburl") or ii["url"], "page": ii.get("descriptionurl"),
                "author": strip_html(md.get("Artist", {}).get("value", ""))[:120] or "Wikimedia Commons",
                "license": strip_html(md.get("LicenseShortName", {}).get("value", "")),
            }
    return out


def merge_into(p, names_extra, photos, desc_uz, desc_en, url):
    if not p.get("photos") and photos:
        p["photos"] = photos
    al = set(filter(None, (p.get("aliases") or "").split(" ")))
    extra = " ".join(n for n in names_extra if n and n.lower() not in (p.get("aliases") or "").lower())
    if extra:
        p["aliases"] = ((p.get("aliases") or "") + " " + extra).strip()
    p.setdefault("desc", {})
    if desc_uz and not p["desc"].get("uz"):
        p["desc"]["uz"] = desc_uz
    if desc_en and not p["desc"].get("en"):
        p["desc"]["en"] = desc_en
    if url and not p.get("source_url"):
        p["source_url"] = url
    del al


def wikidata_places(existing, get_json, strip_html):
    E = json.loads((RAW / "wikidata_entities.json").read_text())
    C = json.loads((RAW / "wikidata_classes.json").read_text())
    idx = Index([p for p in existing if p.get("lat") is not None])
    used_slugs = {p["slug"] for p in existing}

    # Wikipedia tavsiflari
    ex = {}
    for lang in ("uz", "en", "ru"):
        titles = [e["sitelinks"][lang + "wiki"] for e in E.values() if lang + "wiki" in e["sitelinks"]]
        ex[lang] = wiki_extracts(get_json, lang, titles)
        print(f"  {lang}.wikipedia: {len(ex[lang])} tavsif", flush=True)
    # Commons rasmlari
    files = [f for e in E.values() for f in e["images"]]
    imgs = commons_info(get_json, [f.replace("_", " ") for f in files], strip_html)
    print(f"  commons: {len(imgs)} rasm", flush=True)

    out, merged, skipped = [], 0, 0
    for qid, e in sorted(E.items(), key=lambda kv: (-len(kv[1]["sitelinks"]), kv[0])):
        cls = [C.get(i, i) for i in e["inst"]]
        if cls and all(c in SKIP_CLASSES for c in cls):
            skipped += 1
            continue
        if not (37.0 < e["lat"] < 45.7 and 55.9 < e["lng"] < 73.2):
            skipped += 1
            continue
        L = e["labels"]
        uz = L.get("uz") or L.get("en") or L.get("ru")
        if not uz:
            skipped += 1
            continue
        names = [L.get("uz"), L.get("ru"), L.get("en")] + [a for v in e["aliases"].values() for a in v]
        cat = category_of(cls)
        photos = [imgs[f.replace("_", " ")] for f in e["images"] if f.replace("_", " ") in imgs]
        sl = e["sitelinks"]
        d_uz = ex["uz"].get(sl.get("uzwiki", ""), "")
        d_en = ex["en"].get(sl.get("enwiki", ""), "")
        d_ru = ex["ru"].get(sl.get("ruwiki", ""), "")
        city = nearest_city(e["lat"], e["lng"])
        t_uz, t_en = type_of(cls)
        listed = bool(e["heritage"])
        if not d_uz:
            wd = e["desc"].get("uz", "")
            if wd.startswith("davlat mulki"):
                wd = ""
            d_uz = (wd.rstrip(".") + ". " if wd else f"{t_uz[0].upper() + t_uz[1:]}, {CITY_UZ[city]} hududida. ") + \
                   ("O'zbekiston moddiy madaniy meros obyektlari davlat ro'yxatiga kiritilgan." if listed else "")
        if not d_en:
            d_en = (e["desc"].get("en", "").rstrip(".") + ". " if e["desc"].get("en") else f"{t_en} near {CITY_EN[city]}. ") + \
                   ("Listed in the national register of cultural heritage of Uzbekistan." if listed else "") + \
                   (("\n\n" + d_ru) if d_ru else "")
        url = (f"https://uz.wikipedia.org/wiki/{urllib.parse.quote(sl['uzwiki'].replace(' ', '_'))}" if "uzwiki" in sl else
               f"https://en.wikipedia.org/wiki/{urllib.parse.quote(sl['enwiki'].replace(' ', '_'))}" if "enwiki" in sl else
               f"https://www.wikidata.org/wiki/{qid}")
        dup = find_dup(idx, e["lat"], e["lng"], names, cat)
        if dup:
            merge_into(dup, names, photos, d_uz if "uzwiki" in sl else "", d_en if "enwiki" in sl else "", url)
            merged += 1
            continue
        slug = slugify(L.get("en") or uz)
        if slug in used_slugs:
            slug = f"{slug}-{city}"
        if slug in used_slugs:
            slug = f"{slug}-{qid[1:].lower()}"
        used_slugs.add(slug)
        p = {
            "slug": slug, "category": cat, "city": city,
            "name": {"uz": uz, "ru": L.get("ru") or uz, "en": L.get("en") or uz},
            "aliases": " ".join(sorted({a for v in e["aliases"].values() for a in v})),
            "desc": {"uz": d_uz.strip(), "en": d_en.strip()},
            "lat": round(e["lat"], 6), "lng": round(e["lng"], 6), "address": CITY_UZ[city],
            "hours": "", "price": {"uz": "", "en": "", "from": None}, "services": [],
            "phone": "", "website": e.get("website") or "",
            "extra": {"tags": " ".join(filter(None, [t_uz, "madaniy meros" if listed else "", "obida"]))},
            "photos": photos, "source": "wikidata", "source_url": url, "featured": False,
        }
        out.append(p)
        idx.add(p)
    print(f"Wikidata: {len(out)} yangi, {merged} mavjudiga qo'shildi, {skipped} o'tkazildi", flush=True)
    return out


OSM_HIST_SKIP = {"boundary_stone", "milestone", "wayside_cross", "wayside_shrine", "railway_car", "aircraft", "tank",
                 "locomotive", "vehicle", "cannon", "district", "yes", "railway", "anchor", "pillory", "highwater_mark"}


def osm_country_places(existing, slugify_fn=None):
    f = RAW / "osm_country_historic.json"
    if not f.exists():
        return []
    idx = Index([p for p in existing if p.get("lat") is not None])
    used = {p["slug"] for p in existing}
    out, merged = [], 0
    for el in json.loads(f.read_text()):
        t = el.get("tags", {})
        name = t.get("name:uz") or t.get("name")
        lat = el.get("lat") or el.get("center", {}).get("lat")
        lng = el.get("lon") or el.get("center", {}).get("lon")
        if not name or lat is None or len(name) < 3:
            continue
        h = t.get("historic")
        if t.get("tourism") == "museum":
            cat = "museum"
        elif h and h not in OSM_HIST_SKIP:
            cat = "heritage"
        elif t.get("tourism") == "attraction" or t.get("heritage"):
            cat = "attraction" if not h else "heritage"
        else:
            continue
        names = [name, t.get("name"), t.get("name:ru"), t.get("name:en"), t.get("alt_name"), t.get("old_name")]
        dup = find_dup(idx, lat, lng, names, cat)
        if dup:
            merge_into(dup, names, [], "", "", "")
            merged += 1
            continue
        city = nearest_city(lat, lng)
        slug = slugify(t.get("name:en") or name)
        if slug in used:
            slug = f"{slug}-{city}"
        if slug in used:
            slug = f"{slug}-{el['id'] % 100000}"
        used.add(slug)
        t_uz, t_en = type_of([h.replace("_", " ") if h else "", t.get("building", ""), t.get("tourism", "")])
        p = {
            "slug": slug, "category": cat, "city": city,
            "name": {"uz": name, "ru": t.get("name:ru") or t.get("name") or name, "en": t.get("name:en") or name},
            "aliases": " ".join(filter(None, [t.get("name"), t.get("alt_name"), t.get("old_name")])),
            "desc": {"uz": t.get("description:uz") or (f"{t_uz[0].upper() + t_uz[1:]}, {CITY_UZ[city]} hududida." if cat == "heritage" else ""),
                     "en": t.get("description:en") or t.get("description") or (f"{t_en} near {CITY_EN[city]}." if cat == "heritage" else "")},
            "lat": lat, "lng": lng,
            "address": ", ".join(x for x in [t.get("addr:street"), t.get("addr:housenumber")] if x) or CITY_UZ[city],
            "hours": t.get("opening_hours", ""), "price": {"uz": "", "en": "", "from": None},
            "services": [], "phone": t.get("phone") or t.get("contact:phone") or "",
            "website": t.get("website") or t.get("contact:website") or "",
            "extra": {"tags": t_uz}, "photos": [], "source": "osm",
            "source_url": f"https://www.openstreetmap.org/{el['type']}/{el['id']}", "featured": False,
        }
        out.append(p)
        idx.add(p)
    print(f"OSM (mamlakat): {len(out)} yangi, {merged} mavjudiga qo'shildi", flush=True)
    return out


# ---------- OpenStreetMap: sayyohlar uchun barcha joylar ----------
SKIP_SHOP_NAME = re.compile(r"^(магазин|продукты|market|shop|do'?kon|dokon)$", re.I)


def osm_cat(t):
    am, tou, lei, shop, hist = (t.get(k, "") for k in ("amenity", "tourism", "leisure", "shop", "historic"))
    n = (t.get("name", "") + " " + t.get("name:uz", "")).lower()
    if tou in ("zoo", "aquarium") or t.get("zoo"):
        return "zoo"
    if am == "circus" or "цирк" in n or re.search(r"\bsirk", n) or "circus" in n:
        return "entertainment"
    if tou in ("museum", "gallery"):
        return "museum"
    if am in ("theatre", "concert_hall", "arts_centre"):
        return "theater"
    if am == "cinema":
        return "cinema"
    if tou == "theme_park" or lei in ("water_park", "amusement_arcade", "bowling_alley", "ice_rink", "escape_game",
                                     "miniature_golf", "trampoline_park", "stadium") or am in ("nightclub", "karaoke_box", "planetarium"):
        return "entertainment"
    if am in ("restaurant", "fast_food", "food_court"):
        return "restaurant"
    if am in ("cafe", "ice_cream", "bar", "pub"):
        return "cafe"
    if tou in ("hotel", "hostel", "guest_house", "motel", "apartment", "camp_site") or lei in ("resort", "beach_resort") or am == "sanatorium":
        return "hotel"
    if shop in ("mall", "department_store"):
        return "mall"
    if am == "marketplace" or shop in ("bazaar", "marketplace"):
        return "market"
    if shop:
        return "shop"
    if t.get("aeroway") == "aerodrome":
        return "transport" if (t.get("iata") or "international" in n or "xalqaro" in n or "аэропорт" in n) else None
    if t.get("railway") == "station" or am == "bus_station":
        return "transport"
    if am in ("pharmacy", "bank", "bureau_de_change", "hospital"):
        return "services"
    if tou == "information":
        # Faqat haqiqiy turistik ma'lumot markazlari (OSM'da bu teg bilan ko'p tasodifiy yozuvlar bor)
        return "services" if re.search(r"info|ma.?lumot|информ|turist|tourist|visit", n) and len(n) < 60 else None
    if lei in ("park", "garden"):
        return "park"
    if hist and hist not in OSM_HIST_SKIP:
        return "heritage"
    if tou in ("attraction", "viewpoint"):
        return "attraction"
    if am == "place_of_worship":
        return "heritage"
    return None


def osm_services(t):
    s = []
    if t.get("internet_access") in ("wlan", "yes", "wifi"): s.append("wifi")
    if t.get("wheelchair") == "yes": s.append("wheelchair")
    if t.get("payment:cards") == "yes" or t.get("payment:visa") == "yes" or t.get("payment:credit_cards") == "yes": s.append("card")
    if t.get("outdoor_seating") == "yes": s.append("terrace")
    if t.get("delivery") == "yes": s.append("delivery")
    if t.get("parking") or t.get("amenity") == "parking": s.append("parking")
    if t.get("air_conditioning") == "yes": s.append("ac")
    if t.get("atm") == "yes": s.append("atm")
    if t.get("toilets") == "yes": s.append("wc")
    return s


KIND_UZ = {"pharmacy": "Dorixona", "bank": "Bank", "bureau_de_change": "Valyuta ayirboshlash", "hospital": "Shifoxona",
           "information": "Turistik ma'lumot markazi", "fast_food": "Tezkor taomlar", "food_court": "Oshxonalar zali",
           "ice_cream": "Muzqaymoq", "bar": "Bar", "pub": "Pab", "cafe": "Kafe", "nightclub": "Tungi klub",
           "hostel": "Hostel", "guest_house": "Mehmon uyi", "motel": "Motel", "apartment": "Kvartira-mehmonxona",
           "camp_site": "Kemping", "resort": "Dam olish maskani", "sanatorium": "Sanatoriy", "supermarket": "Supermarket",
           "hypermarket": "Gipermarket", "souvenir": "Suvenir do'koni", "gift": "Sovg'alar do'koni", "craft": "Hunarmandchilik",
           "art": "San'at buyumlari", "antiques": "Antikvar do'kon", "carpet": "Gilam do'koni", "jewelry": "Zargarlik",
           "books": "Kitob do'koni", "confectionery": "Shirinliklar", "tea": "Choy do'koni", "spices": "Ziravorlar",
           "station": "Vokzal / bekat", "bus_station": "Avtovokzal", "aerodrome": "Aeroport", "water_park": "Akvapark",
           "amusement_arcade": "O'yin markazi", "bowling_alley": "Bouling", "ice_rink": "Muz maydoni",
           "stadium": "Stadion", "theme_park": "Attraksionlar bog'i", "viewpoint": "Manzarali nuqta",
           "marketplace": "Bozor", "arts_centre": "Madaniyat markazi", "concert_hall": "Konsert zali",
           "gallery": "Galereya", "aquarium": "Akvarium", "zoo": "Hayvonot bog'i"}
KIND_EN = {"pharmacy": "Pharmacy", "bank": "Bank", "bureau_de_change": "Currency exchange", "hospital": "Hospital",
           "information": "Tourist information", "fast_food": "Fast food", "food_court": "Food court", "ice_cream": "Ice cream",
           "bar": "Bar", "pub": "Pub", "cafe": "Café", "nightclub": "Nightclub", "hostel": "Hostel", "guest_house": "Guest house",
           "motel": "Motel", "apartment": "Apartment hotel", "camp_site": "Campsite", "resort": "Resort", "sanatorium": "Sanatorium",
           "supermarket": "Supermarket", "hypermarket": "Hypermarket", "souvenir": "Souvenir shop", "gift": "Gift shop",
           "craft": "Crafts", "art": "Art shop", "antiques": "Antiques", "carpet": "Carpet shop", "jewelry": "Jewellery",
           "books": "Bookshop", "confectionery": "Sweets", "tea": "Tea shop", "spices": "Spices", "station": "Station",
           "bus_station": "Bus station", "aerodrome": "Airport", "water_park": "Water park", "amusement_arcade": "Game centre",
           "bowling_alley": "Bowling", "ice_rink": "Ice rink", "stadium": "Stadium", "theme_park": "Amusement park",
           "viewpoint": "Viewpoint", "marketplace": "Bazaar", "arts_centre": "Arts centre", "concert_hall": "Concert hall",
           "gallery": "Gallery", "aquarium": "Aquarium", "zoo": "Zoo"}


def osm_kind(t):
    n = (t.get("name", "") + " " + t.get("name:uz", "")).lower()
    if t.get("amenity") == "circus" or "цирк" in n or re.search(r"\bsirk", n) or "circus" in n:
        return "Sirk", "Circus"
    for k in ("amenity", "shop", "tourism", "leisure", "railway", "aeroway"):
        v = t.get(k)
        if v in KIND_UZ:
            if v == "station" and t.get("station") == "subway":
                return "Metro bekati", "Metro station"
            return KIND_UZ[v], KIND_EN[v]
    return "", ""


_QUOTED = re.compile(r'^\s*["«“„\'](.+?)["»”“\']\s*$')


def clean_name(n):
    """'"Troyka"' -> 'Troyka' (OSM'da ba'zi nomlar butunlay qo'shtirnoqda yozilgan)"""
    m = _QUOTED.match(n or "")
    return m.group(1).strip() if m else (n or "").strip()


def osm_all_places(existing):
    f = RAW / "osm_all.json"
    if not f.exists():
        print("! data/raw/osm_all.json yo'q — avval scripts/extract_osm.py ni ishga tushiring")
        return []
    idx = Index([p for p in existing if p.get("lat") is not None])
    used = {p["slug"] for p in existing}
    out, merged, skipped = [], 0, 0
    els = json.loads(f.read_text())
    # Avval nuqta (node), keyin bino (way) — dublikatda nuqta qoladi
    els.sort(key=lambda e: (e["type"] != "node", e["id"]))
    for el in els:
        t = el["tags"]
        cat = osm_cat(t)
        name = (t.get("name:uz") or t.get("name") or t.get("name:ru") or "").split(";")[0].strip()
        if not cat or not name or len(name) < 2 or SKIP_SHOP_NAME.match(name.strip()):
            skipped += 1
            continue
        lat, lng = el["lat"], el["lng"]
        if not (37.0 < lat < 45.7 and 55.9 < lng < 73.2):
            continue
        names = [name, t.get("name:ru") or t.get("name"), t.get("name:en"), t.get("alt_name"), t.get("old_name"), t.get("int_name")]
        dup = find_dup(idx, lat, lng, names, cat)
        if dup:
            if dup["category"] in ("heritage", "museum", "attraction") or dup.get("source") != "osm":
                if not dup.get("hours") and t.get("opening_hours"):
                    dup["hours"] = t["opening_hours"]
                if not dup.get("phone") and (t.get("phone") or t.get("contact:phone")):
                    dup["phone"] = t.get("phone") or t.get("contact:phone")
                if not dup.get("website") and (t.get("website") or t.get("contact:website")):
                    dup["website"] = t.get("website") or t.get("contact:website")
                if not dup.get("services"):
                    dup["services"] = osm_services(t)
            merge_into(dup, names, [], "", "", "")
            merged += 1
            continue
        city = nearest_city(lat, lng)
        slug = slugify(t.get("name:en") or t.get("int_name") or name)
        if slug in used:
            slug = f"{slug}-{city}"
        if slug in used:
            slug = f"{slug}-{el['id'] % 100000}"
        used.add(slug)
        kind_uz, kind_en = osm_kind(t)
        cuisine = (t.get("cuisine") or "").replace(";", ", ").replace("_", " ")
        h = t.get("historic")
        if cat == "heritage" and not kind_uz:
            kind_uz, kind_en = type_of([(h or "").replace("_", " ")])
            kind_uz = kind_uz[0].upper() + kind_uz[1:]
        addr = ", ".join(x for x in [t.get("addr:street"), t.get("addr:housenumber")] if x)
        p = {
            "slug": slug, "category": cat, "city": city,
            "name": {"uz": name, "ru": t.get("name:ru") or t.get("name") or name, "en": t.get("name:en") or t.get("int_name") or name},
            "aliases": " ".join(dict.fromkeys(filter(None, [t.get("name"), t.get("alt_name"), t.get("old_name"), t.get("brand")]))),
            "desc": {"uz": t.get("description:uz") or (f"{kind_uz}, {CITY_UZ[city]}." if kind_uz else ""),
                     "en": t.get("description:en") or (f"{kind_en}, {CITY_EN[city]}." if kind_en else "")},
            "lat": round(lat, 6), "lng": round(lng, 6), "address": addr or CITY_UZ[city],
            "hours": t.get("opening_hours", ""), "price": {"uz": "", "en": "", "from": None},
            "services": osm_services(t),
            "phone": t.get("phone") or t.get("contact:phone") or t.get("contact:mobile") or "",
            "website": t.get("website") or t.get("contact:website") or t.get("contact:instagram") or t.get("contact:telegram") or "",
            "extra": {k: v for k, v in {"cuisine": cuisine, "stars": t.get("stars"), "kind": kind_uz,
                                        "iata": t.get("iata")}.items() if v},
            "photos": [], "source": "osm",
            "source_url": f"https://www.openstreetmap.org/{el['type']}/{el['id']}", "featured": False,
        }
        p["name"] = {k: clean_name(v) for k, v in p["name"].items()}
        out.append(p)
        idx.add(p)
    print(f"OSM: {len(out)} yangi, {merged} mavjudiga qo'shildi, {skipped} o'tkazildi", flush=True)
    return out
