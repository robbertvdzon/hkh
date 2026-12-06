"""Editorial and form API. Published HTML is served separately by nginx."""

import hashlib
import io
import os
import re
import secrets
import shutil
import uuid
import tempfile
import zipfile
from urllib.parse import urlsplit
from datetime import datetime
from pathlib import Path
import psycopg
import requests
from flask import Flask, abort, jsonify, request, send_file
from PIL import Image, ImageOps, UnidentifiedImageError
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from werkzeug.exceptions import HTTPException
import staff_research
from render import ROOT, SECTIONS, HOME_DEFAULTS, AMSTERDAM, agenda_phase, agenda_times, build, seed, inline_imported_links

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024
DATA = Path(os.environ.get("HKH_WEB_DATA", "/data"))
SECTIONS_EDIT = [s for s in SECTIONS if s != "archief"] + [
    "homepage",
    "contact",
    "lid-worden",
    "inschrijvingen",
]
SAFE_SLUG = re.compile(r"[a-z0-9][a-z0-9%-]{0,180}")


def db():
    url = os.environ["HKH_DATABASE_URL"].removeprefix("jdbc:")
    return psycopg.connect(
        url,
        user=os.environ["HKH_DATABASE_USER"],
        password=os.environ["HKH_DATABASE_PASSWORD"],
        row_factory=dict_row,
    )


def lock(conn):
    conn.execute("select pg_advisory_xact_lock(6170421)")


def published(conn):
    rows = conn.execute(
        "select section,published from web_page where published is not null order by section,slug"
    ).fetchall()
    return [r["published"] for r in rows if r["section"] != "homepage"], next(
        (r["published"]["photos"] for r in rows if r["section"] == "homepage"), []
    )


def publish_files(conn):
    pages, photos = published(conn)
    releases = DATA / "edities"
    releases.mkdir(parents=True, exist_ok=True)
    release = releases / uuid.uuid4().hex
    try:
        home = conn.execute(
            "select published from web_page where section='homepage' and slug='fotos'"
        ).fetchone()
        build(
            release,
            pages,
            photos,
            DATA / "uploads",
            (home or {}).get("published", {}).get("settings", {}),
            (home or {}).get("published", {}).get("photoInfo", {}),
        )
        pointer = DATA / ("current-" + uuid.uuid4().hex)
        pointer.symlink_to(release.relative_to(DATA))
        pointer.replace(DATA / "current")
    except Exception:
        shutil.rmtree(release, ignore_errors=True)
        raise
    old = sorted(releases.iterdir(), key=lambda i: i.stat().st_mtime, reverse=True)
    for item in old[2:]:
        shutil.rmtree(item, ignore_errors=True)


def initialize():
    with db() as conn:
        lock(conn)
        conn.execute((ROOT / "schema.sql").read_text())
        initial_staff = os.getenv("HKH_INITIAL_STAFF_EMAIL", "").strip().lower()
        if initial_staff:
            conn.execute("insert into web_permission(email,sections) values(%s,array['onderzoek']) on conflict do nothing", (initial_staff,))
        pages, photos = seed()
        for p in pages + [
            dict(
                section="homepage", slug="fotos", title="Homepagefoto’s", photos=photos
            )
        ]:
            conn.execute(
                "insert into web_page(section,slug,draft,published) values(%s,%s,%s,%s) on conflict(section,slug) do update set draft=excluded.draft,published=excluded.published where web_page.version=1 and web_page.draft=web_page.published and web_page.draft is distinct from excluded.draft",
                (p["section"], p["slug"], Jsonb(p), Jsonb(p)),
            )
        publish_files(conn)


def identity():
    bearer = request.headers.get("Authorization", "")
    if not bearer.startswith("Bearer "):
        abort(401)
    try:
        response = requests.get(
            os.environ.get("HKH_BACKEND", "http://backend:8080") + "/api/auth/me",
            headers={"Authorization": bearer},
            timeout=6,
        )
    except requests.RequestException:
        abort(503)
    if response.status_code != 200:
        abort(401 if response.status_code in (401, 403) else 503)
    return response.json()


