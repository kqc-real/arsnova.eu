"""Generate the static, API-free export site and the Debian Nginx vhosts."""
import calendar
import re
import shutil
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo


def cutoff(start):
    # Include the whole activation day plus two calendar months, even across DST.
    index = start.month + 1
    year, month = start.year + index // 12, index % 12 + 1
    last = date(year, month, min(start.day, calendar.monthrange(year, month)[1]))
    return datetime.combine(last + timedelta(days=1), time.min, ZoneInfo("Europe/Berlin"))


def render(start, source, output):
    until = cutoff(start)
    days = [(start + timedelta(days=i)).isoformat() for i in range((until.date() - start).days)]
    template = Path(__file__).with_name("site.conf.in").read_text()
    output.mkdir(parents=True, exist_ok=True)
    (output / "site.conf").write_text(template.replace("@DAYS@", "~^(" + "|".join(days) + ")T 1;"))
    for lang in ("de", "en", "es", "fr", "it"):
        src = source / lang
        dst = output / "export" / lang
        dst.mkdir(parents=True, exist_ok=True)
        if not any(b"arsnova-export-until" in f.read_bytes() for f in src.glob("main*.js")):
            raise ValueError(f"{lang}: build has no export mode")
        html = (src / "index.csr.html").read_text()
        if "<head>" not in html or f'<base href="/{lang}/">' not in html:
            raise ValueError(f"{lang}: unexpected HTML")
        html = re.sub(r'<link[^>]+rel="manifest"[^>]*>', '', html)
        marker = f'<meta name="arsnova-export-until" content="{until.isoformat()}">'
        (dst / "export.html").write_text(html.replace("<head>", "<head>" + marker, 1))
        for pattern in ("*.js", "*.css", "media/*", "assets/fonts/**/*", "assets/icons/favicon*"):
            for f in src.glob(pattern):
                if f.is_file() and f.name != "ngsw-worker.js" and f.suffix in (
                    ".js", ".css", ".woff2", ".woff", ".svg", ".png", ".ico"
                ):
                    target = dst / f.relative_to(src)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(f, target)
        if not (dst / "safety-worker.js").is_file():
            raise ValueError("Missing Angular safety worker")
    print("Weiterleitung ab", until.isoformat())


if __name__ == "__main__":
    render(date.fromisoformat(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
