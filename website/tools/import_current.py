"""Refresh the read-only migration snapshot from the public HKH WordPress APIs."""

import json
from html import unescape
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlencode
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
API = "https://www.historischekringheemskerk.nl/wp-json/"


def blocks(markup):
    soup = BeautifulSoup(markup, "html.parser")
    result = []
    for element in soup.select("h1,h2,h3,h4,p,li,img"):
        if element.name == "img":
            if element.get("src"):
                result.append(
                    dict(kind="image", src=element["src"], alt=element.get("alt", ""))
                )
            continue
        text = element.get_text(" ", strip=True)
        if text:
            result.append(
                dict(
                    kind="heading" if element.name.startswith("h") else "text",
                    text=text,
                    links=[
                        dict(title=a.get_text(" ", strip=True), href=a["href"])
                        for a in element.select("a[href]")
                    ],
                )
            )
    if not result and soup.get_text(strip=True):
        result.append(dict(kind="text", text=soup.get_text(" ", strip=True)))
    return result


def fetch(path, params):
    with urlopen(API + path + "?" + urlencode(params), timeout=45) as response:
        return json.load(response), response.headers


def collect():
    records = []
    page = 1
    while True:
        posts, headers = fetch("wp/v2/posts", dict(page=page, per_page=50, _embed="1"))
        for p in posts:
            media = p.get("_embedded", {}).get("wp:featuredmedia", [{}])[0]
            records.append(
                dict(
                    section="nieuws",
                    slug=p["slug"],
                    title=unescape(p["title"]["rendered"]),
                    date=p["date"],
                    image=media.get("source_url"),
                    blocks=blocks(p["content"]["rendered"]),
                )
            )
        if page >= int(headers["X-WP-TotalPages"]):
            break
        page += 1
    page = 1
    while True:
        data, _ = fetch(
            "tribe/events/v1/events",
            dict(page=page, per_page=50, start_date="2000-01-01"),
        )
        for p in data["events"]:
            venue = p.get("venue") or {}
            records.append(
                dict(
                    section="agenda",
                    slug=p["slug"],
                    title=unescape(p["title"]),
                    date=p["start_date"].replace(" ", "T"),
                    end=p["end_date"].replace(" ", "T"),
                    location=unescape(venue.get("venue", ""))
                    if isinstance(venue, dict)
                    else "",
                    image=(p.get("image") or {}).get("url"),
                    blocks=blocks(p["description"]),
                )
            )
        if page >= data["total_pages"]:
            break
        page += 1
    return records


if __name__ == "__main__":
    records = collect()
    dest = ROOT / "content/current.json"
    dest.with_suffix(".tmp").write_text(
        json.dumps(records, ensure_ascii=False, indent=2)
    )
    dest.with_suffix(".tmp").replace(dest)
    print(f"{len(records)} bronitems opgeslagen.")
