#!/usr/bin/env python3
"""Controleert de uitvoer van de herverwerking en maakt er één bundel van voor het inlezen in hkh.

Gebruik: python3 bundel.py <werkmap> [--uit kaarten.jsonl.gz] [--alleen-controle]

Per stuk verwacht het script in <werkmap>/stukken/<map>/ de bestanden omschrijving.md,
samenvatting.md en sleutelwoorden.txt naast origineel.md. Het telt per sleutelwoord hoe vaak het in
de tekst staat (hele woorden, ongeacht hoofdletters; afgebroken woorden en door de OCR verminkte
woorden tellen mee), zet de herkomstregel uit de recordgegevens boven de samenvatting en schrijft
per stuk één regel JSON in de bundel:
  {"collection", "ident", "textHash", "description", "digest", "keywords": [[sleutelwoord, aantal], ...]}

Een stuk dat niet door de controle komt gaat NIET in de bundel en staat in <werkmap>/afgekeurd.json
met de reden, zodat het opnieuw gedaan kan worden.
"""
import gzip, importlib.util, json, re, sys
from pathlib import Path

werk = Path(sys.argv[1])
uit = Path(sys.argv[sys.argv.index("--uit") + 1]) if "--uit" in sys.argv else werk / "kaarten.jsonl.gz"
alleen_controle = "--alleen-controle" in sys.argv

hier = Path(__file__).parent
bron = (hier / "herkomst.py").read_text().split("\nfor map_ in map(Path, sys.argv[1:]):")[0]
herkomst_mod = {}
exec(compile(bron, "herkomst.py", "exec"), herkomst_mod)
herkomst = herkomst_mod["herkomst"]
PREFIX = herkomst_mod["PREFIX"]

def tel(tekst, woord):
    patroon = r"(?<!\w)" + r"\s+".join(map(re.escape, woord.split())) + r"(?!\w)"
    return len(re.findall(patroon, tekst, re.IGNORECASE))

def kaal(s):
    return re.sub(r"[\W_]+", "", s.lower())

def lees(pad):
    return pad.read_text().strip() if pad.exists() else ""

# Stukken die na bekijken toch goed zijn (bijvoorbeeld zwaar verminkte OCR, waar het model de woorden
# terecht heeft hersteld en ze dus niet letterlijk in de tekst staan): één mapnaam per regel.
toegestaan = set(lees(werk / "toegestaan.txt").split())
index = json.loads((werk / "index.json").read_text())
goed, afgekeurd, totaal = [], [], {"tekens": 0, "samenvatting": 0, "sleutelwoorden": 0, "niet_gevonden": 0}
for stuk in index:
    map_ = werk / "stukken" / stuk["name"]
    origineel = (map_ / "origineel.md").read_text()
    kop, tekst = origineel.split("Documenttekst:\n", 1)
    omschrijving, samenvatting = lees(map_ / "omschrijving.md"), lees(map_ / "samenvatting.md")
    if samenvatting.startswith(PREFIX):
        samenvatting = samenvatting.split("\n", 1)[1].strip() if "\n" in samenvatting else ""
    woorden = list(dict.fromkeys(re.sub(r"\s+", " ", r).strip(" \t-•*|") for r in lees(map_ / "sleutelwoorden.txt").splitlines()))
    woorden = [w for w in woorden if w]
    redenen = []
    if not omschrijving: redenen.append("geen omschrijving")
    elif len(omschrijving) > 900: redenen.append(f"omschrijving te lang ({len(omschrijving)})")
    if not samenvatting: redenen.append("geen samenvatting")
    elif len(samenvatting) < min(300, 0.05 * len(tekst)): redenen.append(f"samenvatting erg kort ({len(samenvatting)} bij {len(tekst)})")
    elif len(samenvatting) > 1.1 * len(tekst): redenen.append(f"samenvatting langer dan de tekst ({len(samenvatting)} bij {len(tekst)})")
    if not woorden: redenen.append("geen sleutelwoorden")
    elif any(len(w) > 120 for w in woorden): redenen.append("sleutelwoord langer dan 120 tekens")
    aaneen, kale = re.sub(r"(?<=\w)-\s+(?=\w)", "", origineel), kaal(origineel)
    geteld = []
    for w in woorden:
        n = max(tel(origineel, w), tel(aaneen, w)) or (kale.count(kaal(w)) if len(kaal(w)) >= 5 else 0)
        geteld.append([w, n])
    nul = [w for w, n in geteld if n == 0]
    if woorden and len(nul) > max(3, 0.25 * len(woorden)): redenen.append(f"{len(nul)} van {len(woorden)} sleutelwoorden staan niet in de tekst")
    if redenen and stuk["name"] in toegestaan and not any(r.startswith("geen") for r in redenen):
        redenen = []
    if redenen:
        afgekeurd.append({"name": stuk["name"], "redenen": redenen})
        continue
    geteld.sort(key=lambda p: (-p[1], p[0].lower()))
    digest = herkomst(kop) + "\n\n" + samenvatting
    goed.append({"collection": stuk["collection"], "ident": stuk["ident"], "textHash": stuk["textHash"],
                 "description": omschrijving, "digest": digest, "keywords": geteld})
    totaal["tekens"] += len(tekst); totaal["samenvatting"] += len(samenvatting)
    totaal["sleutelwoorden"] += len(geteld); totaal["niet_gevonden"] += len(nul)

(werk / "afgekeurd.json").write_text(json.dumps(afgekeurd, indent=1, ensure_ascii=False))
if not alleen_controle:
    with gzip.open(uit, "wt", encoding="utf-8") as f:
        for kaart in goed:
            f.write(json.dumps(kaart, ensure_ascii=False) + "\n")
deel = 100 * totaal["samenvatting"] / max(1, totaal["tekens"])
print(f"{len(goed)} goed, {len(afgekeurd)} afgekeurd of nog niet klaar van {len(index)}; samenvatting {deel:.0f}% van de tekst; "
      f"{totaal['sleutelwoorden']} sleutelwoorden, {totaal['niet_gevonden']} niet letterlijk teruggevonden"
      + ("" if alleen_controle else f"; bundel: {uit}"))
