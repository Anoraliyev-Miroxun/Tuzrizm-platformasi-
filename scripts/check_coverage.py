#!/usr/bin/env python3
"""Mashhur obidalar seed'da borligini tekshirish: python3 scripts/check_coverage.py"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from heritage import norm  # noqa: E402

MUST = """Registon|Go'ri Amir|Gur-e-Amir|Гур-Эмир;Bibixonim|Bibi-Khanym;Shohi Zinda|Shah-i-Zinda;Ulug'bek rasadxonasi|Ulugh Beg Observatory;
Afrosiyob|Afrasiyab;Xo'ja Doniyor|Daniel;Imom Buxoriy|Imam al-Bukhari;Ruhobod|Rukhobod;Xo'ja Ahror|Khoja Akhrar;
Ark|Ark of Bukhara;Somoniylar|Samanid;Poi Kalon|Po-i-Kalan;Kalon minora|Kalyan Minaret;Chor Minor;Labi Hovuz|Lyabi;
Sitorai Mohi Xosa|Sitorai;Bahouddin Naqshband|Baha-ud-Din;Chor Bakr|Chor-Bakr;Mag'oki Attori|Magoki;Ulug'bek madrasasi Buxoro|Ulugbek Madrasah;
Abdulazizxon|Abdulaziz Khan;Chashma Ayub|Chashma-Ayub;Bolo Hovuz|Bolo Haouz;Raboti Malik|Rabati Malik;Varaxsha|Varakhsha;
Ichan qal'a|Itchan Kala;Kalta Minor;Islom Xo'ja|Islam Khoja;Juma masjidi Xiva|Juma Mosque;Toshhovli|Tash Hauli;Pahlavon Mahmud|Pahlavan Mahmud;
Ayoz qal'a|Ayaz Kala;Tuproq qal'a|Toprak Kala;Qo'y qirilgan qal'a|Koy Krylgan;Mizdahkan;Savitskiy|Savitsky;Chilpiq|Chilpyk;Gyaur qal'a|Gyaur Kala;
Oqsaroy|Ak-Saray;Dor ut-Tilovat|Dorut Tilovat;Ko'k Gumbaz|Kok Gumbaz;Dor us-Siyodat|Dorus Saodat;Hazrati Imom|Hazrat Imam;
Fayoztepa|Fayaz Tepe;Qoratepa|Kara Tepe;Sulton Saodat|Sultan Saodat;Hakim at-Termiziy|Al-Hakim at-Tirmidhi;Kirk Kiz|Qirq qiz;
Zurmala;Jarqo'rg'on|Jarkurgan;Dalvarzintepa|Dalverzin;Xolchayon|Khalchayan;Kampirtepa|Kampir Tepe;Termiz arxeologiya|Archaeological Museum Termez;
Xudoyorxon|Khudayar Khan;Jome masjidi Qo'qon|Jami Mosque Kokand;Norbo'tabiy|Narbuta;Dahmai Shohon|Dakhmai Shakhon;Modarixon;
Kukeldash|Kukeldash;Barakxon|Barak Khan;Shayx Xovandi Tohur|Sheikhantaur;Zangiota|Zangi Ata;Hazrati Imom Toshkent|Khast Imam;
Amir Temur muzeyi|Timurid;Romanov|Romanov Palace;Oqtosh|Chimgan;Minor masjidi|Minor Mosque;
Sarmishsoy|Sarmishsay;Nurota|Nurata;Sardoba Malik|Malik Sardoba;Qosim Shayx|Kasim Sheikh;Mir Arab|Mir-i-Arab;
Bobur|Babur;Axsikent|Akhsikent;Mulla Qirg'iz|Mulla Kyrgyz;Shoh Fozil|Shah Fazil;Ming O'rik|Mingurik;Kuva|Quva""".replace("\n", "")

places = json.loads((Path(__file__).parent.parent / "data" / "seed.json").read_text())
hay = [(norm(" ".join([p["name"]["uz"], p["name"].get("ru", ""), p["name"].get("en", ""), p.get("aliases", "")])), p) for p in places]
missing = []
for group in MUST.split(";"):
    alts = [a.strip() for a in group.split("|") if a.strip()]
    keys = [norm(a) for a in alts]
    hit = next((p for h, p in hay if any(re.search(r"\b" + re.escape(k), h) for k in keys)), None)
    if not hit:
        missing.append(alts[0])
print(f"Tekshirildi: {len(MUST.split(';'))}, topilmadi: {len(missing)}")
for m in missing:
    print("  -", m)
