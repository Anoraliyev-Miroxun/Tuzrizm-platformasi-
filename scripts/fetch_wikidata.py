#!/usr/bin/env python3
"""O'zbekistondagi barcha obidalarni Wikidata'dan yig'adi.

1) SPARQL: madaniy meros (P1435) yoki obida turidagi (masjid, madrasa, maqbara,
   qal'a, arxeologik yodgorlik, muzey...) koordinatali obyektlar ro'yxati.
2) wbgetentities: nomlar (uz/ru/en), tavsif, rasm, turlar, Wikipedia havolalari.
3) Commons: rasm muallifi va litsenziyasi.

Natija: data/raw/wikidata_entities.json
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
UA = "SayyohUzBot/1.0 (Uzbekistan tourism map; open data import)"

CLASSES = ("Q32815 Q44539 Q233324 Q839954 Q57821 Q33506 Q4989906 Q5003624 Q1081138 Q23413 Q16560 Q133215 "
           "Q200141 Q15661340 Q1066848 Q350783 Q12819564 Q1250464 Q575727 Q160742 Q13226383 Q2232001 Q1529096 "
           "Q178561 Q570116 Q207694 Q2977 Q108325 Q1370598 Q34627").split()


def get(url, data=None, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            wait = 15 if "429" in str(e) else 4 * (i + 1)
            print(f"  ! {e} — {wait}s", file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError(url)


def sparql(q, cache=None):
    if cache and os.path.exists(os.path.join(RAW, cache)):
        b = json.load(open(os.path.join(RAW, cache)))["results"]["bindings"]
        return [x["item"]["value"].rsplit("/", 1)[1] for x in b]
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q, "format": "json"})
    return [b["item"]["value"].rsplit("/", 1)[1] for b in get(url)["results"]["bindings"]]


def main():
    ids = set(sparql("SELECT DISTINCT ?item WHERE { ?item wdt:P17 wd:Q265; wdt:P1435 ?h; wdt:P625 ?c . }", "wd_a.json"))
    print("Madaniy meros:", len(ids))
    vals = " ".join("wd:" + c for c in CLASSES)
    more = sparql(f"SELECT DISTINCT ?item WHERE {{ VALUES ?cls {{ {vals} }} ?item wdt:P31 ?cls; wdt:P17 wd:Q265; wdt:P625 ?c . }}", "wd_b.json")
    ids |= set(more)
    print("Jami obyekt:", len(ids))

    out_path = os.path.join(RAW, "wikidata_entities.json")
    ents = json.load(open(out_path)) if os.path.exists(out_path) else {}
    todo = sorted(i for i in ids if i not in ents)
    for k in range(0, len(todo), 50):
        chunk = todo[k:k + 50]
        url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({
            "action": "wbgetentities", "ids": "|".join(chunk), "format": "json",
            "props": "labels|descriptions|claims|sitelinks|aliases", "languages": "uz|ru|en",
            "sitefilter": "enwiki|ruwiki|uzwiki"})
        for qid, e in get(url).get("entities", {}).items():
            c = e.get("claims", {})
            def vals_of(p):
                return [s["mainsnak"].get("datavalue", {}).get("value") for s in c.get(p, []) if s["mainsnak"].get("datavalue")]
            co = vals_of("P625")
            if not co:
                continue
            ents[qid] = {
                "labels": {l: v["value"] for l, v in e.get("labels", {}).items()},
                "aliases": {l: [a["value"] for a in v] for l, v in e.get("aliases", {}).items()},
                "desc": {l: v["value"] for l, v in e.get("descriptions", {}).items()},
                "lat": co[0]["latitude"], "lng": co[0]["longitude"],
                "inst": [v["id"] for v in vals_of("P31")],
                "heritage": [v["id"] for v in vals_of("P1435")],
                "images": vals_of("P18")[:3],
                "sitelinks": {s: v["title"] for s, v in e.get("sitelinks", {}).items()},
                "website": (vals_of("P856") or [""])[0],
            }
        print(f"  {min(k + 50, len(todo))}/{len(todo)}")
        time.sleep(0.5)
    json.dump(ents, open(out_path, "w"), ensure_ascii=False)

    # Turlarning nomlari (kategoriyalash uchun)
    insts = sorted({i for e in ents.values() for i in e["inst"]})
    names = {}
    for k in range(0, len(insts), 50):
        url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({
            "action": "wbgetentities", "ids": "|".join(insts[k:k + 50]), "format": "json", "props": "labels", "languages": "en"})
        for qid, e in get(url).get("entities", {}).items():
            names[qid] = e.get("labels", {}).get("en", {}).get("value", qid)
    json.dump(names, open(os.path.join(RAW, "wikidata_classes.json"), "w"), ensure_ascii=False, indent=0)
    print("Saqlandi:", len(ents), "obyekt,", len(names), "tur")


if __name__ == "__main__":
    main()