def rights(conn, user=None):
    user = user if user is not None else identity()
    if "ADMIN" in user.get("roles", []):
        return SECTIONS_EDIT + ["onderzoek", "toegang", "techniek"]
    if user.get("editorialRole"):
        selected = user["editorialRole"]
        sections = [selected] if selected in SECTIONS_EDIT + ["onderzoek"] else []
    else:
        row = conn.execute(
            "select sections from web_permission where email=%s",
            (user["email"].strip().lower(),),
        ).fetchone()
        sections = list(row["sections"]) if row else []
    if "agenda" in sections and "inschrijvingen" not in sections:
        sections.append("inschrijvingen")
    return sections


def is_staff(conn, user):
    if user.get("editorialRole"):
        return user["editorialRole"] == "onderzoek"
    return conn.execute(
        "select exists(select 1 from web_permission where email=%s and 'onderzoek'=any(sections)) as member",
        (user["email"].strip().lower(),),
    ).fetchone()["member"]


@app.get("/api/redactie/onderzoek/toegang")
def research_access():
    with db() as c:
        return jsonify(isStaff=is_staff(c, identity()))


def staff_email(conn):
    user = identity()
    if not is_staff(conn, user):
        abort(403)
    return user["email"].strip().lower()


staff_research.register(app, db, staff_email)


def require(conn, section):
    # Research-only access is checked by staff_email and grants no editorial operations.
    if section == "onderzoek" or section not in rights(conn):
        abort(403)


def bad(message):
    abort(400, description=message)


def clean(value, limit):
    if not isinstance(value, str) or len(value) > limit:
        bad("Controleer de ingevulde tekst.")
    return value.strip()


@app.errorhandler(HTTPException)
def error(exc):
    return jsonify(
        error=exc.description
        if exc.code == 400
        else {
            401: "Log opnieuw in.",
            403: "U heeft hiervoor geen toegang.",
            409: "Dit item is intussen gewijzigd. Open het opnieuw.",
            413: "Dit bestand is te groot.",
        }.get(exc.code, "Dit verzoek kon niet worden verwerkt.")
    ), exc.code


@app.get("/api/redactie/collectiestand")
def archive_counts():
    with db() as c:
        require(c, "techniek")
        counts = c.execute("""select count(*) filter(where nullif(document_text,'') is not null) texts,
                (select count(*) from document_card where error is null) cards from collection_item""").fetchone()
        return jsonify(**counts, environment=os.getenv("HKH_ENVIRONMENT_LABEL", "de huidige omgeving"))


@app.get("/api/redactie/account")
def account():
    with db() as c:
        user = identity()
        sections = rights(c, user)
        role = user.get("editorialRole")
        is_admin = "ADMIN" in user.get("roles", [])
        return jsonify(sections=sections, isStaff=is_staff(c, user),
                       canSwitchRole=bool(role or is_admin), activeRole="admin" if is_admin else role)


def editable_row(row):
    if "blocks" in row["draft"]:
        row["draft"]["blocks"] = [inline_imported_links(b) for b in row["draft"]["blocks"]]
    return row


@app.get("/api/redactie/items/<section>")
def items(section):
    with db() as c:
        require(c, section)
        return jsonify([
            editable_row(row) for row in c.execute(
                "select draft,version,published is not null as online,draft is distinct from published as gewijzigd from web_page where section=%s and not deleted order by draft->>'date' desc nulls last,draft->>'title'",
                (section,),
            ).fetchall()
        ])


