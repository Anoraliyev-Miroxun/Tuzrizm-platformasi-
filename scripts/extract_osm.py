#!/usr/bin/env python3
"""O'zbekiston OSM xaritasidan (Geofabrik .osm.pbf) sayyohlar uchun kerakli barcha joylarni ajratib olish.

Yuklab olish:  curl -L -o data/raw/uzbekistan-latest.osm.pbf https://download.geofabrik.de/asia/uzbekistan-latest.osm.pbf
Ishlatish:     python3 scripts/extract_osm.py      (pyosmium kerak: pip install osmium)
Natija:        data/raw/osm_all.json  — [{type, id, lat, lng, tags}]   (ODbL, © OpenStreetMap hissadorlari)
"""
import json
from pathlib import Path

import osmium

ROOT = Path(__file__).resolve().parent.parent
PBF = ROOT / "data" / "raw" / "uzbekistan-latest.osm.pbf"
OUT = ROOT / "data" / "raw" / "osm_all.json"

KEYS = {
    "tourism": {"museum", "gallery", "attraction", "viewpoint", "zoo", "theme_park", "hotel", "hostel", "guest_house",
                "motel", "apartment", "information", "aquarium", "camp_site"},
    "amenity": {"cinema", "theatre", "arts_centre", "concert_hall", "planetarium", "restaurant", "fast_food", "cafe",
                "ice_cream", "bar", "pub", "nightclub", "marketplace", "bus_station", "pharmacy", "bank",
                "bureau_de_change", "hospital", "circus", "karaoke_box", "food_court", "place_of_worship"},
    "leisure": {"park", "garden", "water_park", "amusement_arcade", "bowling_alley", "ice_rink", "escape_game",
                "sports_centre", "stadium", "resort", "beach_resort", "miniature_golf", "trampoline_park"},
    "shop": {"mall", "department_store", "supermarket", "hypermarket", "souvenir", "gift", "art", "craft",
             "antiques", "carpet", "jewelry", "books", "bazaar", "marketplace", "tea", "spices", "confectionery"},
    "historic": None, "heritage": None, "zoo": None,
    "aeroway": {"aerodrome"},
    "railway": {"station"},
}


def wanted(tags):
    if "name" not in tags and "name:uz" not in tags and "name:ru" not in tags:
        return False
    for k, vals in KEYS.items():
        v = tags.get(k)
        if v and (vals is None or v in vals):
            # Ibodat joylari faqat tarixiy bo'lsa yoki vikipediyada bo'lsa
            if k == "amenity" and v == "place_of_worship" and not (tags.get("historic") or tags.get("wikidata") or tags.get("heritage")):
                continue
            return True
    return False


class H(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.out = []

    def node(self, n):
        t = dict(n.tags)
        if wanted(t):
            self.out.append({"type": "node", "id": n.id, "lat": n.location.lat, "lng": n.location.lon, "tags": t})

    def way(self, w):
        t = dict(w.tags)
        if not wanted(t):
            return
        pts = [(nd.lat, nd.lon) for nd in w.nodes if nd.location.valid()]
        if not pts:
            return
        self.out.append({"type": "way", "id": w.id, "lat": sum(p[0] for p in pts) / len(pts),
                         "lng": sum(p[1] for p in pts) / len(pts), "tags": t})

    def area(self, a):
        # Faqat relation (multipolygon) lar — oddiy yo'llar (way) yuqorida olingan
        if a.from_way():
            return
        t = dict(a.tags)
        if not wanted(t):
            return
        pts = [(n.lat, n.lon) for ring in a.outer_rings() for n in ring if n.location.valid()]
        if pts:
            self.out.append({"type": "relation", "id": a.orig_id(), "lat": sum(p[0] for p in pts) / len(pts),
                             "lng": sum(p[1] for p in pts) / len(pts), "tags": t})


if __name__ == "__main__":
    h = H()
    h.apply_file(str(PBF), locations=True)
    OUT.write_text(json.dumps(h.out, ensure_ascii=False))
    print(f"{len(h.out)} ta obyekt -> {OUT}")
