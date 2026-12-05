"""Refresh the static calendar when an activity starts or finishes."""

import os
import threading
from datetime import datetime
from time import sleep


def post_worker_init(worker):
    def refresh_calendar():
        from cms import DATA, db, lock, publish_files
        from render import AMSTERDAM, agenda_phase

        # Include the interval between the initial static build and worker startup.
        previous = datetime.fromtimestamp((DATA / "current/agenda/index.html").stat().st_mtime, AMSTERDAM)
        while True:
            sleep(60)
            now = datetime.now(AMSTERDAM)
            try:
                with db() as connection:
                    events = connection.execute(
                        "select published->>'date' as date, published->>'end' as end "
                        "from web_page where section='agenda' and published is not null"
                    ).fetchall()
                    if any(agenda_phase(p, previous) != agenda_phase(p, now) for p in events):
                        lock(connection)
                        publish_files(connection)
                previous = now
            except Exception:
                worker.log.exception("Agenda bijwerken mislukt")

    threading.Thread(target=refresh_calendar, daemon=True).start()

    if os.getenv("HKH_AGENT_RUNTIME_TOKEN"):
        from cms import db
        from staff_research import work

        threading.Thread(target=work, args=(db,), daemon=True).start()
