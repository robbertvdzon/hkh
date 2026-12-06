import json
import re
import shutil
from datetime import datetime, timedelta
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo
from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = Path(__file__).resolve().parent
SECTIONS = {
    "agenda": "Agenda",
    "nieuws": "Nieuws",
    "ontdek": "Ontdek Heemskerk",
    "geheugen": "Geheugen van Heemskerk",
    "archief": "Archief",
    "educatie": "Educatie",
    "vereniging": "Vereniging",
}
HOME_DEFAULTS = {
    "heading": "Ontdek de geschiedenis van Heemskerk",
    "intro": "Verhalen uit het dorp, bijzondere archiefstukken en activiteiten van de Historische Kring.",
    "address": "A. Verherentstraat 5/2a · 1961 GD Heemskerk",
    "opening": "Maandag en de eerste en derde vrijdag van de maand, 14.00–16.00 uur",
    "phone": "(0251) 25 26 58",
    "fee": "€ 18,75 per jaar",
}
AMSTERDAM = ZoneInfo("Europe/Amsterdam")
MONTHS = "januari februari maart april mei juni juli augustus september oktober november december".split()
env = Environment(
    loader=FileSystemLoader(ROOT / "templates"), autoescape=select_autoescape()
)


def inline_imported_links(block):
    """Match imported link labels to their text. Standalone links follow the paragraph."""
    if not block.get("links"):
        return block
    text = block["text"]
    spans, following = [], []
    for link in block["links"]:
        label = link["title"] or link["href"]
        start = text.find(label) if label else -1
        while start >= 0 and any(start < end and start + len(label) > begin for begin, end, _ in spans):
            start = text.find(label, start + 1)
        if start >= 0:
            spans.append((start, start + len(label), link["href"]))
        else:
            following.append((label, link["href"]))

    runs = []
    offset = 0
    for run in block.get("runs") or [{"text": text, "bold": False}]:
        end = offset + len(run["text"])
        cuts = sorted({offset, end} | {pos for a, b, _ in spans for pos in (a, b) if offset < pos < end})
        for left, right in zip(cuts, cuts[1:]):
            part = {**run, "text": text[left:right]}
            for a, b, href in spans:
                if a <= left < b:
                    part["href"] = href
                    break
            runs.append(part)
        offset = end
    for label, href in following:
        if runs:
            runs.append({"text": " ", "bold": False})
        runs.append({"text": label, "bold": False, "href": href})
    result = {k: v for k, v in block.items() if k != "links"}
    return {**result, "text": "".join(r["text"] for r in runs), "runs": runs}


def date_label(value):
    if not value:
        return ""
    d = datetime.fromisoformat(value)
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


env.filters["datum"] = date_label


def read(name):
    return json.loads((ROOT / "content" / f"{name}.json").read_text())


def seed():
    archive = read("archive")
    pages = {(p["section"], p["slug"]): p for p in archive["records"] + read("current")}
    corrections = {
        ("ontdek", "Expositie-Deutzstraat"): "Expositie Deutzstraat",
        ("vereniging", "historisch huis"): "Heemsstichting",
        ("agenda", "Wie Wat Waar’"): "Wie Wat Waar",
    }
    for page in pages.values():
        if page["section"] == "ontdek" and page["title"].startswith("Kastelen - "):
            name = page["title"].removeprefix("Kastelen - ")
            page["title"] = "Kasteel Assumburg" if name == "Assumburg" else name
        page["title"] = corrections.get((page["section"], page["title"]), page["title"])
        if page["section"] == "educatie" and page.get("category") == "Nog te bepalen":
            page.pop("category")
    return list(pages.values()), archive["photos"]


def href(p):
    return "/" + p["section"] + "/" + p["slug"] + "/"


def agenda_times(page):
    def local_time(value):
        moment = datetime.fromisoformat(value)
        return moment.astimezone(AMSTERDAM) if moment.tzinfo else moment.replace(tzinfo=AMSTERDAM)

    start = local_time(page["date"])
    end = page.get("end")
    if end and len(end) > 10:
        return start, local_time(end)
    # A date without a closing time is inclusive through that local day.
    last_day = local_time(end) if end else start
    return start, last_day.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)


def agenda_phase(page, now):
    start, end = agenda_times(page)
    if now >= end:
        return "past"
    return "upcoming" if now < start else "ongoing"


