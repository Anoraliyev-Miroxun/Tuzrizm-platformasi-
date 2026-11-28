#!/usr/bin/env python3
"""OpenStreetMap (Overpass) dan shaharlar bo'yicha joylarni yuklab olish.
Natija: data/raw/osm_<shahar>.json   (ODbL litsenziyasi, manba: openstreetmap.org)"""
import json, sys, time, urllib.parse, urllib.request
from pathlib import Path

MIRRORS = ["https://overpass.private.coffee/api/interpreter",
           "https://overpass-api.de/api/interpreter",
           "https://overpass.kumi.systems/api/interpreter"]
CITIES = {  # south, west, north, east
    "toshkent":   (41.21, 69.13, 41.40, 69.38),
    "samarqand":  (39.62, 66.90, 39.69, 67.02),
    "buxoro":     (39.75, 64.39, 39.80, 64.46),
    "xiva":       (41.37, 60.34, 41.39, 60.37),
    "shahrisabz": (39.04, 66.81, 39.07, 66.85),
    "nukus":      (42.44, 59.58, 42.49, 59.64),
    "fargona":    (40.36, 71.75, 40.40, 71.81),
    "qoqon":      (40.51, 70.92, 40.55, 70.96),
    "margilon":   (40.45, 71.70, 40.49, 71.75),
    "andijon":    (40.74, 72.30, 40.81, 72.40),
    "namangan":   (40.97, 71.61, 41.03, 71.71),
    "urganch":    (41.52, 60.58, 41.58, 60.68),
    "qarshi":     (38.83, 65.75, 38.89, 65.83),
    "termiz":     (37.20, 67.22, 37.26, 67.33),
    "navoiy":     (40.07, 65.33, 40.13, 65.42),
    "jizzax":     (40.09, 67.80, 40.14, 67.88),
    "guliston":   (40.47, 68.75, 40.51, 68.81),
    "chimyon":    (41.48, 69.90, 41.65, 70.10),
}
SELECTORS = [
    'nwr["amenity"="cinema"]["name"]', 'nwr["amenity"="theatre"]["name"]',
    'nwr["tourism"="museum"]["name"]', 'nwr["shop"="mall"]["name"]',
    'nwr["tourism"="hotel"]["name"]', 'nwr["amenity"="restaurant"]["name"]',
    'nwr["leisure"="park"]["name"]', 'nwr["tourism"="attraction"]["name"]',
    'nwr["tourism"="theme_park"]["name"]', 'nwr["leisure"="water_park"]["name"]',
    'nwr["tourism"="zoo"]["name"]', 'nwr["historic"]["name"]["wikipedia"]',
]
OUT = Path(__file__).resolve().parent.parent / "data" / "raw"


def query(q):
    data = urllib.parse.urlencode({"data": q}).encode()
    for attempt in range(6):
        url = MIRRORS[attempt % len(MIRRORS)]
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": "TurizmPlatform/1.0"})
            with urllib.request.urlopen(req, timeout=200) as r:
                d = json.loads(r.read())
            if d.get("remark", "").startswith("runtime error"):
                raise RuntimeError(d["remark"])
            return d["elements"]
        except Exception as e:
            print(f"   {url.split('/')[2]}: {str(e)[:80]} — qayta urinish", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    raise SystemExit("Overpass javob bermadi")


# Butun mamlakat bo'yicha tarixiy obidalar va muzeylar (shahar chegarasidan tashqaridagilar ham)
f = OUT / "osm_country_historic.json"
if not f.exists() or "--force" in sys.argv:
    q = ('[out:json][timeout:180];area["ISO3166-1"="UZ"][admin_level=2]->.uz;('
         'nwr["historic"]["name"](area.uz);nwr["tourism"="museum"]["name"](area.uz);'
         'nwr["heritage"]["name"](area.uz);nwr["tourism"="attraction"]["name"](area.uz););out center tags;')
    els = query(q)
    f.write_text(json.dumps(els, ensure_ascii=False))
    print(f"mamlakat obidalari: {len(els)} ta obyekt")
    time.sleep(3)

for city, (s, w, n, e) in CITIES.items():
    f = OUT / f"osm_{city}.json"
    if f.exists() and "--force" not in sys.argv:
        print(f"{city}: bor, o'tkazildi"); continue
    q = f"[out:json][timeout:90][bbox:{s},{w},{n},{e}];(" + ";".join(SELECTORS) + ";);out center tags;"
    els = query(q)
    f.write_text(json.dumps(els, ensure_ascii=False))
    print(f"{city}: {len(els)} ta obyekt")
    time.sleep(3)
