#!/usr/bin/env python3
"""
Seed ma'lumotlarini yig'ish:
  1. data/curated.json  — qo'lda tayyorlangan asosiy obidalar (tavsif, narx, xizmatlar)
  2. Wikipedia/Commons  — koordinata va rasmlar (muallif + litsenziya saqlanadi)
  3. Nominatim (OSM)    — Wikipedia'da yo'q joylar koordinatasi
  4. data/raw/osm_*.json — OpenStreetMap'dan kinoteatr, teatr, restoran, mehmonxona va h.k.
Natija: data/seed.json va server/data/uploads/seed/*.jpg
"""
import html
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
IMG_DIR = ROOT / "server" / "data" / "uploads" / "seed"
CACHE = RAW / "cache.json"
UA = {"User-Agent": "UzTourismPlatform/1.0 (open-source tourism guide)"}
MAX_PHOTOS = 5

cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}


def get_json(url):
    if url in cache:
        return cache[url]
    time.sleep(1.0)  # Wikimedia/Nominatim cheklovlariga hurmat
    for i in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                data = json.loads(r.read())
            cache[url] = data
            CACHE.write_text(json.dumps(cache))
            return data
        except Exception as e:
            print("   ! ", str(e)[:80], file=sys.stderr)
            time.sleep(15 * (i + 1) if "429" in str(e) else 2 * (i + 1))
    return None


def download(url, dest):
    if dest.exists() and dest.stat().st_size > 5000:
        return True
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                dest.write_bytes(r.read())
            return True
        except Exception as e:
            print("   ! rasm:", str(e)[:80], file=sys.stderr)
            time.sleep(3)
    return False


def strip_html(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


WIKI = "https://en.wikipedia.org/w/api.php?format=json&redirects=1&"


def wiki_info(title):
    q = WIKI + urllib.parse.urlencode({
        "action": "query", "titles": title, "prop": "coordinates|pageimages|extracts|images",
        "exintro": 1, "explaintext": 1, "exsentences": 2, "piprop": "name", "imlimit": 40})
    d = get_json(q)
    if not d:
        return None
    page = next(iter(d["query"]["pages"].values()))
    if "missing" in page:
        return None
    files = []
    if page.get("pageimage"):
        files.append("File:" + page["pageimage"])
    for im in page.get("images", []):
        t = im["title"]
        if re.search(r"\.(jpe?g)$", t, re.I) and not re.search(r"flag|map|logo|icon|coat|locator", t, re.I):
            if t.replace(" ", "_") not in [f.replace(" ", "_") for f in files]:
                files.append(t)
    c = (page.get("coordinates") or [{}])[0]
    return {"lat": c.get("lat"), "lng": c.get("lon"), "extract": page.get("extract", ""),
            "files": files[:12], "url": "https://en.wikipedia.org/wiki/" + urllib.parse.quote(page["title"].replace(" ", "_"))}


def commons_images(files):
    if not files:
        return []
    q = "https://commons.wikimedia.org/w/api.php?format=json&" + urllib.parse.urlencode({
        "action": "query", "titles": "|".join(files), "prop": "imageinfo",
        "iiprop": "url|extmetadata|size", "iiurlwidth": 1400})
    d = get_json(q)
    if not d:
        return []
    out = []
    pages = {p["title"]: p for p in d["query"]["pages"].values()}
    for f in files:
        p = pages.get(f.replace("_", " ")) or pages.get(f)
        if not p or "imageinfo" not in p:
            continue
        ii = p["imageinfo"][0]
        if ii.get("width", 0) < 800:
            continue
        md = ii.get("extmetadata", {})
        out.append({"url": ii.get("thumburl") or ii["url"],
                    "page": ii.get("descriptionurl"),
                    "author": strip_html(md.get("Artist", {}).get("value", ""))[:120],
                    "license": strip_html(md.get("LicenseShortName", {}).get("value", ""))})
    return out


def nominatim(q):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": q, "format": "json", "limit": 1, "countrycodes": "uz", "addressdetails": 1})
    if url not in cache:
        time.sleep(1.1)  # Nominatim qoidasi: soniyasiga 1 so'rov
    d = get_json(url)
    if d:
        a = d[0].get("address", {})
        addr = ", ".join(x for x in [a.get("road"), a.get("house_number"), a.get("suburb")] if x)
        return float(d[0]["lat"]), float(d[0]["lon"]), addr
    return None


CITY_CENTER = {"toshkent": (41.3111, 69.2797, 16), "samarqand": (39.6542, 66.9597, 10), "buxoro": (39.7747, 64.4286, 8),
               "xiva": (41.3783, 60.3639, 4), "shahrisabz": (39.0578, 66.8342, 6), "nukus": (42.46, 59.61, 10),
               "fargona": (40.3864, 71.7864, 10), "qoqon": (40.5286, 70.9425, 8), "chimyon": (41.55, 70.0, 40)}


def in_city(city, lat, lng):
    c = CITY_CENTER.get(city)
    return lat is not None and (not c or km((lat, lng), (c[0], c[1])) <= c[2])


def km(a, b):
    R = 6371
    dlat = math.radians(b[0] - a[0]); dlng = math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlng / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def slugify(s):
    tr = str.maketrans({"ʻ": "", "ʼ": "", "'": "", "’": "", "`": ""})
    s = s.translate(tr).lower()
    cyr = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюяўқғҳ",
                   ["a","b","v","g","d","e","yo","j","z","i","y","k","l","m","n","o","p","r","s","t","u","f","x","ts","ch","sh","sh","","i","","e","yu","ya","o","q","g","h"]))
    s = "".join(cyr.get(ch, ch) for ch in s)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:60] or "joy"


