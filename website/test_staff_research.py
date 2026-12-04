"""Local PostgreSQL integration checks for round coverage, permissions and durable progress."""

import os
import unittest
import uuid
from contextlib import contextmanager
from unittest.mock import patch

import cms
import staff_research as research
from flask import Flask, abort
from psycopg import sql
from werkzeug.exceptions import Forbidden


class StaffResearch(unittest.TestCase):
    def setUp(self):
        if not os.getenv("HKH_DATABASE_URL", "").startswith("postgresql://127.0.0.1:"):
            self.skipTest("Requires local PostgreSQL")
        self.schema = "staff_test_" + uuid.uuid4().hex
        with cms.db() as c:
            c.execute(sql.SQL("create schema {}").format(sql.Identifier(self.schema)))
        self.addCleanup(self.cleanup)
        with self.db() as c:
            c.execute((cms.ROOT / "schema.sql").read_text())
            c.execute("""create table collection_item (id int,collection text,ident text,title text,
                description text,year int,fields jsonb, document_text text,image_url text);
                create table document_card(collection text,ident text,summary text);
                create table app_setting(key text,value text);
                insert into collection_item select n,'boek',n::text,'Bron '||n,
                case when n=1 then 'De kweker woonde aan de Lindenweg.' else 'Een tekst over het dorp.' end,
                1930,'{}',case when n=61 then repeat('a',13000) end,'https://voorbeeld.invalid/scan.png'
                from generate_series(1,61) n""")
        app = Flask(__name__)
        self.owner = "a@example.invalid"

        def access(c):
            if not self.owner:
                abort(403)
            return self.owner

        research.register(app, self.db, access)
        self.client = app.test_client()

    @contextmanager
    def db(self):
        with cms.db() as c:
            c.execute(
                sql.SQL("set search_path to {}").format(sql.Identifier(self.schema))
            )
            yield c

    def cleanup(self):
        with cms.db() as c:
            c.execute(
                sql.SQL("drop schema {} cascade").format(sql.Identifier(self.schema))
            )

    def test_rounds_sources_and_resume(self):
        root = research.ROOT
        response = self.client.post(root, json={"question": "Waar woonden de kwekers?"})
        self.assertEqual(response.status_code, 201)
        url = root + "/" + response.json["id"]
        self.assertEqual(
            self.client.post(root, json={"question": "Waar woonden de kwekers?"}).json,
            response.json,
        )
        self.assertEqual(
            self.client.post(root, json={"question": "Ander onderzoek"}).status_code,
            409,
        )
        self.owner = "b@example.invalid"
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.post(url + "/stop").status_code, 404)
        self.assertEqual(self.client.get(root).json, [])
        self.owner = None
        self.assertEqual(
            self.client.post(root, json={"question": "Onbevoegd"}).status_code, 403
        )
        self.owner = "a@example.invalid"
        with self.db() as c:

            def tick():
                research.tick(c, research.next_job(c))

            captured = []
            runtime_id = str(uuid.uuid4())

            def runtime(method, path, **kwargs):
                if not path:
                    captured.append(kwargs["json"])
                    return {"id": runtime_id}
                if path.endswith("cancel"):
                    return {}
                if path.endswith("result"):
                    rows = research.batch(c, research.next_job(c))
                    hits = (
                        [
                            {
                                "nr": 1,
                                "quote": "De kweker woonde aan de Lindenweg.",
                                "reason": "Woonplaats",
                                "lead": "Lindenweg",
                            }
                        ]
                        if rows[0]["nr"] == 1
                        else []
                    )
                    return {
                        "result": {"reviewed": [r["nr"] for r in rows], "hits": hits}
                    }
                return {"status": "SUCCEEDED"}

            with patch.object(research, "runtime", side_effect=runtime):
                tick()
                self.assertNotIn("scan.png", str(captured))
                self.assertEqual(self.client.get(url).json["reviewed"], 0)
                tick()
                self.assertEqual(self.client.get(url).json["reviewed"], 60)
                tick()
                self.client.post(url + "/stop")
                tick()
                self.assertEqual(self.client.get(url).json["state"], "stopped")
                self.client.post(url + "/resume")
                for _ in range(12):
                    tick()
                final = self.client.get(url).json
                self.assertEqual(
                    (
                        final["state"],
                        final["round_no"],
                        final["total"],
                        final["reviewed"],
                        final["hits"],
                    ),
                    ("done", 2, 61, 61, 1),
                )
                self.assertEqual(final["findings"][0]["ident"], "1")
                self.assertIn("Lindenweg", final["round_leads"])
                self.assertIn("Lindenweg", captured[-1]["input"]["instruction"])

    def test_article_from_saved_findings_and_invalid_reference(self):
        started = self.client.post(research.ROOT, json={"question": "Lindenweg"}).json
        url = research.ROOT + "/" + started["id"]
        self.assertEqual(self.client.post(url + "/article").status_code, 400)
        with self.db() as c:
            c.execute(
                """insert into web_research_hit(job,collection,ident,nr,round_no,quote,reason)
                select job,collection,ident,nr,1,'Lindenweg','Woonplaats' from web_research_text
                where job=%s and ident='1'""",
                (started["id"],),
            )
            c.commit()
            row = c.execute(
                "select nr from web_research_hit where job=%s", (started["id"],)
            ).fetchone()
            for nr, state in [(99999, "failed"), (row["nr"], "ready")]:
                self.assertEqual(self.client.post(url + "/article").status_code, 200)
                with patch.object(
                    research,
                    "runtime",
                    side_effect=[
                        {"id": str(uuid.uuid4())},
                        {"status": "SUCCEEDED"},
                        {
                            "result": {
                                "titel": "De kweker",
                                "alineas": [
                                    {
                                        "tekst": "Een inleiding zonder bron.",
                                        "bronnen": [],
                                    },
                                    {
                                        "tekst": "De kweker woonde aan de Lindenweg.",
                                        "bronnen": [nr],
                                    },
                                ],
                            }
                        },
                    ],
                ):
                    research.article_step(c)
                    research.article_step(c)
                data = self.client.get(url).json
                self.assertEqual(data["report_state"], state)
            self.assertTrue(data["report"]["preliminary"])
            self.assertEqual(len(data["report"]["alineas"]), 1)
            self.assertEqual(data["report"]["sources"][0]["ident"], "1")

    def test_passage_numbers_retain_source_words(self):
        text = "Lange tekst. " * 120 + "x" * 800 + " einde"
        self.assertEqual(
            " ".join(" ".join(research.passages(text)).split()), " ".join(text.split())
        )
        row = {"nr": 7, "body": text}
        hit = {"nr": 7, "passage": 2, "reason": "Toelichting", "lead": ""}
        self.assertEqual(
            research.validate({"reviewed": [7], "hits": [hit]}, [row])[0][1],
            research.passages(text)[1],
        )

    def test_employee_access(self):
        with self.db() as c, cms.app.test_request_context():
            c.execute(
                "insert into web_permission values('researcher@example.invalid', array['onderzoek'])"
            )
            c.execute(
                "insert into web_permission values('redacteur@example.invalid', array['agenda'])"
            )
            for email, roles, allowed in [
                ("redacteur@example.invalid", [], False),
                ("researcher@example.invalid", [], True),
                ("beheer@example.invalid", ["ADMIN"], False),
                ("bezoeker@example.invalid", [], False),
            ]:
                with patch.object(
                    cms, "identity", return_value={"email": email, "roles": roles}
                ):
                    if allowed:
                        if email == "researcher@example.invalid":
                            with self.assertRaises(Forbidden):
                                cms.require(c, "onderzoek")
                        self.assertEqual(cms.staff_email(c), email)
                    else:
                        with self.assertRaises(Forbidden):
                            cms.staff_email(c)

    def test_incomplete_or_unsubstantiated_result(self):
        rows = [{"nr": 1, "body": "Een echte tekst."}]
        with self.assertRaises(ValueError):
            research.validate({"reviewed": [], "hits": []}, rows)
        with self.assertRaises(ValueError):
            research.validate(
                {
                    "reviewed": [1],
                    "hits": [
                        {"nr": 1, "quote": "Verzonnen", "reason": "Ja", "lead": ""}
                    ],
                },
                rows,
            )


if __name__ == "__main__":
    unittest.main()
