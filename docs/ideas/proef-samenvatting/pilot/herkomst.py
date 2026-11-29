#!/usr/bin/env python3
"""Bouwt uit de recordgegevens een herkomstregel en zet die boven samenvatting.md.

Gebruik: python3 herkomst.py <map> [<map> ...]
De regel komt volledig uit de vaste velden van het record (soort stuk, uitgever of blad, datum,
auteur, titel); het model schrijft er niets aan.
"""
import re, sys
from pathlib import Path

MAANDEN = "januari februari maart april mei juni juli augustus september oktober november december".split()
PREFIX = "Herkomst: "

def velden(kop):
    uit = {}
    for regel in kop.splitlines():
        if ": " in regel and not regel.startswith("Velden"):
            sleutel, waarde = regel.split(": ", 1)
            uit[sleutel] = waarde.strip()
    for deel in uit_velden(kop).split("; "):
        if ": " in deel:
            sleutel, waarde = deel.split(": ", 1)
            uit[sleutel.strip()] = waarde.strip()
    return uit

def uit_velden(kop):
    m = re.search(r"^Velden: (.*)$", kop, re.M)
    return m.group(1) if m else ""

def datum(tekst):
    m = re.fullmatch(r"(\d{1,2})-(\d{1,2})-(\d{4})", tekst or "")
    return f"{int(m.group(1))} {MAANDEN[int(m.group(2)) - 1]} {m.group(3)}" if m else ""

def auteur(tekst):
    namen = []
    for naam in (tekst or "").split(" / "):
        achter, _, voor = naam.partition(", ")
        namen.append(f"{voor} {achter}".strip())
    return " en ".join(n for n in namen if n)

def herkomst(kop):
    v = velden(kop)
    collectie = v.get("Record", "").split("/")[0]
    titel = v.get("Titel", "")
    if titel.startswith("Een nog niet beschreven record"):
        titel = ""
    jaar = v.get("Jaar", "") if v.get("Jaar", "None") != "None" else ""
    if collectie == "artikelen":
        delen = ["Artikel uit " + v.get("Medium", "een tijdschrift")
                 + (f" nr. {v['Afleveringsnummer of -datum']}" if v.get("Afleveringsnummer of -datum") else "")
                 + (f" ({v.get('Verschijningsjaar') or jaar})" if v.get("Verschijningsjaar") or jaar else "")]
        if auteur(v.get("Auteur(s)")):
            delen.append("door " + auteur(v.get("Auteur(s)")))
    elif collectie == "transcripties":
        jaar = jaar or v.get("Jaartal (tbv sortering)", "")
        delen = ["Transcriptie van een oud handschrift" + (f" uit {jaar}" if jaar else "")]
    else:
        delen = [v.get("Type publicatie") or "Archiefstuk"]
        if v.get("Uitgever"):
            delen.append(v["Uitgever"])
        if datum(v.get("Datum")) or jaar:
            delen.append(datum(v.get("Datum")) or jaar)
    regel = ", ".join(delen) + "."
    if titel:
        regel += f' Titel: "{titel}".'
    return PREFIX + regel

for map_ in map(Path, sys.argv[1:]):
    kop = (map_ / "origineel.md").read_text().split("Documenttekst:", 1)[0]
    pad = map_ / "samenvatting.md"
    tekst = pad.read_text()
    if tekst.startswith(PREFIX):
        tekst = tekst.split("\n", 1)[1].lstrip("\n")
    regel = herkomst(kop)
    pad.write_text(regel + "\n\n" + tekst)
    print(f"{map_.name}: {regel}")