@app.post("/api/redactie/items/<section>")
def save(section):
    body = request.get_json()
    with db() as c:
        require(c, section)
        if section not in SECTIONS_EDIT:
            abort(404)
        lock(c)
        slug = clean(body.get("slug", ""), 180)
        if not SAFE_SLUG.fullmatch(slug):
            bad("Het pagina-adres is ongeldig.")
        row = c.execute(
            "select draft,version,deleted from web_page where section=%s and slug=%s for update",
            (section, slug),
        ).fetchone()
        if row and row["deleted"]:
            abort(409)
        if (row["version"] if row else 0) != body.get("version"):
            abort(409)
        p = row["draft"] if row else dict(section=section, slug=slug, blocks=[])
        if section == "homepage":
            photos = body.get("photos")
            if slug != "fotos" or not isinstance(photos, list) or len(photos) > 150:
                bad("Ongeldige fotolijst.")
            previous = p.get("photos", [])
            if any(
                not isinstance(s, str) or (s not in previous and not valid_upload(s))
                for s in photos
            ):
                bad("Kies een geüploade foto.")
            p["photos"] = list(dict.fromkeys(photos))
            supplied = body.get("photoInfo", p.get("photoInfo", {}))
            if not isinstance(supplied, dict):
                bad("Controleer de fotogegevens.")
            p["photoInfo"] = {}
            for url in photos:
                info = supplied.get(url, {})
                if not isinstance(info, dict):
                    bad("Controleer de fotogegevens.")
                focus = info.get("focus", "center")
                if focus not in ("top", "center", "bottom"):
                    bad("Kies een uitsnede.")
                p["photoInfo"][url] = {
                    "alt": clean(info.get("alt", ""), 200),
                    "focus": focus,
                }
            if "settings" in body:
                p["settings"] = {
                    k: clean(body["settings"].get(k, default), 400) or default
                    for k, default in HOME_DEFAULTS.items()
                }
        else:
            title = clean(body.get("title"), 200)
            if not title:
                bad("Vul een titel in.")
            p["title"] = title
            if section == "nieuws" and not body.get("date") and not p.get("date"):
                body["date"] = datetime.now(AMSTERDAM).isoformat(
                    timespec="minutes"
                )
            for key in ("date", "end", "location"):
                if key in body:
                    p[key] = clean(body[key], 220)
            for key in ("date", "end"):
                if p.get(key):
                    try:
                        datetime.fromisoformat(p[key])
                    except ValueError:
                        bad("Controleer de datum.")
            if section == "agenda" and not p.get("date"):
                bad("Kies een datum.")
            if section in ("agenda","educatie") and "registration" in body:
                if not isinstance(body["registration"], bool):
                    bad("Controleer de keuze voor het formulier.")
                p["registration"] = body["registration"]
            if "capacity" in body:
                cap = body["capacity"]
                if not isinstance(cap, int) or not 0 <= cap <= 100000:
                    bad("Controleer het aantal plaatsen.")
                p["capacity"] = cap
            if "image" in body and body["image"] != p.get("image"):
                if body["image"] and not valid_upload(body["image"]):
                    bad("Kies een geüploade foto.")
                p["image"] = body["image"]
            if "blocks" in body:
                blocks = body["blocks"]
                if not isinstance(blocks, list) or len(blocks) > 400:
                    bad("Te veel tekstblokken.")
                # Preserve rich imported blocks unless a volunteer edits them.
                previous = p.get("blocks", [])
                for b in blocks:
                    if b in previous:
                        continue
                    if (
                        isinstance(b, dict)
                        and b.get("kind") == "document"
                        and valid_upload(b.get("src"), "pdf")
                        and clean(b.get("text"), 200)
                    ):
                        continue
                    if section in SECTIONS and isinstance(b, dict):
                        if b.get("kind") == "image" and set(b) <= {"kind","src","alt","caption","size"}:
                            if "size" in b and b["size"] not in ("small", "medium", "large"):
                                bad("Kies een geldig fotoformaat.")
                            # Imported photos may keep their original URL when only their size changes.
                            image_fields = {k:v for k,v in b.items() if k != "size"}
                            if any(old.get("kind") == "image" and image_fields == {k:v for k,v in old.items() if k != "size"} for old in previous):
                                continue
                            if not valid_upload(b.get("src")):
                                bad("Kies een geüploade foto.")
                            clean(b.get("alt", ""), 400)
                            clean(b.get("caption", ""), 400)
                            continue
                        if b.get("kind") == "list" and set(b) <= {"kind","items","lines","ordered"}:
                            if not isinstance(b.get("ordered", False), bool):
                                bad("Controleer de nummering.")
                            lines = b.get("items")
                            if not isinstance(lines, list) or not 1 <= len(lines) <= 400:
                                bad("Controleer de opsomming.")
                            styles = b.get("lines", [None] * len(lines))
                            if not isinstance(styles, list) or len(styles) != len(lines):
                                bad("Controleer de opmaak van de opsomming.")
                            for line, runs in zip(lines, styles):
                                clean(line, 20000)
                                check_runs(line, runs)
                            continue
                    if (
                        not isinstance(b, dict)
                        or b.get("kind") not in ("heading", "text")
                        or not {"kind", "text"} <= b.keys() <= {"kind", "text", "links", "runs"}
                    ):
                        bad("Ongeldige alinea.")
                    clean(b["text"], 20000)
                    check_runs(b["text"], b.get("runs"))
                    if "links" in b:
                        # Only existing imported links may move with edited article text.
                        old_links = [link for old in previous for link in old.get("links", [])]
                        if not isinstance(b["links"], list) or any(link not in old_links for link in b["links"]):
                            bad("Onbekende link in de artikeltekst.")
                p["blocks"] = blocks
        version = body["version"] + 1
        c.execute(
            "insert into web_page(section,slug,draft,version) values (%s,%s,%s,%s) on conflict(section,slug) do update set draft=excluded.draft,version=excluded.version",
            (section, slug, Jsonb(p), version),
        )
        if body.get("withdraw") is True:
            if section == "homepage":
                bad("Kies voor de homepage een nieuwe selectie.")
            c.execute(
                "update web_page set published=null where section=%s and slug=%s",
                (section, slug),
            )
            publish_files(c)
        if body.get("publish") is True:
            c.execute(
                "update web_page set published=draft where section=%s and slug=%s",
                (section, slug),
            )
            if section == "agenda":
                promote_waitlist(c, slug)
            publish_files(c)
        return jsonify(version=version)


