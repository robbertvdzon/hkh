"""Zoekt elke toetsvraag met elke variant van de sleutelwoorden en kijkt waar het stuk waar de
vraag bij hoort in de rangorde komt. Gebruik: python3 _vergelijk.py oud v1 s2 ...
('oud' = de tabellen uit productie). Schrijft _zoekresultaat-<variant>.json en een tabel."""
import json, sys, psycopg2
from _zoek import search
c = psycopg2.connect(host="127.0.0.1", port=5435, user="hkh", password="hkh", dbname="hkh"); cur = c.cursor()
vragen = json.load(open("_vragen-alle.json"))
termen = {**json.load(open("_termen-deel1.json")), **json.load(open("_termen-deel2.json"))}
pilot = {(d["collection"], d["ident"]) for d in json.load(open("_index.json"))}
def pct(n, t): return f"{100*n/t:.0f}%"
print("| Variant | Hele archief: plaats 1 | eerste 10 | eerste 50 | Binnen proef: plaats 1 | eerste 3 | Niet gevonden | Ruis | Onderwerpvragen eerste 10 | binnen proef plaats 1 |")
print("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
for spec in sys.argv[1:]:
    # spec = variant[:r][:t0.1]  (r = richtingcorrectie, t = gewicht van de telling)
    delen = spec.split(":"); variant = delen[0]; richting = "r" in delen[1:]
    telling = next((float(d[1:]) for d in delen[1:] if d.startswith("t")), 0.0)
    kw, km = ("keyword", "keyword_mention") if variant == "oud" else (f"keyword_{variant}", f"keyword_mention_{variant}")
    uit = []
    for v in vragen:
        naam = v["id"].split("#")[0]; coll, ident = naam.split("_", 1); doel = (coll, ident)
        res = search(cur, termen.get(v["id"], []), kw, km, richting=richting, telling=telling)
        refs = [ref for ref, _, _ in res]; binnen = [r for r in refs if r in pilot]
        uit.append({"id": v["id"], "soort": v["soort"], "vraag": v["vraag"], "termen": termen.get(v["id"], []),
                    "rang": refs.index(doel) + 1 if doel in refs else None,
                    "rang_binnen_proef": binnen.index(doel) + 1 if doel in binnen else None,
                    "ruis": sum(1 for r in refs[:50] if r in pilot and r != doel)})
    json.dump(uit, open(f"_zoekresultaat-{spec.replace(':', '-')}.json", "w"), ensure_ascii=False, indent=1)
    n = len(uit); top = lambda veld, k, sel=uit: pct(sum(1 for x in sel if x[veld] and x[veld] <= k), len(sel))
    ond = [x for x in uit if x["soort"] == "onderwerp"]
    print(f"| {spec} | {top('rang',1)} | {top('rang',10)} | {top('rang',50)} | {top('rang_binnen_proef',1)} | {top('rang_binnen_proef',3)} | {sum(1 for x in uit if not x['rang'])} | {sum(x['ruis'] for x in uit)/n:.1f} | {top('rang',10,ond)} | {top('rang_binnen_proef',1,ond)} |", flush=True)
