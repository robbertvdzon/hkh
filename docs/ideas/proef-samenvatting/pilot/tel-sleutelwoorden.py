#!/usr/bin/env python3
"""Telt per sleutelwoord hoe vaak het in origineel.md voorkomt en schrijft sleutelwoorden.md.

Gebruik: python3 tel-sleutelwoorden.py <map> [<map> ...]
Leest <map>/origineel.md en <map>/sleutelwoorden.txt (één sleutelwoord per regel, van het model).
Een sleutelwoord telt als het als heel woord voorkomt, ongeacht hoofdletters; woorden die in de
tekst aan het eind van een regel zijn afgebroken ("Baar- demans") tellen mee.
Vindt het script zo niets, dan telt het nog eens zonder spaties en leestekens, zodat een woord dat
door de OCR is verminkt ("brandweer: kazerne", "DeurenStadskantoor") toch gevonden wordt.
"""
import re, sys
from pathlib import Path

def tel(tekst, woord):
    patroon = r"(?<!\w)" + r"\s+".join(map(re.escape, woord.split())) + r"(?!\w)"
    return len(re.findall(patroon, tekst, re.IGNORECASE))

def kaal(s):
    return re.sub(r"[\W_]+", "", s.lower())

def tel_alles(tekst, aaneen, kale_tekst, woord):
    n = max(tel(tekst, woord), tel(aaneen, woord))
    return n or (kale_tekst.count(kaal(woord)) if len(kaal(woord)) >= 5 else 0)

for map_ in map(Path, sys.argv[1:]):
    tekst = (map_ / "origineel.md").read_text()
    aaneen = re.sub(r"(?<=\w)-\s+(?=\w)", "", tekst)
    woorden = list(dict.fromkeys(r.strip() for r in (map_ / "sleutelwoorden.txt").read_text().splitlines() if r.strip()))
    kale_tekst = kaal(tekst)
    geteld = sorted(((w, tel_alles(tekst, aaneen, kale_tekst, w)) for w in woorden), key=lambda p: (-p[1], p[0].lower()))
    regels = ["| Sleutelwoord | Aantal |", "| --- | --- |"] + [f"| {w.replace('|', ' ')} | {n} |" for w, n in geteld]
    (map_ / "sleutelwoorden.md").write_text("\n".join(regels) + "\n")
    nul = [w for w, n in geteld if n == 0]
    print(f"{map_.name}: {len(woorden)} sleutelwoorden, {len(nul)} niet teruggevonden {nul}")