def valid_href(value):
    if not isinstance(value, str) or not 1 <= len(value) <= 4096:
        return False
    if re.search(r"[\s\x00-\x1f\x7f\\]", value):
        return False
    if value.startswith("/"):
        return not value.startswith("//")
    try:
        parts = urlsplit(value)
        if parts.scheme in ("https", "http"):
            return bool(parts.hostname) and parts.port != 0
        return parts.scheme in ("mailto", "tel") and bool(parts.path) and not parts.netloc
    except ValueError:
        return False


def check_runs(text, runs):
    if runs is None:
        return
    if not isinstance(runs, list) or len(runs) > 2000:
        bad("Controleer de tekstopmaak.")
    for run in runs:
        if not isinstance(run, dict) or not {"text", "bold"} <= run.keys() <= {"text", "bold", "italic", "href"} or not all(isinstance(run.get(key, False), bool) for key in ("bold", "italic")):
            bad("Controleer de tekstopmaak.")
        if "href" in run and not valid_href(run["href"]):
            bad("Vul een geldig linkadres in.")
        clean(run["text"], 20000)
    if "".join(run["text"] for run in runs) != text:
        bad("Tekst en opmaak komen niet overeen.")


@app.get("/api/redactie/<section>/<slug>/foto/<filename>")
def draft_photo(section, slug, filename):
    url = "/uploads/" + filename
    with db() as c:
        require(c, section)
        page = c.execute("select draft from web_page where section=%s and slug=%s and not deleted", (section, slug)).fetchone()
        if not page or not valid_upload(url):
            abort(404)
        draft = page["draft"]
        if draft.get("image") != url and not any(b.get("src") == url for b in draft.get("blocks", [])):
            abort(404)
        return send_file(DATA / "uploads" / filename, mimetype="image/webp")