def build_admin(dest):
    """Package one admin shell with the matching editor, styles and local image catalogue."""
    dest = Path(dest)
    shutil.copytree(ROOT / "admin", dest, dirs_exist_ok=True)
    config_path = dest / "config.json"
    config = json.loads(config_path.read_text())
    config["media"] = read("media")
    config_path.write_text(json.dumps(config, ensure_ascii=False))
    def versioned(match):
        area, name = match.groups()
        asset = (dest if area == "admin" else ROOT / "assets") / name
        return f"/{area}/{name}?v={sha256(asset.read_bytes()).hexdigest()[:12]}"

    index = dest / "index.html"
    index.write_text(re.sub(r'/(admin|assets)/([\w.-]+\.(?:js|css|json))(?=")', versioned, index.read_text()))


def build(dest, pages, photos, upload_dir=None, home=None, photo_info=None):
    settings = {**HOME_DEFAULTS, **(home or {})}
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    media = read("media") if (ROOT / "content/media.json").exists() else {}
    assets = {
        p.name: "/assets/" + p.name + "?v=" + sha256(p.read_bytes()).hexdigest()[:12]
        for p in (ROOT / "assets").iterdir()
        if p.suffix in (".js", ".css")
    }
    internal = {p["slug"]: href(p) for p in pages}

    def local(value):
        if not value:
            return ""
        if value in media:
            return media[value]
        source = urlsplit(value)
        if source.hostname in (
            "www.historischekringheemskerk.nl",
            "historischekringheemskerk.nl",
        ):
            slug = source.path.rstrip("/").split("/")[-1]
            aliases = {
                "evenementen": "/agenda/",
                "lid-worden-van-de-historische-kring-heemskerk": "/lid-worden/",
            }
            if slug in aliases:
                return aliases[slug]
            if slug in internal:
                return internal[slug]
        if value.startswith("/") and not value.startswith("//"):
            return value
        return (
            value
            if urlsplit(value).scheme in ("https", "http", "mailto", "tel")
            else ""
        )

    for folder in ("assets", "media"):
        if (ROOT / folder).is_dir():
            shutil.copytree(ROOT / folder, dest / folder, dirs_exist_ok=True)
    if upload_dir:
        referenced = set(
            re.findall(
                r"/uploads/([a-f0-9]{32}\.(?:webp|pdf))", json.dumps([pages, photos])
            )
        )
        for name in referenced:
            (dest / "uploads").mkdir(exist_ok=True)
            shutil.copyfile(Path(upload_dir) / name, dest / "uploads" / name)
    now = datetime.now(AMSTERDAM)

    def write(path, template, **ctx):
        target = dest / path if path.endswith(".html") else dest / path / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(
            env.get_template(template + ".html").render(
                settings=settings,
                sections=SECTIONS,
                assets=assets,
                href=href,
                local=local,
                **ctx,
            )
        )

    search_entries = []
    def add_entry(title, url, section, words):
        search_entries.append(dict(title=title, url=url, section=section, text=" ".join(words.split())))

    for section, label in SECTIONS.items():
        add_entry(label, f"/{section}/", "Onderdeel", "")
    add_entry("Contact en openingstijden", "/contact/", "Praktische informatie",
              f"Adres route telefoon e-mailadres bezoek Historisch Huis {settings['address']} {settings['opening']}")
    add_entry("Lid worden", "/lid-worden/", "Praktische informatie",
              f"Lidmaatschap contributie kosten {settings['fee']}")
    by = {section: [] for section in SECTIONS}
    castles = sorted(
        (
            p
            for p in pages
            if p["section"] == "ontdek" and p["slug"].startswith("kastelen-")
        ),
        key=lambda p: p["title"],
    )
    for page in pages:
        section = page["section"]
        if section not in by or not re.fullmatch(r"[\w%-]+", page["slug"]):
            raise ValueError("Ongeldig pagina-adres")
        by[section].append(page)
        words = [page.get(field) or "" for field in ("category", "area", "location", "narrator")]
        for block in page.get("blocks", []):
            words.extend([block.get("text") or "", block.get("caption") or ""])
            words.extend(block.get("items") or [])
        add_entry(page["title"], href(page), SECTIONS[section], " ".join(words))
        write(
            section + "/" + page["slug"],
            "detail",
            page={**page, "blocks": [inline_imported_links(b) for b in page.get("blocks", [])]},
            castles=castles,
            inline_cover=any(b.get("kind") == "image" and b.get("size") and b.get("src") == page.get("image")
                             for b in page.get("blocks", [])),
            activity_open=section == "agenda" and agenda_phase(page, now) != "past",
            section=section,
            title=page["title"],
        )
        if section == "agenda" and page.get("registration", True) and agenda_phase(page, now) != "past":
            write(f"agenda/{page['slug']}/inschrijven", "registration", page=page,
                  section=section, title="Inschrijven · " + page["title"])
    by["nieuws"].sort(key=lambda p: p.get("date", ""), reverse=True)
    calendar = {"upcoming": [], "ongoing": [], "past": []}
    for page in sorted(by["agenda"], key=lambda p: agenda_times(p)[0]):
        calendar[agenda_phase(page, now)].append(page)
    calendar["past"].sort(key=lambda p: agenda_times(p)[1], reverse=True)
    for section, key in [
        ("geheugen", "category"),
        ("ontdek", "category"),
        ("geheugen", "area"),
    ]:
        groups = sorted(
            {p.get(key) for p in by[section] if p.get(key) and p.get(key) != "."}
        )
        for label in groups:
            path = section + "/" + key + "-" + sha256(label.encode()).hexdigest()[:10]
            write(
                path,
                "index",
                section=section,
                title=label,
                items=[p for p in by[section] if p.get(key) == label],
                past=[],
            )
    # Keep the previous URL for bookmarks. Its four stories remain in their normal topic lists.
    without_area = [p for p in by["geheugen"] if p.get("area") in (None, "", ".")]
    if without_area:
        write(
            "geheugen/area-" + sha256(b".").hexdigest()[:10],
            "index",
            section="geheugen",
            title="Verhalen zonder buurtvermelding",
            items=without_area,
            past=[],
        )
    association_order = {
        slug: position for position, slug in enumerate([
            "over-historische-kring-heemskerk", "openstelling-historisch-huis", "bestuursleden-hkh",
            "werkgroepen", "uitgaven", "heemsstichting", "links", "financien", "beleidsplan",
        ])
    }
    by["vereniging"].sort(key=lambda p: (
        p["slug"] in ("juridische-disclaimer", "privacy-integriteitsregeling"),
        association_order.get(p["slug"], len(association_order)), p["title"].casefold()
    ))
    highlights = {"over-historische-kring-heemskerk", "openstelling-historisch-huis", "werkgroepen"}
    for section, items in by.items():
        featured = []
        if section == "vereniging":
            featured = [p for p in items if p["slug"] in highlights and p.get("image")]
            items = [p for p in items if p not in featured]
        categories = []
        if section in ("geheugen", "ontdek"):
            for key in ("category", "area") if section == "geheugen" else ("category",):
                categories.extend(
                    (
                        label,
                        "/"
                        + section
                        + "/"
                        + key
                        + "-"
                        + sha256(label.encode()).hexdigest()[:10]
                        + "/",
                    )
                    for label in sorted(
                        {p.get(key) for p in items if p.get(key) and p.get(key) != "."}
                    )
                )
        write(
            section,
            "archief" if section == "archief" else "index",
            section=section,
            title=SECTIONS[section],
            categories=categories,
            items=calendar["upcoming"] if section == "agenda" else items,
            featured=featured,
            ongoing=calendar["ongoing"],
            past=calendar["past"],
        )
    write(
        "",
        "home",
        section="",
        title="",
        photos=[
            {
                "src": local(p),
                "alt": (photo_info or {}).get(p, {}).get("alt", ""),
                "focus": (photo_info or {}).get(p, {}).get("focus", "center"),
            }
            for p in photos
        ],
        agenda=calendar["upcoming"][:3],
        news=by["nieuws"][:3],
    )
    write("website-zoeken", "site-search", section="", title="Zoeken op de website")
    (dest / "website-zoeken" / "paginas.json").write_text(json.dumps(search_entries, ensure_ascii=False, separators=(",", ":")))
    write("404.html", "not-found", section="", title="Pagina niet gevonden")
    write("zoeken", "archief", section="archief", title="Zoekscherm", search_only=True)
    write(
        "archief/medewerkers",
        "medewerkers",
        section="archief",
        title="Verdiepend archiefonderzoek",
    )
    for section, title in [
        ("contact", "Contact"),
        ("lid-worden", "Lid worden"),
        ("afmelden", "Afmelden"),
    ]:
        write(section, "form", title=title, section=section)


if __name__ == "__main__":
    import sys

    build(sys.argv[1], *seed())
