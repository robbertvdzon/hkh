#!/usr/bin/env python3
"""Zet de bestanden uit bron/ samen tot index.html: een enkel bestand dat zonder server opent.
Draaien: python3 bouw.py   (controle van de gegevens: node bron/controle.js)"""
import pathlib, re
here = pathlib.Path(__file__).parent
bron = here / "bron"
gegevens = "\n".join(p.read_text() for p in sorted(bron.glob("[0-9][0-9]-*.js")))
html = (bron / "pagina.html").read_text()
html = html.replace("/*STIJL*/", (bron / "stijl.css").read_text())
html = html.replace("/*GEGEVENS*/", gegevens)
html = html.replace("/*WEERGAVE*/", (bron / "weergave.js").read_text())
assert "</script>" not in gegevens
(here / "index.html").write_text(html)
print("index.html:", len(html) // 1024, "kB")