def valid_upload(url, extension="webp"):
    return (
        isinstance(url, str)
        and re.fullmatch(r"/uploads/[0-9a-f]{32}\." + extension, url)
        and (DATA / url.lstrip("/")).is_file()
    )


@app.post("/api/redactie/upload/<section>")
def upload(section):
    with db() as c:
        require(c, section)
    file = request.files.get("file")
    if file is None:
        bad("Kies een foto.")
    if (file.filename or "").lower().endswith(".pdf") and section != "homepage":
        header = file.read(5)
        if header != b"%PDF-":
            bad("Kies een geldig PDF-bestand.")
        file.seek(0)
        folder = DATA / "uploads"
        folder.mkdir(parents=True, exist_ok=True)
        name = uuid.uuid4().hex + ".pdf"
        file.save(folder / name)
        return jsonify(url="/uploads/" + name)
    try:
        with Image.open(file) as src:
            if src.width * src.height > 40000000:
                bad("De foto is te groot.")
            img = ImageOps.exif_transpose(src).convert("RGB")
            img.thumbnail((1600, 1600))
    except (OSError, ValueError, UnidentifiedImageError):
        bad("Kies een leesbaar afbeeldingsbestand.")
    folder = DATA / "uploads"
    folder.mkdir(parents=True, exist_ok=True)
    name = uuid.uuid4().hex + ".webp"
    img.save(folder / name, quality=83)
    return jsonify(url="/uploads/" + name)


@app.route("/api/redactie/toegang", methods=["GET", "POST"])
def permissions():
    with db() as c:
        require(c, "toegang")
        if request.method == "GET":
            return jsonify(
                c.execute(
                    "select email,sections from web_permission order by email"
                ).fetchall()
            )
        data = request.get_json()
        email = clean(data.get("email"), 254).lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            bad("Vul een e-mailadres in.")
        sections = data.get("sections", [])
        if not isinstance(sections, list) or any(
            s not in SECTIONS_EDIT + ["onderzoek"] for s in sections
        ):
            bad("Onbekend onderdeel.")
        c.execute(
            "insert into web_permission values(%s,%s) on conflict(email) do update set sections=excluded.sections",
            (email, sections),
        )
        return jsonify(message="Toegang opgeslagen.")


@app.get("/api/redactie/items/agenda/<slug>")
def agenda_item(slug):
    with db() as c:
        require(c, "agenda")
        page = c.execute("""
            select draft,version,published is not null as online from web_page
            where section='agenda' and slug=%s and not deleted
        """, (slug,)).fetchone()
        if not page:
            abort(404)
        return jsonify(editable_row(page))


@app.delete("/api/redactie/items/agenda/<slug>")
def remove_event(slug):
    with db() as c:
        require(c, "agenda")
        lock(c)
        removed = c.execute("""
            update web_page set published=null, deleted=true, version=version+1
            where section='agenda' and slug=%s and version=%s and not deleted
            returning slug
        """, (slug, request.get_json().get("version"))).fetchone()
        if not removed:
            abort(409)
        publish_files(c)
        return jsonify(message="Agenda-item verwijderd.")


