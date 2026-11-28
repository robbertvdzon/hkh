#!/usr/bin/env python3
"""Zet alle stukken met lange documenttekst klaar voor de herverwerking.

Gebruik: python3 exporteer.py <werkmap> [--min-tekens 1500]
Leest uit een (kopie van de) hkh-database; de verbinding komt uit de omgevingsvariabelen PGHOST,
PGPORT, PGUSER, PGPASSWORD en PGDATABASE. Er wordt alleen gelezen.

Per stuk komt er een map <werkmap>/stukken/<collectie>_<ident>/origineel.md met bovenaan de
recordgegevens en daaronder de documenttekst. <werkmap>/index.json bevat per stuk de map, de lengte
en de md5 van de documenttekst (waarmee het inlezen later controleert dat de tekst niet gewijzigd
is). <werkmap>/batches/batch-NNN.txt bevat per regel een map; een batch is hoogstens ongeveer
100.000 tekens en 25 stukken, zodat één agent hem helemaal kan lezen.
"""
import hashlib, json, os, sys
from pathlib import Path
import psycopg2

werk = Path(sys.argv[1])
min_tekens = int(sys.argv[sys.argv.index("--min-tekens") + 1]) if "--min-tekens" in sys.argv else 1500
BATCH_TEKENS, BATCH_STUKKEN = 100_000, 25

c = psycopg2.connect(host=os.environ.get("PGHOST", "127.0.0.1"), port=os.environ.get("PGPORT", "5435"),
                     user=os.environ.get("PGUSER", "hkh"), password=os.environ.get("PGPASSWORD", "hkh"),
                     dbname=os.environ.get("PGDATABASE", "hkh"))
c.set_session(readonly=True)
cur = c.cursor()
cur.execute("""SELECT collection, ident, title, year, fields, description, document_text
               FROM collection_item WHERE length(document_text) > %s
               ORDER BY collection, length(document_text) DESC, ident""", (min_tekens,))
index = []
for collection, ident, title, year, fields, description, text in cur:
    naam = f"{collection}_{ident}"
    map_ = werk / "stukken" / naam
    map_.mkdir(parents=True, exist_ok=True)
    velden = fields if isinstance(fields, dict) else json.loads(fields or "{}")
    # Lege velden en velden die de titel of beschrijving herhalen gaan niet mee.
    velden = {k: v for k, v in velden.items() if str(v).strip() and str(v).strip() not in ((title or "").strip(), (description or "").strip())}
    kop = (f"Record: {collection}/{ident}\nTitel: {title}\nJaar: {year}\n"
           f"Velden: {'; '.join(f'{k}: {v}' for k, v in velden.items())}\n"
           f"Beschrijving: {description or ''}\n\nDocumenttekst:\n")
    (map_ / "origineel.md").write_text(kop + text)
    index.append({"name": naam, "collection": collection, "ident": ident, "chars": len(text),
                  "textHash": hashlib.md5(text.encode("utf-8")).hexdigest()})
(werk / "index.json").write_text(json.dumps(index, indent=1, ensure_ascii=False))

# Batches per collectie: grote stukken eerst, zodat een batch stukken van vergelijkbare lengte bevat.
(werk / "batches").mkdir(exist_ok=True)
for oud in (werk / "batches").glob("batch-*.txt"):
    oud.unlink()
batches, huidig, tekens, collectie = [], [], 0, None
for stuk in index:
    if huidig and (stuk["collection"] != collectie or tekens + stuk["chars"] > BATCH_TEKENS or len(huidig) >= BATCH_STUKKEN):
        batches.append(huidig); huidig, tekens = [], 0
    huidig.append(stuk["name"]); tekens += stuk["chars"]; collectie = stuk["collection"]
if huidig:
    batches.append(huidig)
for n, batch in enumerate(batches, 1):
    (werk / "batches" / f"batch-{n:03d}.txt").write_text("\n".join(batch) + "\n")
print(f"{len(index)} stukken, {sum(s['chars'] for s in index)} tekens, {len(batches)} batches")
