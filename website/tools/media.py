"""Make a local, portable copy of public HKH images and documents."""

import hashlib
import io
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import urlopen
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]


def urls(value):
    if isinstance(value, dict):
        for v in value.values():
            yield from urls(v)
    elif isinstance(value, list):
        for item in value:
            yield from urls(item)
    elif isinstance(value, str):
        u = urlparse(value)
        if u.hostname in (
            "www.historischekringheemskerk.nl",
            "historischekringheemskerk.nl",
        ) and (
            "/geheugenvanheemskerk/image/" in u.path
            or u.path.lower().endswith(
                (".jpg", ".jpeg", ".png", ".webp", ".gif", ".pdf")
            )
        ):
            yield value


def copy(url):
    pdf = urlparse(url).path.lower().endswith(".pdf")
    name = hashlib.sha256(url.encode()).hexdigest()[:20] + (".pdf" if pdf else ".webp")
    target = ROOT / "media" / name
    if not target.exists():
        try:
            with urlopen(url, timeout=20) as r:
                data = r.read(40_000_001)
            if len(data) > 40_000_000:
                raise ValueError("te groot")
            if pdf:
                if not data.startswith(b"%PDF"):
                    raise ValueError("geen PDF")
                target.write_bytes(data)
            else:
                with Image.open(io.BytesIO(data)) as original:
                    photo = ImageOps.exif_transpose(original).convert("RGB")
                    photo.thumbnail((1440, 1440))
                    photo.save(target, "WEBP", quality=82)
        except Exception as error:
            print(f"{url}: {error}", flush=True)
            return url, None
    return url, "/media/" + name


if __name__ == "__main__":
    (ROOT / "media").mkdir(exist_ok=True)
    links = set()
    for name in ("archive", "current"):
        links.update(urls(json.loads((ROOT / "content" / f"{name}.json").read_text())))
    with ThreadPoolExecutor(max_workers=6) as pool:
        mapping = {k: v for k, v in pool.map(copy, sorted(links)) if v}
    (ROOT / "content/media.json").write_text(json.dumps(mapping, indent=2))
    print(len(mapping), "van", len(links), "bestanden lokaal beschikbaar")