@app.get("/api/redactie/agenda/inschrijflijsten")
def registration_lists():
    with db() as c:
        require(c, "inschrijvingen")
        rows = c.execute("""
            select p.slug, p.draft->>'title' as title, p.draft->>'date' as date, p.draft->>'end' as end,
                   p.version,p.deleted,p.published is null as unpublished,p.draft is distinct from p.published as changed,
                   coalesce((coalesce(p.published,p.draft)->>'capacity')::int,0) as capacity,
                   coalesce(sum((s.details->>'count')::int) filter(where s.status='ingeschreven'),0) as registered,
                   coalesce(sum((s.details->>'count')::int) filter(where s.status='wachtlijst'),0) as waiting
            from web_page p left join web_submission s on s.kind='inschrijving' and s.slug=p.slug
            where p.section='agenda' group by p.section,p.slug order by p.draft->>'date' desc
        """).fetchall()
        now = datetime.now(AMSTERDAM)
        for row in rows:
            row["phase"] = agenda_phase(row, now) if row["date"] else "undated"
            if row["date"]:
                row["date"] = agenda_times(row)[0].isoformat()
        return jsonify(rows)


@app.get("/api/redactie/agenda/<slug>/plaatsen")
def available_places(slug):
    with db() as c:
        row = c.execute("""
            select published, (select coalesce(sum((details->>'count')::int),0)
                from web_submission where kind='inschrijving' and slug=%s and status='ingeschreven') as registered
            from web_page where section='agenda' and slug=%s and published is not null
        """, (slug, slug)).fetchone()
        if not row:
            abort(404)
        page = row["published"]
        capacity = page.get("capacity")
        return jsonify(registered=row["registered"], remaining=max(0, capacity-row["registered"]) if capacity else None,
                       open=page.get("registration", True) and agenda_phase(page, datetime.now(AMSTERDAM)) != "past")


@app.get("/api/redactie/aanvragen/<section>")
def submissions(section):
    with db() as c:
        require(c, section)
        return jsonify(
            c.execute(
                """select s.id,s.kind,s.slug,s.details,s.status,s.created_at,
                          coalesce(p.published->>'title',p.draft->>'title') as title
                   from web_submission s left join web_page p on p.slug=s.slug
                       and p.section=case s.kind when 'inschrijving' then 'agenda' else s.kind end
                   where s.section=%s and (%s::text is null or s.slug=%s) order by s.id desc""",
                (section, request.args.get("activiteit"), request.args.get("activiteit")),
            ).fetchall()
        )


@app.put("/api/redactie/aanvragen/inschrijvingen/<int:number>")
def edit_registration(number):
    body = request.get_json()
    with db() as c:
        require(c, "inschrijvingen")
        lock(c)
        row = c.execute("""
            select s.slug,s.status,s.details,coalesce(p.published,p.draft) as page
            from web_submission s join web_page p on p.section='agenda' and p.slug=s.slug
            where s.id=%s and s.kind='inschrijving' and not p.deleted for update of s
        """, (number,)).fetchone()
        if not row:
            abort(404)
        if body.get("previous") != {"status": row["status"], "details": row["details"]}:
            abort(409)
        details = dict(row["details"])
        for field, limit in (("name", 200), ("email", 254), ("message", 3000)):
            details[field] = clean(body.get(field), limit)
        if not details["name"] or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", details["email"]):
            bad("Vul een naam en een geldig e-mailadres in.")
        count = body.get("count")
        if type(count) is not int or not 1 <= count <= 100000:
            bad("Vul een geldig aantal personen in.")
        status = body.get("status")
        if status not in ("ingeschreven", "wachtlijst", "afgemeld"):
            bad("Kies een geldige status.")
        details["count"] = count
        before = row["details"]["count"] if row["status"] == "ingeschreven" else 0
        after = count if status == "ingeschreven" else 0
        capacity = row["page"].get("capacity")
        if capacity and after > before and occupied(c, row["slug"]) + after - before > capacity:
            bad("Er zijn te weinig plaatsen. Kies een kleiner aantal of zet de inschrijving op de wachtlijst.")
        c.execute("update web_submission set details=%s,status=%s where id=%s", (Jsonb(details), status, number))
        if after < before or (row["status"] == "wachtlijst" and
                              (status != "wachtlijst" or count < row["details"]["count"])):
            skip = number if status == "wachtlijst" and row["status"] != status else None
            promote_waitlist(c, row["slug"], skip)
        return jsonify(message="Inschrijving bijgewerkt.")


