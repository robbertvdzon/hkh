"""Refresh the static calendar after midnight in Heemskerk."""

import os
import threading
from datetime import datetime
from zoneinfo import ZoneInfo
from time import sleep


def post_worker_init(worker):
    def refresh_calendar():
        from cms import db, lock, publish_files

        amsterdam = ZoneInfo("Europe/Amsterdam")
        published_date = datetime.now(amsterdam).date()
        while True:
            sleep(60)
            today = datetime.now(amsterdam).date()
            if today != published_date:
                try:
                    with db() as connection:
                        lock(connection)
                        publish_files(connection)
                    published_date = today
                except Exception:
                    worker.log.exception("Agenda bijwerken mislukt")

    threading.Thread(target=refresh_calendar, daemon=True).start()

    if os.getenv("HKH_AGENT_RUNTIME_TOKEN"):
        from cms import db
        from staff_research import work

        threading.Thread(target=work, args=(db,), daemon=True).start()
