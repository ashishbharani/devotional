"""Country association and validated append-only catalogue additions."""
import hashlib
import json
import re
import unicodedata
from datetime import date
from pathlib import Path
from urllib.parse import quote_plus, urlsplit

DATA = Path(__file__).resolve().parents[1] / "data"
EDITION_SHA = "c1eaf94e88229dc954a8aeaa1f0a0e95edaaaf612c4b8e64a5f2a7d2216f63b1"
EDITION_ROWS = 100_325
BASELINE_CODE = "IN"
COUNTRY_NAMES = json.loads((DATA / "catalogue-country-names.json").read_text(encoding="utf-8"))
RELATIONSHIPS = {"tradition", "edition", "composition", "documented-practice"}
FIELDS = {"id", "category", "group", "form", "title", "language", "source", "source_title",
          "source_date", "evidence", "countries", "aliases", "url", "verified_on", "published_on"}
OPTIONAL_FIELDS = {"aliases", "url", "verified_on", "published_on"}


def source_edition(path):
    """Only the exact immutable v15 input inherits the owner-confirmed India label."""
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != EDITION_SHA:
        raise ValueError("Country baseline must be the exact verified v15 source edition")
    edition = json.loads(raw)
    count = sum(len(f["works"]) for c in edition["categories"] for g in c["groups"] for f in g["forms"])
    if count != EDITION_ROWS:
        raise ValueError(f"Unexpected country baseline: {count} rows")
    return edition


def norm(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def safe_https(value):
    try:
        u = urlsplit(value)
        host = u.hostname
        return bool(u.scheme == "https" and host and "." in host and not u.username and not u.password
                    and not re.search(r"[\s<>\\]", value))
    except (TypeError, ValueError):
        return False


def validate_worldwide(doc):
    if not isinstance(doc, dict) or set(doc) != {"schema", "records"} or doc["schema"] != 1 or not isinstance(doc["records"], list):
        raise ValueError("Invalid worldwide catalogue schema")
    by_category, identities, sources = {}, set(), set()
    for row in doc["records"]:
        if not isinstance(row, dict) or not (FIELDS - OPTIONAL_FIELDS) <= set(row) <= FIELDS:
            raise ValueError("Worldwide work has missing or unexpected fields")
        for field in ("id", "group", "form", "title", "language", "source", "source_title", "source_date", "evidence"):
            if not isinstance(row[field], str) or row[field] != row[field].strip() or not 1 <= len(row[field]) <= 1000:
                raise ValueError(f"Worldwide work has invalid {field}")
        key = row["id"]
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{5,79}", key) or key in identities:
            raise ValueError(f"Duplicate or invalid stable worldwide ID: {key}")
        if type(row["category"]) is not int or row["category"] < 1:
            raise ValueError(f"Invalid category for {key}")
        if not re.search(r"[A-Za-z]", row["title"]):
            raise ValueError(f"{key}: supply an English title or Roman transliteration")
        if not safe_https(row["source"]):
            raise ValueError(f"{key}: provide an HTTPS evidence source")
        if "url" in row and (not safe_https(row["url"]) or urlsplit(row["url"]).hostname not in
                             {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"}):
            raise ValueError(f"{key}: optional play link must point to YouTube")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", row["source_date"]):
            raise ValueError(f"{key}: source date must be YYYY-MM-DD")
        date.fromisoformat(row["source_date"])
        publication_dates = {"verified_on", "published_on"} & row.keys()
        if publication_dates and len(publication_dates) != 2:
            raise ValueError(f"{key}: verification and batch dates must be supplied together")
        for field in publication_dates:
            if not isinstance(row[field], str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", row[field]):
                raise ValueError(f"{key}: {field} must be YYYY-MM-DD")
            date.fromisoformat(row[field])
        if publication_dates and row["verified_on"] > row["published_on"]:
            raise ValueError(f"{key}: batch date cannot precede verification")
        evidence_identity = (row["source"], norm(row["title"]))
        if evidence_identity in sources:
            raise ValueError(f"Duplicate worldwide source/title: {key}")
        identities.add(key)
        sources.add(evidence_identity)
        countries = row["countries"]
        if not isinstance(countries, list) or len(countries) > 16:
            raise ValueError(f"Invalid country associations for {key}")
        seen = set()
        for item in countries:
            if (not isinstance(item, dict) or set(item) != {"code", "relation"} or not isinstance(item["code"], str)
                    or item["code"] not in COUNTRY_NAMES or item["code"] in seen or item["relation"] not in RELATIONSHIPS):
                raise ValueError(f"Invalid or duplicate country association for {key}")
            seen.add(item["code"])
        aliases = row.get("aliases", [])
        if (not isinstance(aliases, list) or len(aliases) > 8
                or any(not isinstance(v, str) or not 1 <= len(v.strip()) <= 180 for v in aliases)
                or len({norm(v) for v in aliases}) != len(aliases)):
            raise ValueError(f"Invalid original-title aliases for {key}")
        by_category.setdefault(row["category"], []).append(row)
    return by_category


def worldwide_id(key):
    return "HDL2-CWID-" + hashlib.sha256(("worldwide:" + key).encode()).hexdigest()[:20].upper()


def append_worldwide(merged, rows):
    """Append to an existing reviewed taxonomy; never overwrite or infer a country."""
    for row in rows:
        g = next((item for item in merged.values() if norm(item["name"]) == norm(row["group"])), None)
        form = next((name for name in g["forms"] if norm(name) == norm(row["form"])), None) if g else None
        if form is None:
            raise ValueError(f"{row['id']}: worldwide import requires an existing category, group and form")
        records = g["forms"][form]
        if any(norm(row["title"]) == norm(work["title"]) and norm(row["language"]) == norm(work["language"])
               for work in records):
            raise ValueError(f"{row['id']}: duplicate work title/language in this taxonomy")
        work_id = worldwide_id(row["id"])
        records.append({
            "cwid": work_id, "title": row["title"], "language": row["language"], "form": form.title(),
            "url": row.get("url", "https://www.youtube.com/results?search_query=" + quote_plus(row["title"])), "page": 0, "tier": "",
            "singer": "", "purposes": "", "best_time": "", "jyotisha": "", "affliction": "",
            "_country_codes": [item["code"] for item in row["countries"]], "_worldwide": row,
        })


def codes(work):
    return (BASELINE_CODE,) if work.get("_catalogue_v15") else tuple(work.get("_country_codes", ()))
