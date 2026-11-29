"""Zet een variant van de nieuwe sleutelwoorden in kopieën van de trefwoordtabellen in de LOKALE
testdatabase (keyword_<variant>, keyword_mention_<variant>). De productietabellen blijven staan.
Gebruik: python3 _importeer.py <variant> [bronvariant] [max_stukken]
  <variant>     naam van de tabellen; leest <map>/sleutelwoorden-<bronvariant of variant>.txt
  max_stukken   optioneel: laat sleutelwoorden weg die in meer dan zoveel records van het hele
                archief voorkomen (volledige tekst), jaartallen uitgezonderd.
Per proefstuk: de trefwoorden die het model eerder maakte (source MODEL) gaan weg, die uit de
recordvelden (FIELD) blijven, de nieuwe komen erbij (jaartallen als YEAR, de rest als OTHER)."""
import json, re, sys, psycopg2, importlib.util
from pathlib import Path
variant = sys.argv[1]; bron = sys.argv[2] if len(sys.argv) > 2 else variant
grens = int(sys.argv[3]) if len(sys.argv) > 3 else None
c = psycopg2.connect(host="127.0.0.1", port=5435, user="hkh", password="hkh", dbname="hkh"); cur = c.cursor()
kw, km = f"keyword_{variant}", f"keyword_mention_{variant}"
cur.execute(f"DROP TABLE IF EXISTS {km}; DROP TABLE IF EXISTS {kw}")
cur.execute(f"CREATE TABLE {kw} AS SELECT * FROM keyword; CREATE TABLE {km} AS SELECT * FROM keyword_mention")
cur.execute(f"CREATE UNIQUE INDEX ON {kw} (normalized, type); CREATE INDEX ON {kw} USING GIN (normalized gin_trgm_ops)")
cur.execute(f"CREATE INDEX ON {km} (keyword_id); CREATE INDEX ON {km} (collection, ident)")
cur.execute(f"ALTER TABLE {km} ADD COLUMN aantal INTEGER NOT NULL DEFAULT 1")
def tel(tekst, woord):
    patroon = r"(?<!\w)" + r"\s+".join(map(re.escape, woord.split())) + r"(?!\w)"
    n = max(len(re.findall(patroon, tekst, re.I)), len(re.findall(patroon, re.sub(r"(?<=\w)-\s+(?=\w)", "", tekst), re.I)))
    return n or 1
cur.execute("CREATE TABLE IF NOT EXISTS proef_frequentie (woord TEXT PRIMARY KEY, stukken INTEGER NOT NULL)")
cur.execute(f"SELECT max(id) FROM {kw}"); next_id = cur.fetchone()[0] + 1
def frequentie(w):
    cur.execute("SELECT stukken FROM proef_frequentie WHERE woord=%s", (w.lower(),)); r = cur.fetchone()
    if r: return r[0]
    cur.execute("SELECT count(*) FROM collection_item i WHERE i.search_vector @@ phraseto_tsquery('dutch', %s)", (w,)); n = cur.fetchone()[0]
    cur.execute("INSERT INTO proef_frequentie VALUES (%s,%s) ON CONFLICT DO NOTHING", (w.lower(), n)); return n
nieuw = weg = 0
for doc in json.load(open("_index.json")):
    coll, ident = doc["collection"], doc["ident"]
    cur.execute(f"DELETE FROM {km} WHERE collection=%s AND ident=%s AND source='MODEL'", (coll, ident))
    tekst = (Path(doc["name"]) / "origineel.md").read_text()
    woorden = [r.strip() for r in (Path(doc["name"]) / f"sleutelwoorden-{bron}.txt").read_text().splitlines() if r.strip()]
    for w in dict.fromkeys(re.sub(r"\s+", " ", w) for w in woorden):
        jaar = int(w) if re.fullmatch(r"1[5-9]\d\d|20[0-2]\d", w) else None
        if grens and not jaar and frequentie(w) > grens:
            weg += 1; continue
        soort = "YEAR" if jaar else "OTHER"
        cur.execute(f"SELECT id FROM {kw} WHERE normalized=%s AND type=%s", (w, soort)); rij = cur.fetchone()
        if rij: kid = rij[0]
        else:
            kid = next_id; next_id += 1
            cur.execute(f"INSERT INTO {kw} (id, normalized, type) VALUES (%s,%s,%s)", (kid, w, soort))
        cur.execute(f"INSERT INTO {km} (keyword_id, collection, ident, literal, year_from, year_to, source, aantal) SELECT %s,%s,%s,%s,%s,%s,'MODEL',%s WHERE NOT EXISTS (SELECT 1 FROM {km} WHERE keyword_id=%s AND collection=%s AND ident=%s)", (kid, coll, ident, w, jaar, jaar, tel(tekst, w), kid, coll, ident)); nieuw += cur.rowcount
c.commit(); cur.execute(f"ANALYZE {kw}; ANALYZE {km}"); c.commit()
print(variant, "sleutelwoorden erbij:", nieuw, "weggelaten wegens te algemeen:", weg)