@app.post("/api/redactie/aanvragen/<section>/<int:number>")
def handle_submission(section, number):
    with db() as c:
        require(c, section)
        lock(c)
        row = c.execute(
            "select slug,kind,status from web_submission where section=%s and id=%s for update",
            (section, number),
        ).fetchone()
        if not row:
            abort(404)
        status = request.get_json().get("status")
        if row["kind"] == "inschrijving":
            if status != "afgemeld" or row["status"] == "afgemeld":
                bad("Deze inschrijving is al afgehandeld.")
        elif status not in ("afgehandeld", "ontvangen"):
            bad("Onbekende status.")
        c.execute("update web_submission set status=%s where id=%s", (status, number))
        if row["kind"] == "inschrijving":
            promote_waitlist(c, row["slug"])
        return jsonify(message="Opgeslagen.")


@app.get("/api/redactie/website.zip")
def export_site():
    with db() as c:
        require(c, "techniek")
        c.execute("select pg_advisory_xact_lock_shared(6170421)")
        root = (DATA / "current").resolve(strict=True)
        output = tempfile.SpooledTemporaryFile(max_size=4 * 1024 * 1024)
        with zipfile.ZipFile(
            output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=1
        ) as archive:
            for file in sorted(root.rglob("*")):
                if file.is_file():
                    archive.write(file, file.relative_to(root))
        output.seek(0)
        return send_file(
            output,
            mimetype="application/zip",
            as_attachment=True,
            download_name="hkh-website.zip",
        )


@app.after_request
def public_cors(response):
    response.headers["Cache-Control"] = "no-store"
    origin = request.headers.get("Origin")
    allowed = os.environ.get("HKH_PUBLIC_WEB_ORIGINS", "").split(",")
    public_form = request.path == "/api/redactie/formulieren"
    research_api = request.path == staff_research.ROOT or request.path.startswith(staff_research.ROOT + "/")
    places_api = request.endpoint == "available_places"
    if (public_form or places_api or research_api) and origin and origin in allowed:
        response.headers.update(
            {
                "Access-Control-Allow-Origin": origin,
                "Access-Control-Allow-Methods": "GET, POST, OPTIONS" if research_api else ("GET, OPTIONS" if places_api else "POST, OPTIONS"),
                "Access-Control-Allow-Headers": "Content-Type, Authorization" if research_api else "Content-Type",
            }
        )
        response.vary.add("Origin")
    return response


def tokenhash(token):
    return hashlib.sha256(token.encode()).hexdigest()


