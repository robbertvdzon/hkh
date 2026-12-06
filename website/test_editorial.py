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


if __name__ == "__main__":
    unittest.main()