# ---------- OpenStreetMap importi ----------
def osm_category(t):
    if t.get("amenity") == "cinema": return "cinema"
    if t.get("amenity") == "theatre": return "theater"
    if t.get("tourism") == "museum": return "museum"
    if t.get("shop") == "mall": return "mall"
    if t.get("tourism") == "hotel": return "hotel"
    if t.get("amenity") == "restaurant": return "restaurant"
    if t.get("tourism") in ("theme_park", "zoo") or t.get("leisure") == "water_park": return "entertainment"
    if t.get("leisure") == "park": return "park"
    if t.get("historic"): return "heritage"
    if t.get("tourism") == "attraction": return "attraction"
    return None


def osm_services(t):
    s = []
    if t.get("internet_access") in ("wlan", "yes", "wifi"): s.append("wifi")
    if t.get("wheelchair") == "yes": s.append("wheelchair")
    if t.get("payment:cards") == "yes" or t.get("payment:visa") == "yes": s.append("card")
    if t.get("outdoor_seating") == "yes": s.append("terrace")
    if t.get("delivery") == "yes": s.append("delivery")
    if t.get("parking") or t.get("amenity") == "parking": s.append("parking")
    if t.get("air_conditioning") == "yes": s.append("ac")
    return s


def import_osm(existing):
    out = []
    for f in sorted(RAW.glob("osm_*.json")):
        city = f.stem.replace("osm_", "")
        if city == "country_historic":
            continue
        seen = set()
        for el in json.loads(f.read_text()):
            t = el.get("tags", {})
            cat = osm_category(t)
            name = t.get("name:uz") or t.get("name")
            if not cat or not name or len(name) < 3:
                continue
            lat = el.get("lat") or el.get("center", {}).get("lat")
            lng = el.get("lon") or el.get("center", {}).get("lon")
            if lat is None:
                continue
            # kichik/nomsiz parklarni va dublikatlarni o'tkazamiz
            key = (name.lower(), cat)
            if key in seen:
                continue
            seen.add(key)
            if any(km((lat, lng), (e["lat"], e["lng"])) < 0.25 and
                   (e["category"] == cat or name.lower()[:6] in json.dumps(e["name"]).lower())
                   for e in existing if e.get("lat")):
                continue
            addr = ", ".join(x for x in [t.get("addr:street"), t.get("addr:housenumber")] if x)
            stars = t.get("stars")
            cuisine = (t.get("cuisine") or "").replace(";", ", ").replace("_", " ")
            out.append({
                "slug": slugify(f"{name}-{city}") + f"-{el['id'] % 10000}",
                "category": cat, "city": city,
                "name": {"uz": name, "ru": t.get("name:ru") or name, "en": t.get("name:en") or name},
                "aliases": " ".join(filter(None, [t.get("name"), t.get("name:ru"), t.get("name:en"), t.get("alt_name"), t.get("old_name")])),
                "desc": {"uz": "", "en": ""},
                "lat": lat, "lng": lng, "address": addr,
                "hours": t.get("opening_hours", ""),
                "price": {"uz": "", "en": "", "from": None},
                "services": osm_services(t),
                "phone": t.get("phone") or t.get("contact:phone") or "",
                "website": t.get("website") or t.get("contact:website") or t.get("contact:instagram") or "",
                "extra": {k: v for k, v in {"cuisine": cuisine, "stars": stars}.items() if v},
                "photos": [], "source": "osm",
                "source_url": f"https://www.openstreetmap.org/{el['type']}/{el['id']}",
            })
    return out


