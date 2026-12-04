import json
import re
import shutil
from datetime import datetime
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
MONTHS = "januari februari maart april mei juni juli augustus september oktober november december".split()
env = Environment(
    loader=FileSystemLoader(ROOT / "templates"), autoescape=select_autoescape()
)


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
    return list(pages.values()), archive["photos"]


def href(p):
    return "/" + p["section"] + "/" + p["slug"] + "/"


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
    now = datetime.now(ZoneInfo("Europe/Amsterdam")).date().isoformat()

    def write(path, template, **ctx):
        target = dest / path / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(
            env.get_template(template + ".html").render(
                settings=settings,
                sections=SECTIONS,
                assets=assets,
                today=now,
                href=href,
                local=local,
                **ctx,
            )
        )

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
        write(
            section + "/" + page["slug"],
            "detail",
            page=page,
            castles=castles,
            section=section,
            title=page["title"],
        )
    by["nieuws"].sort(key=lambda p: p.get("date", ""), reverse=True)
    by["agenda"].sort(key=lambda p: p.get("date", ""))
    future = [
        p for p in by["agenda"] if (p.get("end") or p.get("date", ""))[:10] >= now
    ]
    past = [p for p in reversed(by["agenda"]) if p not in future]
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
    for section, items in by.items():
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
            items=future if section == "agenda" else items,
            past=past,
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
        agenda=future[:3],
        news=by["nieuws"][:3],
    )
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