@app.post("/api/redactie/formulieren")
def submit():
    data = request.get_json()
    kind = data.get("kind")
    sections = {
        "contact": "contact",
        "educatie": "educatie",
        "lid-worden": "lid-worden",
        "inschrijving": "inschrijvingen",
    }
    with db() as c:
        lock(c)
        if kind == "afmelden":
            row = c.execute(
                "update web_submission set status='afgemeld' where cancel_hash=%s and status!='afgemeld' returning slug",
                (tokenhash(clean(data.get("token"), 160)),),
            ).fetchone()
            if not row:
                bad("Deze afmeldlink is verlopen of al gebruikt.")
            promote_waitlist(c, row["slug"])
            return jsonify(message="Uw aanmelding is geannuleerd.")
        if kind not in sections:
            abort(404)
        receipt = clean(data.get("receipt", ""), 128) or secrets.token_hex(32)
        if not re.fullmatch(r"[a-f0-9]{64}", receipt):
            bad("Ververs de pagina en probeer het opnieuw.")
        key = tokenhash("request:" + receipt)
        old = c.execute(
            "select kind,status from web_submission where request_hash=%s", (key,)
        ).fetchone()
        if old:
            return confirmation(
                old["status"],
                receipt if old["kind"] == "inschrijving" else None,
                old["kind"],
            )
        slug = clean(data.get("slug", ""), 180)
        details = {
            k: clean(data.get(k, ""), n)
            for k, n in [
                ("name", 160),
                ("email", 254),
                ("school", 200),
                ("message", 3000),
            ]
        }
        if not details["name"] or not re.fullmatch(
            r"[^\s@]+@[^\s@]+\.[^\s@]+", details["email"]
        ):
            bad("Vul uw naam en e-mailadres in.")
        if kind == "contact" and not details["message"]:
            bad("Vul uw bericht in.")
        if kind == "lid-worden":
            for field in ("address", "postcode", "city"):
                details[field] = clean(data.get(field, ""), 200)
                if not details[field]:
                    bad("Vul uw volledige adres in.")
            if data.get("privacy") != "on":
                bad("Lees en bevestig het privacyreglement.")
        if kind == "educatie" and not details["school"]:
            bad("Vul uw school en groep in.")
        status = "ontvangen"
        cancel = None
        if kind in ("educatie", "inschrijving"):
            page = c.execute(
                "select published from web_page where section=%s and slug=%s",
                ("agenda" if kind == "inschrijving" else "educatie", slug),
            ).fetchone()
            if not page or not page["published"]:
                abort(404)
            if page["published"].get("registration") is False:
                bad("U kunt zich voor dit onderdeel niet aanmelden.")
        if kind == "inschrijving":
            p = page["published"]
            if agenda_phase(p, datetime.now(AMSTERDAM)) == "past":
                bad("De activiteit is afgelopen.")
            try:
                count = int(data.get("count", 1))
            except (ValueError, TypeError):
                bad("Controleer het aantal personen.")
            if not 1 <= count <= 10:
                bad("Kies 1 tot 10 personen.")
            details["count"] = count
            status = (
                "wachtlijst"
                if p.get("capacity") and occupied(c, slug) + count > p["capacity"]
                else "ingeschreven"
            )
            cancel = receipt
        c.execute(
            "insert into web_submission(section,kind,slug,details,status,cancel_hash,request_hash) values(%s,%s,%s,%s,%s,%s,%s)",
            (
                sections[kind],
                kind,
                slug,
                Jsonb(details),
                status,
                tokenhash(cancel) if cancel else None,
                key,
            ),
        )
        return confirmation(status, cancel, kind)


def confirmation(status, cancel, kind):
    return jsonify(
        message={
            "ingeschreven": "Uw inschrijving is opgeslagen.",
            "wachtlijst": "U staat op de wachtlijst.",
            "afgemeld": "Deze inschrijving is afgemeld.",
        }.get(
            status,
            {
                "contact": "Uw bericht is ontvangen.",
                "lid-worden": "Uw aanmelding is ontvangen door de ledenadministratie.",
                "educatie": "Uw aanvraag is ontvangen door de werkgroep Educatie.",
            }.get(kind, "Uw aanvraag is ontvangen."),
        ),
        cancel=cancel,
    )


def occupied(c, slug):
    return c.execute(
        "select coalesce(sum((details->>'count')::int),0) as n from web_submission where slug=%s and status='ingeschreven'",
        (slug,),
    ).fetchone()["n"]


def promote_waitlist(c, slug, skip=None):
    page = c.execute(
        "select published from web_page where section='agenda' and slug=%s", (slug,)
    ).fetchone()
    if not page or not page["published"]:
        return
    cap = page["published"].get("capacity")
    remaining = cap - occupied(c, slug) if cap else float("inf")
    for row in c.execute(
        "select id,details from web_submission where slug=%s and status='wachtlijst' and id is distinct from %s::bigint order by id",
        (slug, skip),
    ):
        if row["details"]["count"] > remaining:
            break
        remaining -= row["details"]["count"]
        c.execute(
            "update web_submission set status='ingeschreven' where id=%s", (row["id"],)
        )


if __name__ == "__main__":
    initialize()