def main():
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    curated = json.loads((ROOT / "data" / "curated.json").read_text())
    places = []
    for p in curated:
        print("•", p["slug"], flush=True)
        lat = lng = None
        photos, src_url, addr = [], "", p.get("address", "")
        if p.get("wiki"):
            w = wiki_info(p["wiki"])
            if w:
                lat, lng, src_url = w["lat"], w["lng"], w["url"]
                if not p["desc"].get("en") and w["extract"]:
                    p["desc"]["en"] = w["extract"]
                for i, im in enumerate(commons_images(w["files"])[:MAX_PHOTOS]):
                    fn = f"{p['slug']}-{i+1}.jpg"
                    if download(im["url"], IMG_DIR / fn):
                        photos.append({"src": f"/uploads/seed/{fn}", "author": im["author"],
                                       "license": im["license"], "page": im["page"]})
            else:
                print("   ! wikipedia topilmadi", file=sys.stderr)
        if lat is not None and not in_city(p["city"], lat, lng):
            print(f"   ! wiki koordinatasi shahardan tashqarida ({lat:.3f},{lng:.3f}) — rad etildi", file=sys.stderr)
            lat = lng = None
        city_en = {"toshkent": "Tashkent", "samarqand": "Samarkand", "buxoro": "Bukhara", "xiva": "Khiva",
                   "shahrisabz": "Shahrisabz", "nukus": "Nukus", "fargona": "Fergana", "qoqon": "Kokand",
                   "chimyon": "Tashkent Region"}.get(p["city"], "")
        if lat is None or not addr:
            for q in filter(None, [p.get("geo"), f"{p['name']['en']}, {city_en}", f"{p['name']['uz']}, {city_en}"]):
                g = nominatim(q)
                if g and in_city(p["city"], g[0], g[1]):
                    if lat is None:
                        lat, lng = g[0], g[1]
                    addr = addr or g[2]
                    break
        if lat is None and p.get("ll"):
            lat, lng = p["ll"]
        if lat is None:
            print("   !! koordinata topilmadi — o'tkazildi", file=sys.stderr)
            continue
        places.append({"slug": p["slug"], "category": p["cat"], "city": p["city"], "name": p["name"],
                       "aliases": p.get("aliases", ""), "desc": p["desc"], "lat": lat, "lng": lng,
                       "address": addr, "hours": p.get("hours", ""), "price": p.get("price", {}),
                       "services": p.get("services", []), "phone": p.get("phone", ""),
                       "website": p.get("website", ""), "extra": {"tags": p.get("tags", "")},
                       "photos": photos, "source": "curated", "source_url": src_url, "featured": True})
    import heritage
    places += heritage.wikidata_places(places, get_json, strip_html)
    osm = heritage.osm_all_places(places)
    print(f"OSM'dan: {len(osm)} ta joy")
    places += osm
    (ROOT / "data" / "seed.json").write_text(json.dumps(places, ensure_ascii=False, indent=1))
    from collections import Counter
    print("Jami:", len(places), dict(Counter(p["category"] for p in places)))
    print("Rasmli:", sum(1 for p in places if p["photos"]))


if __name__ == "__main__":
    main()
