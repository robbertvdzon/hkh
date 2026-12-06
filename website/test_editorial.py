"""Integration with an isolated, local PostgreSQL database."""

from datetime import datetime
import os
import unittest
from unittest.mock import patch
from uuid import uuid4
import cms
from render import AMSTERDAM, agenda_phase


class CalendarBoundaries(unittest.TestCase):
    def test_timed_event_and_inclusive_end_date(self):
        def phase(page, instant):
            return agenda_phase(page, datetime.fromisoformat(instant).replace(tzinfo=AMSTERDAM))

        event = {"date": "2026-12-15T19:30", "end": "2026-12-15T21:30"}
        self.assertEqual(phase(event, "2026-12-15T19:29"), "upcoming")
        self.assertEqual(phase(event, "2026-12-15T19:30"), "ongoing")
        self.assertEqual(phase(event, "2026-12-15T21:30"), "past")
        exhibition = {"date": "2026-10-24", "end": "2027-04-08"}
        self.assertEqual(phase(exhibition, "2027-04-08T23:59"), "ongoing")
        self.assertEqual(phase(exhibition, "2027-04-09T00:00"), "past")
        self.assertEqual(phase({"date": "2026-12-04"}, "2026-12-05T00:00"), "past")


class EditorialWorkflow(unittest.TestCase):
    def setUp(self):
        if not os.environ.get("HKH_DATABASE_URL", "").startswith(
            "postgresql://127.0.0.1:"
        ):
            self.skipTest("Start a local disposable PostgreSQL first")
        self.client = cms.app.test_client()
        self.slug = "demo-" + uuid4().hex

    def test_agenda_role_and_admin_in_same_role_share_permissions(self):
        email = self.slug + "@example.invalid"
        with cms.db() as conn:
            conn.execute("insert into web_permission values (%s, array['agenda'])", (email,))
        for who in [{"email": email, "roles": []},
                    {"email": "beheer@example.invalid", "roles": [], "editorialRole": "agenda"}]:
            with patch.object(cms, "identity", return_value=who):
                account = self.client.get("/api/redactie/account").get_json()
                self.assertEqual(account["sections"], ["agenda", "inschrijvingen"])
                self.assertEqual(account["canSwitchRole"], "editorialRole" in who)
                self.assertFalse(account["isStaff"])
                self.assertEqual(self.client.get("/api/redactie/agenda/inschrijflijsten").status_code, 200)
                self.assertEqual(self.client.get("/api/redactie/toegang").status_code, 403)

    def test_publish_permission_waitlist_cancel_and_conflicting_edit(self):
        url = "/api/redactie/items/agenda"
        item = dict(
            slug=self.slug,
            title="Historische wandeling",
            version=0,
            date="2030-01-02T10:00",
            capacity=1,
            blocks=[],
        )
        self.assertEqual(self.client.post(url, json=item).status_code, 401)
        with patch.object(cms, "rights", return_value=["nieuws"]):
            self.assertEqual(self.client.post(url, json=item).status_code, 403)
        with patch.object(cms, "rights", return_value=["agenda"]):
            self.assertEqual(self.client.post(url, json=item).status_code, 200)
            page = cms.DATA / "current" / "agenda" / self.slug / "index.html"
            self.assertFalse(page.exists())
            item.update(version=1, publish=True)
            self.assertEqual(self.client.post(url, json=item).status_code, 200)
            self.assertIn(item["title"], page.read_text())
            self.assertEqual(self.client.post(url, json=item).status_code, 409)
        endpoint = "/api/redactie/formulieren"
        data = dict(
            kind="inschrijving",
            slug=self.slug,
            name="Test",
            email="test@example.invalid",
            count=1,
        )
        first = self.client.post(endpoint, json=data).get_json()
        self.assertIn("opgeslagen", first["message"])
        places = "/api/redactie/agenda/" + self.slug + "/plaatsen"
        self.assertEqual(self.client.get(places).get_json(), {"remaining": 0, "registered": 1, "open": True})
        self.assertNotIn('data-kind="inschrijving"', page.read_text())
        self.assertIn('data-kind="inschrijving"', (page.parent / "inschrijven/index.html").read_text())
        second = self.client.post(endpoint, json=data).get_json()
        self.assertIn("wachtlijst", second["message"])
        self.assertEqual(
            self.client.post(
                endpoint, json=dict(kind="afmelden", token=first["cancel"])
            ).status_code,
            200,
        )
        with patch.object(cms, "rights", return_value=["inschrijvingen"]):
            rows = self.client.get("/api/redactie/aanvragen/inschrijvingen").get_json()
            states = [row["status"] for row in rows if row["slug"] == self.slug]
            self.assertEqual(states, ["ingeschreven", "afgemeld"])

    def test_news_editor_can_reopen_formatted_draft_with_uploaded_photo(self):
        from io import BytesIO
        from PIL import Image

        upload = BytesIO()
        Image.new("RGB", (4, 4)).save(upload, format="PNG")
        upload.seek(0)
        with patch.object(cms, "rights", return_value=["nieuws"]):
            result = self.client.post("/api/redactie/upload/nieuws", data={"file": (upload, "nieuws.png")})
            self.assertEqual(result.status_code, 200)
            src = result.get_json()["url"]
            blocks = [
                {"kind":"list", "items":["Heemskerk"], "lines":[[{"text":"Heemskerk","bold":True,"italic":True}]]},
                {"kind":"image", "src":src, "size":"medium"},
            ]
            body = dict(slug=self.slug, title="Nieuws uit de kring", blocks=blocks, image=src, version=0)
            self.assertEqual(self.client.post("/api/redactie/items/nieuws", json=body).status_code, 200)
            url = f"/api/redactie/nieuws/{self.slug}/foto/{src.split('/')[-1]}"
            with self.client.get(url) as photo:
                self.assertEqual(photo.status_code, 200)
                self.assertEqual(photo.mimetype, "image/webp")
        with patch.object(cms, "rights", return_value=["agenda"]):
            self.assertEqual(self.client.get(url).status_code, 403)

    def test_imported_and_inline_links_survive_edit_and_publication(self):
        from psycopg.types.json import Jsonb
        url = "/api/redactie/items/nieuws"
        old = {"kind": "text", "text": "Luister naar de podcast.", "links": [
            {"title": "de podcast", "href": "https://example.org/podcast"},
            {"title": "Agenda", "href": "/agenda/"},
        ]}
        page = dict(section="nieuws", slug=self.slug, title="Podcast", blocks=[old])
        with cms.db() as conn:
            conn.execute("insert into web_page (section,slug,draft) values ('nieuws',%s,%s)",
                         (self.slug, Jsonb(page)))
        with patch.object(cms, "rights", return_value=["nieuws"]):
            def reopen():
                return next(r for r in self.client.get(url).get_json() if r["draft"]["slug"] == self.slug)

            row = reopen()
            block = row["draft"]["blocks"][0]
            self.assertEqual(block["text"], "Luister naar de podcast. Agenda")
            self.assertEqual([(r["text"], r["href"]) for r in block["runs"] if "href" in r],
                             [("de podcast", "https://example.org/podcast"), ("Agenda", "/agenda/")])
            run = {"text": "Mail ons", "bold": True, "italic": True, "href": "mailto:redactie@example.org"}
            numbered = {"kind": "list", "ordered": True, "items": ["Mail ons"], "lines": [[run]]}
            body = {**page, "blocks": [block, numbered], "version": row["version"], "publish": True}
            self.assertEqual(self.client.post(url, json=body).status_code, 200)
            self.assertEqual(reopen()["draft"]["blocks"], body["blocks"])
            html = (cms.DATA / "current" / "nieuws" / self.slug / "index.html").read_text()
            self.assertIn('naar <a href="https://example.org/podcast">de podcast</a>.', html)
            self.assertIn('<ol><li><a href="mailto:redactie@example.org"><strong><em>Mail ons</em>', html)
            for address in ("javascript:void(0)", "//example.org", "/\\example.org", "https://[invalid"):
                run["href"] = address
                self.assertEqual(self.client.post(url, json={**body, "version": 2}).status_code, 400)

    def test_registration_correction_capacity_and_removal(self):
        item_url = "/api/redactie/items/agenda"
        event_url = item_url + "/" + self.slug
        roster = "/api/redactie/aanvragen/inschrijvingen"
        page = dict(slug=self.slug, title="Proefwandeling", date="2031-02-01T10:00", capacity=4,
                    blocks=[], version=0, publish=True)
        def participants():
            rows = self.client.get(roster + "?activiteit=" + self.slug).get_json()
            return {r["details"]["name"]: r for r in rows}

        def correction(row, **changes):
            return self.client.put(roster + "/" + str(row["id"]), json={
                **row["details"], "status": row["status"], **changes,
                "previous": {"details": row["details"], "status": row["status"]},
            })

        with patch.object(cms, "rights", return_value=["agenda","inschrijvingen"]):
            self.assertEqual(self.client.post(item_url, json=page).status_code, 200)
            for name,count in [("Familie",3),("Gast",2)]:
                self.client.post("/api/redactie/formulieren", json=dict(kind="inschrijving", slug=self.slug,
                    name=name,email="test@example.invalid",count=count))
            family, guest = (participants()[key] for key in ("Familie", "Gast"))
            self.assertEqual(guest["status"], "wachtlijst")
            self.assertEqual(correction(guest, status="ingeschreven").status_code, 400)
            self.assertEqual(correction(family, count=2, name="Gezin",email="nieuw@example.invalid",message="Samen").status_code, 200)
            self.assertEqual(correction(family, count=1).status_code, 409)
            current = participants()
            self.assertEqual(current["Gast"]["status"], "ingeschreven")
            self.assertEqual(current["Gezin"]["details"]["message"], "Samen")
            self.assertEqual(current["Gezin"]["details"]["email"], "nieuw@example.invalid")
            self.assertEqual(correction(current["Gast"],status="wachtlijst").status_code, 200)
            event = next(e for e in self.client.get("/api/redactie/agenda/inschrijflijsten").get_json() if e["slug"] == self.slug)
            self.assertEqual((event["phase"],event["registered"],event["waiting"]), ("upcoming",2,2))
            with patch.object(cms,"rights",return_value=["inschrijvingen"]):
                self.assertEqual(self.client.delete(event_url,json={"version":1}).status_code,403)
            self.assertEqual(self.client.delete(event_url,json={"version":0}).status_code,409)
            self.assertEqual(self.client.delete(event_url,json={"version":1}).status_code,200)
            self.assertEqual(self.client.get(event_url).status_code,404)
            self.assertEqual(self.client.get("/api/redactie/agenda/"+self.slug+"/plaatsen").status_code,404)
            self.assertEqual(len(participants()),2)
            self.assertFalse((cms.DATA/"current"/"agenda"/self.slug/"index.html").exists())


if __name__ == "__main__":
    unittest.main()
