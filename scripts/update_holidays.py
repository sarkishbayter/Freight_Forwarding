#!/usr/bin/env python3
"""Build data/holidays.json: national public holidays for every country the
`holidays` package supports (about 250 country codes), for last year, this
year and next year. Run daily by .github/workflows/update-holidays.yml, so
changes to the package (new rules, corrected dates) reach the website.

Usage:
    pip install --upgrade holidays
    python3 scripts/update_holidays.py
"""
import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import holidays

ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT / "data" / "holidays.json"
# categories that are not days off for everybody
SKIP_CATEGORIES = {"school", "half_day", "optional", "unofficial", "workday"}


def build(code, years):
    """All holidays of a country, in English when the package offers it."""
    result = None
    for kwargs in ({"language": "en_US"}, {}):
        try:
            result = holidays.country_holidays(code, years=years, **kwargs)
            break
        except Exception:
            result = None
    if result is None:
        return []
    if len(result) == 0:
        # some countries (for example Lebanon) have no "public" category, only bank or government days
        cats = [c for c in getattr(type(result), "supported_categories", ()) if c not in SKIP_CATEGORIES]
        if cats:
            try:
                result = holidays.country_holidays(code, years=years, categories=tuple(cats), **kwargs)
            except Exception:
                pass
    return [[d.isoformat(), str(name)] for d, name in sorted(result.items())]


def main():
    today = date.today()
    years = [today.year - 1, today.year, today.year + 1]
    countries = {}
    for code in sorted(holidays.list_supported_countries(include_aliases=False)):
        try:
            entries = build(code, years)
        except Exception as exc:  # one bad country must not stop the others
            print("skipped", code, exc, file=sys.stderr)
            continue
        if entries:
            countries[code] = entries
    if len(countries) < 100:
        sys.exit("Too few countries (%d): not overwriting the existing file." % len(countries))
    data = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "python-holidays " + getattr(holidays, "__version__", ""),
        "years": years,
        "countries": countries,
    }
    OUT_FILE.parent.mkdir(exist_ok=True)
    OUT_FILE.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("Wrote %d countries, %d holidays." % (len(countries), sum(len(v) for v in countries.values())))


if __name__ == "__main__":
    main()
