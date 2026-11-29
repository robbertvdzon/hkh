"""Nabootsing van KeywordSearchService.search (backend/.../research/KeywordSearch.kt) in Python,
zodat dezelfde zoekopdracht tegen de oude en de nieuwe sleutelwoorden kan lopen.
Zelfde SQL, zelfde scores en bonussen; alleen de tabelnamen zijn instelbaar."""
import re

MAX_VARIANTS, MAX_PER_TERM, MAX_TEXT_PER_TERM = 25, 200, 60
TEXT_SCORE, YEAR_SCORE, TITLE_BONUS, TEXT_BONUS, STRONG = 0.45, 0.4, 0.6, 0.3, 0.6

def esc(v):
    return v.replace("!", "!!").replace("%", "!%").replace("_", "!_")

def search(cur, terms, kw="keyword", km="keyword_mention", limit=300, richting=False, telling=0.0):
    """richting: een trefwoord dat maar een deel van de zoekterm dekt ("Velsen" bij "Joop van Velsen")
    telt naar verhouding van zijn lengte in plaats van volledig.
    telling: gewicht voor hoe vaak het trefwoord in het stuk voorkomt (kolom aantal in de mention-tabel)."""
    hits, seen = {}, set()
    def record(ref, term, score, title, has_text, strong=False, via=None):
        h = hits.setdefault(ref, {"per": {}, "title": False, "text": False, "strong": False, "via": set()})
        h["per"][term] = max(h["per"].get(term, 0), score)
        h["title"] |= bool(title); h["text"] |= bool(has_text); h["strong"] |= bool(strong or title); h["via"].add(via)
    for raw in terms:
        term = re.sub(r"\s+", " ", raw.strip())
        if len(term) < 2 or term.lower() in seen:
            continue
        seen.add(term.lower())
        pattern = "%" + esc(term) + "%"
        if term.isdigit() and 1500 <= int(term) <= 2100:
            y = int(term)
            cur.execute(f"""SELECT i.collection, i.ident, (coalesce(length(i.document_text),0)>0) FROM collection_item i
                WHERE ((i.year BETWEEN %s AND %s) OR EXISTS (SELECT 1 FROM {km} m WHERE m.collection=i.collection AND m.ident=i.ident
                  AND m.year_from IS NOT NULL AND m.year_from <= %s AND coalesce(m.year_to, m.year_from) >= %s))
                ORDER BY abs(coalesce(i.year, %s) - %s), i.collection, i.ident LIMIT {MAX_PER_TERM}""", (y-2, y+2, y+2, y-2, y, y))
            for c, i, d in cur.fetchall():
                record((c, i), term, YEAR_SCORE, False, d, via="jaar")
            continue
        sim = ("GREATEST(word_similarity(%s, k.normalized), word_similarity(k.normalized, %s) * LEAST(1.0, length(k.normalized)::float / length(%s)))"
               if richting else "GREATEST(word_similarity(%s, k.normalized), word_similarity(k.normalized, %s))")
        cur.execute(f"""SELECT k.id, {sim} AS s
            FROM {kw} k WHERE %s <%% k.normalized OR k.normalized <%% %s OR k.normalized ILIKE %s ESCAPE '!'
            ORDER BY s DESC, length(k.normalized), k.normalized LIMIT {MAX_VARIANTS}""", ((term, term, term) if richting else (term, term)) + (term, term, pattern))
        variants = cur.fetchall()
        if variants:
            ids = ",".join(str(v[0]) for v in variants)
            gewicht = f" * (1 + {telling} * LEAST(log(2, GREATEST(m.aantal, 1)), 4))" if telling else ""
            case = " ".join(f"WHEN {v[0]} THEN {v[1]}" for v in variants)
            cur.execute(f"""SELECT m.collection, m.ident, MAX((CASE m.keyword_id {case} ELSE 0 END){gewicht}) AS s,
                   bool_or(i.title ILIKE %s ESCAPE '!'), bool_or(coalesce(length(i.document_text),0)>0)
                FROM {km} m JOIN collection_item i ON i.collection=m.collection AND i.ident=m.ident
                WHERE m.keyword_id IN ({ids}) GROUP BY m.collection, m.ident
                ORDER BY s DESC, m.collection, m.ident LIMIT {MAX_PER_TERM}""", (pattern,))
            for c, i, s, t, d in cur.fetchall():
                record((c, i), term, float(s), t, d, strong=float(s) >= STRONG, via="sleutelwoord")
        cur.execute(f"""SELECT i.collection, i.ident, ts_rank(i.search_vector, q) AS r, (i.title ILIKE %s ESCAPE '!'),
                   (coalesce(length(i.document_text),0)>0)
            FROM collection_item i, websearch_to_tsquery('dutch', %s) q WHERE i.search_vector @@ q
            ORDER BY r DESC, i.collection, i.ident LIMIT {MAX_TEXT_PER_TERM}""", (pattern, term))
        for c, i, r, t, d in cur.fetchall():
            record((c, i), term, TEXT_SCORE + min(float(r), 0.2), t, d, via="tekst")
    def total(h):
        return sum(h["per"].values()) + 0.5 * (len(h["per"]) - 1) + (TITLE_BONUS if h["title"] else 0) + (TEXT_BONUS if h["text"] else 0)
    ranked = sorted(hits.items(), key=lambda kv: (-total(kv[1]), f"{kv[0][0]}/{kv[0][1]}"))[:limit]
    return [(ref, round(total(h), 2), h) for ref, h in ranked]
