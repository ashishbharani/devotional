"""Fail closed on known review/planning payloads in the final Pages directory.

This is a release-boundary check, not a general personal-data detector.
Do not print matched contents or names from payloads in public logs.
"""
import hashlib
import json
from pathlib import Path
import sys
import tempfile

NONPUBLIC = {"review", "planning", "work", "private", "drafts", "reviewer-data",
             "private-artwork", "account-exports"}
# This public edition-provenance page omits reviewer identity and correspondence.
# Exempt only its generated HTML, not the directory or any sibling.
PUBLIC_REVIEW_PAGES = {"reader/review/gita-2-47/index.html"}
PRIVATE_FIELDS = {"reviewername", "revieweremail", "revieweridentity",
                  "reviewercontact", "accountuid", "accountemail", "privateaccountid"}
FIELD_SCOPE = {".json", ".jsonl", ".ndjson"}
REVIEW_TYPES = {".json", ".jsonl", ".ndjson", ".png", ".jpg", ".jpeg", ".webp", ".avif", ".svg", ".pdf"}


def payload_has_private_fields(record):
    if isinstance(record, list):
        return any(payload_has_private_fields(item) for item in record)
    if not isinstance(record, dict):
        return False
    for key, val in record.items():
        normalized = "".join(char for char in key.casefold() if char.isascii() and char.isalnum())
        if normalized in PRIVATE_FIELDS and val not in ("", None, [], {}):
            return True
        if payload_has_private_fields(val):
            return True
    return False


def audit(site, repo):
    if not site.is_dir() or not (site / "index.html").is_file():
        raise ValueError("missing final Pages output")
    hashes_by_size = {}
    for root in ("review", "planning", "work", "private"):
        for path in (repo / root).rglob("*"):
            if path.is_file() and not path.is_symlink() and path.suffix.lower() in REVIEW_TYPES:
                raw = path.read_bytes()
                hashes_by_size.setdefault(len(raw), set()).add(hashlib.sha256(raw).digest())
    # Byte-match visual QA captures even if copied under a public asset name.
    # Restrict this inventory to design-review fixtures, not public help images,
    # development documentation or numerical fixtures used by released tools.
    fixtures = repo / "scripts" / "fixtures"
    for folder in fixtures.iterdir() if fixtures.is_dir() else ():
        if not folder.is_dir() or folder.is_symlink() or not (
            folder.name == "design-board-fidelity" or folder.name.endswith(("-review", "-screenshots"))
        ):
            continue
        for path in folder.rglob("*"):
            if path.is_file() and not path.is_symlink() and path.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp", ".avif"}:
                raw = path.read_bytes()
                hashes_by_size.setdefault(len(raw), set()).add(hashlib.sha256(raw).digest())
    findings = {}
    for path in sorted(site.rglob("*")):
        rel = path.relative_to(site)
        if path.is_symlink():
            findings["symlink"] = findings.get("symlink", 0) + 1
            continue
        if not path.is_file():
            continue
        suffix = path.suffix.lower()
        if (rel.as_posix() not in PUBLIC_REVIEW_PAGES
                and any(part.casefold() in NONPUBLIC for part in rel.parts[:-1])):
            findings["nonpublic directory"] = findings.get("nonpublic directory", 0) + 1
        size = path.stat().st_size
        candidates = hashes_by_size.get(size)
        raw = path.read_bytes() if candidates or suffix in FIELD_SCOPE else None
        if candidates and hashlib.sha256(raw).digest() in candidates:
            findings["known restricted source bytes"] = findings.get("known restricted source bytes", 0) + 1
        if suffix in FIELD_SCOPE:
            if suffix == ".json":
                records = [json.loads(raw)]
            else:
                records = (json.loads(line) for line in raw.splitlines() if line.strip())
            if any(payload_has_private_fields(obj) for obj in records):
                findings["nonempty private identity field"] = findings.get("nonempty private identity field", 0) + 1
    return findings


def self_test():
    with tempfile.TemporaryDirectory() as root:
        root = Path(root)
        (root / "review").mkdir()
        (root / "review" / "candidate.png").write_bytes(b"fixture private artwork")
        site = root / "site"
        site.mkdir()
        (site / "index.html").write_text("public")
        (site / "public.json").write_text('{"author":"Public attribution","reviewerName":null}')
        provenance = site / "reader/review/gita-2-47/index.html"
        provenance.parent.mkdir(parents=True)
        provenance.write_text("public provenance, anonymous reviewer")
        board = root / "scripts/fixtures/design-board-fidelity"
        board.mkdir(parents=True)
        (board / "mockup.png").write_bytes(b"fixture designer-only visual capture")
        (site / "development").mkdir()
        (site / "development/notes.html").write_text("public development notes")
        assert audit(site, root) == {}
        renamed_capture = site / "guest-art.png"
        renamed_capture.write_bytes((board / "mockup.png").read_bytes())
        assert audit(site, root) == {"known restricted source bytes": 1}
        renamed_capture.unlink()
        (provenance.parent / "additional.html").write_text("restricted sibling")
        assert audit(site, root) == {"nonpublic directory": 1}
        (provenance.parent / "additional.html").unlink()
        (site / "renamed.png").write_bytes(b"fixture private artwork")
        (site / "drafts").mkdir()
        (site / "drafts" / "entry.html").write_text("fixture")
        (site / "leak.json").write_text('{"records":[{"reviewer_email":"fixture@example.invalid"}]}')
        assert audit(site, root) == {"nonpublic directory": 1,
                                    "nonempty private identity field": 1,
                                    "known restricted source bytes": 1}
        (site / "alias.html").symlink_to(site / "index.html")
        assert audit(site, root)["symlink"] == 1


def main():
    self_test()
    if len(sys.argv) == 2 and sys.argv[1] == "--self-test":
        print("PASS public-boundary fixture tests")
        return 0
    if len(sys.argv) != 2:
        return 2
    try:
        findings = audit(Path(sys.argv[1]), Path(__file__).resolve().parents[1])
    except (ValueError, OSError, RecursionError):
        print("FAIL public-boundary input was missing, unreadable or malformed")
        return 1
    if findings:
        print("FAIL public-boundary gate: " + ", ".join(f"{key}: {val}" for key, val in sorted(findings.items())))
        return 1
    print("PASS public-boundary checks for the final Pages payload")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
