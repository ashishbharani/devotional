"""Fail closed on known review/planning payloads in the final Pages directory.

This is a release-boundary check, not a general personal-data detector.
Do not print matched contents or names from payloads in public logs.
"""
import hashlib
from html.parser import HTMLParser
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
                  "reviewercontact", "revieweruid", "reviewerid",
                  "accountuid", "accountemail", "accountid", "accountname",
                  "privateaccountid"}
IDENTITY_CONTAINERS = {"reviewer", "reviewers", "account", "accounts", "privateaccount"}
IDENTITY_MEMBERS = {"name", "fullname", "displayname", "email", "uid", "id",
                    "identity", "contact"}
DRAFT_FLAGS = {"draft", "isdraft", "draftrecord", "isdraftrecord"}
DRAFT_STATUS = {"status", "state", "publicationstatus", "publicationstate",
                "editorialstatus", "releasestatus", "recordstatus"}
DRAFT_VALUES = {"draft", "unpublished", "inreview", "pendingreview"}
DRAFT_TRUE = {"true", "yes", "1", "draft"}
METADATA_FIELDS = PRIVATE_FIELDS | DRAFT_FLAGS | DRAFT_STATUS | {"reviewer", "reviewers"}
FIELD_SCOPE = {".json", ".jsonl", ".ndjson", ".webmanifest"}
REVIEW_TYPES = FIELD_SCOPE | {".png", ".jpg", ".jpeg", ".webp", ".avif", ".svg", ".pdf"}
JSON_SCRIPT_LIMIT = 16 * 1024 * 1024
PRIVATE_FINDING = "nonempty private identity field"
# These exact live interface dictionaries are explicitly labelled partial by the
# existing language UI. The legacy status is frozen as a byte-level exception:
# changing the pack requires a publication decision, not a directory waiver.
LEGACY_PARTIAL_LOCALES = {
    'assets/translations/bn.json': '00dcaf80b5736f39e5ae02af908c6ea7ea34a16c151bd8fa5af5638e9b7517e8',
    'assets/translations/gu.json': '8ace77c0b8548bc3f486445bdc6b2a304d635c124d21d3d4f775e2bacb1c8fd9',
    'assets/translations/hi.json': '7540adf92d535afc59ba5370ee063236499a6b7824bfc8842734c5e09eb87897',
    'assets/translations/kn.json': 'b18288854c8d6ff1810feed8699a0aa039321e08e93cd279fa5f023114898d0c',
    'assets/translations/ml.json': 'f77ecc0c9a6884eed360a702c10b4af3869ab3f2c882f0a5a2904c1f465c52db',
    'assets/translations/mr.json': '3d3c99704845858d11a6245d5031048aed5e2c8b8a5ac251fc55487ea8863417',
    'assets/translations/pa.json': 'a353fbe0b9d890a2a3bc5c77d7c372665c16ac743faee6aa4be5f401b6332fbe',
    'assets/translations/ta.json': 'f16227328de2a3ac1652861e0e228413b9dec12f6b4eb971c84b22e258568d43',
    'assets/translations/te.json': '1a6c04b15d9b2a18dc69d0514f41e0c6775494c503c861f53b56374048653ebc',
}

# Role-only attributions already published in the sourced festival/Reader data.
# Real names, contact details and other text are not covered by these exceptions.
ANONYMOUS_REVIEW_ROLES = {
    "Codex source review", "Codex source verification",
    "Repository owner (explicit content-scope approval in Codex chat)",
    "Independent reviewer (name withheld at their request)",
}
DRAFT_FINDING = "draft publication record"


def normalize(key):
    return "".join(char for char in key.casefold() if char.isascii() and char.isalnum())


def has_value(value):
    if isinstance(value, str):
        return bool(value.strip())
    return value not in (None, [], {})


def distinct_fields(pairs):
    record = {}
    for key, value in pairs:
        if key in record:
            raise ValueError("duplicate declared metadata key")
        record[key] = value
    return record


def parse_records(raw):
    return json.loads(raw, object_pairs_hook=distinct_fields)


def metadata_findings(record):
    findings = set()
    pending = [(record, False)]
    while pending:
        value, identity = pending.pop()
        if isinstance(value, list):
            pending.extend((item, identity) for item in value)
        elif isinstance(value, dict):
            for raw, item in value.items():
                key = normalize(raw)
                if ((key in PRIVATE_FIELDS or identity and key in IDENTITY_MEMBERS)
                        and has_value(item)):
                    findings.add(PRIVATE_FINDING)
                if key in {"reviewer", "reviewers"}:
                    names = item if isinstance(item, list) else [item]
                    if any(isinstance(name, str) and name.strip()
                           and name not in ANONYMOUS_REVIEW_ROLES for name in names):
                        findings.add(PRIVATE_FINDING)
                if key in DRAFT_FLAGS and (item is True or type(item) is int and item == 1
                                            or isinstance(item, str) and normalize(item) in DRAFT_TRUE):
                    findings.add(DRAFT_FINDING)
                if key in DRAFT_STATUS and isinstance(item, str) and normalize(item) in DRAFT_VALUES:
                    findings.add(DRAFT_FINDING)
                if isinstance(item, (dict, list)):
                    pending.append((item, identity or key in IDENTITY_CONTAINERS))
    return findings


class EmbeddedMetadata(HTMLParser):
    """Inspect declared JSON and explicit metadata, never page prose or ordinary JS."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.findings = set()
        self.json_script = None
        self.json_script_size = 0

    def handle_starttag(self, tag, attrs):
        metadata = {key: value for key, value in attrs if value is not None}
        if tag == "meta":
            for key in ("name", "property", "itemprop"):
                if metadata.get(key):
                    self.inspect_field(metadata[key], metadata.get("content"))
        for key, value in attrs:
            if key.startswith("data-") and value is not None:
                self.inspect_field(key[5:], value)
                self.inspect_json_attribute(key[5:], value)
        if tag == "script" and "src" not in metadata:
            mime = metadata.get("type", "").partition(";")[0].strip().lower()
            if mime == "application/json" or mime.startswith("application/") and mime.endswith("+json"):
                self.json_script = []
                self.json_script_size = 0

    def inspect_field(self, key, value):
        normalized = normalize(key)
        if normalized in METADATA_FIELDS:
            self.findings.update(metadata_findings({normalized: value}))

    def inspect_json_attribute(self, key, value):
        """Inspect structured data-* values, including nested identity containers.

        Attribute text may be a CSS selector or a human-readable string. Only
        JSON objects/arrays are in scope; unmistakably JSON-shaped malformed
        metadata and duplicate declared keys fail closed.
        """
        raw = value.lstrip()
        if not raw.startswith(("{", "[")):
            return
        first = raw[0]
        body = raw[1:].lstrip()
        following = body[:1]
        declared = (normalize(key).endswith("json")
                    or first == "{" and following in ('"', "}")
                    or first == "[" and (following in ('"', "{", "[", "]", "-")
                                         or following.isdigit()
                                         or any(body.startswith(v) and
                                                body[len(v):].lstrip()[:1] in (",", "]")
                                                for v in ("true", "false", "null"))))
        if len(raw) > JSON_SCRIPT_LIMIT:
            raise ValueError("oversized HTML attribute metadata")
        try:
            record = parse_records(raw)
        except json.JSONDecodeError:
            if declared:
                raise ValueError("malformed declared HTML attribute metadata") from None
            return
        if isinstance(record, (dict, list)):
            # The outer attribute can itself name an identity container,
            # e.g. data-account='{"email": "..."}'.
            self.findings.update(metadata_findings({normalize(key): record}))

    def handle_data(self, data):
        if self.json_script is not None:
            self.json_script_size += len(data)
            if self.json_script_size > JSON_SCRIPT_LIMIT:
                raise ValueError("oversized declared HTML metadata")
            self.json_script.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self.json_script is not None:
            raw = "".join(self.json_script)
            self.json_script = None
            self.findings.update(metadata_findings(parse_records(raw)))

    def close(self):
        super().close()
        if self.json_script is not None:
            raise ValueError("unclosed declared HTML metadata")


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
        raw = path.read_bytes() if candidates or suffix in FIELD_SCOPE or suffix in {".html", ".htm"} else None
        if candidates and hashlib.sha256(raw).digest() in candidates:
            findings["known restricted source bytes"] = findings.get("known restricted source bytes", 0) + 1
        file_findings = set()
        if suffix in FIELD_SCOPE:
            if suffix in {".json", ".webmanifest"}:
                records = [parse_records(raw)]
            else:
                records = (parse_records(line) for line in raw.splitlines() if line.strip())
            for record in records:
                legacy = (LEGACY_PARTIAL_LOCALES.get(rel.as_posix())
                          == hashlib.sha256(raw).hexdigest()
                          if rel.as_posix() in LEGACY_PARTIAL_LOCALES else False)
                if legacy:
                    # Only the exact pre-existing string-only dictionary is text,
                    # not a nested structured record; do not suppress any new key.
                    if not (isinstance(record, dict)
                            and set(record) == {"language", "status", "translations"}
                            and record["status"] == "draft"
                            and record["language"] == rel.stem
                            and isinstance(record["translations"], dict)
                            and all(isinstance(v, str) for v in record["translations"].values())):
                        raise ValueError("inconsistent grandfathered locale metadata")
                    continue
                file_findings.update(metadata_findings(record))
                if (rel.as_posix().startswith("assets/reader-translations/")
                        and rel.as_posix() != "assets/reader-translations/index.json"):
                    # Browser translation packs must not deliver internal review
                    # dossiers; machine eligibility status remains unchanged.
                    prohibited = {"review", "reviewer", "reviewerson", "reviewedon", "reviewid",
                                  "reviewcohorts", "reviewdraftsha256", "ownerapproveddossiersha256s",
                                  "heldpassages", "reviewedchaptercoverage", "reviewedscopepassages"}
                    pending = [record]
                    while pending:
                        item = pending.pop()
                        if isinstance(item, dict):
                            if prohibited & {normalize(k) for k in item}:
                                file_findings.add("Reader internal review metadata")
                            pending.extend(item.values())
                        elif isinstance(item, list):
                            pending.extend(item)
        elif suffix in {".html", ".htm"}:
            page = EmbeddedMetadata()
            page.feed(raw.decode("utf-8"))
            page.close()
            file_findings = page.findings
        for issue in file_findings:
            findings[issue] = findings.get(issue, 0) + 1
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

        (site / "alias.html").unlink()
        (site / "renamed.png").unlink()
        (site / "leak.json").unlink()
        (site / "drafts" / "entry.html").unlink()
        (site / "reader-edition.html").write_text(
            '<p>Historical information concerning a draft.</p>'
            '<meta name="author" content="Public attribution">'
            '<script>const state = {draft:true};</script>'
            '<script type="application/ld+json">{"author":{"name":"Public author"},'
            '"publicationStatus":"published","draft":false,"reviewerName":" "}</script>',
            encoding="utf-8",
        )
        assert audit(site, root) == {}
        (site / "reader-edition.html").write_text(
            '<script type="application/json;charset=utf-8">{"records":[{'
            r'"reviewer\u004eame":"Synthetic","publicationStatus":"in-review"}]}</script>'
            '<meta name="author" content="Public attribution">',
            encoding="utf-8",
        )
        (site / "reader-edition.json").write_text(
            '{"draft":true,"account":{"displayName":"Synthetic"}}', encoding="utf-8",
        )
        (site / "explicit-metadata.htm").write_text(
            '<meta property="reviewer-email" content="test@example.invalid">'
            '<div data-is-draft="true"></div>', encoding="utf-8",
        )
        assert audit(site, root) == {PRIVATE_FINDING: 3, DRAFT_FINDING: 3}
        assert not metadata_findings({"reviewer": "Codex source verification"})
        assert metadata_findings({"reviewer": "Synthetic Reviewer"}) == {PRIVATE_FINDING}
        path = site / "assets" / "translations" / "hi.json"
        path.parent.mkdir(parents=True)
        path.write_text('{"language":"hi","status":"draft","translations":{"Account Name":"Public UI label"}}')
        assert audit(site, root) == {PRIVATE_FINDING: 4, DRAFT_FINDING: 4}
        key = path.relative_to(site).as_posix()
        previous = LEGACY_PARTIAL_LOCALES[key]
        try:
            LEGACY_PARTIAL_LOCALES[key] = hashlib.sha256(path.read_bytes()).hexdigest()
            assert audit(site, root) == {PRIVATE_FINDING: 3, DRAFT_FINDING: 3}
            path.write_text('{"language":"hi","status":"draft","translations":{"Account Name":"Changed"}}')
            assert audit(site, root) == {PRIVATE_FINDING: 4, DRAFT_FINDING: 4}
        finally:
            LEGACY_PARTIAL_LOCALES[key] = previous
        path.unlink()
        # Generated Find and Reader surfaces place JSON directly in data-*
        # attributes. These fixtures use synthetic records, never actual identities.
        embedded = site / "structured-attributes.html"
        embedded.write_text(
            '<div data-record=\'{"records":[{"reviewerName":"Synthetic","draft":true}]}\'></div>'
            '<div data-account=\'{"email":"fixture@example.invalid"}\'></div>'
            '<div data-selector="[data-reading]"></div>',
            encoding="utf-8",
        )
        assert audit(site, root) == {PRIVATE_FINDING: 4, DRAFT_FINDING: 4}
        embedded.write_text('<div data-account=\'{"email":"fixture@example.invalid"}\'></div>',
                            encoding="utf-8")
        assert audit(site, root) == {PRIVATE_FINDING: 4, DRAFT_FINDING: 3}
        embedded.write_text('<div data-batch=\'[{"publicationState":"draft"}]\'></div>',
                            encoding="utf-8")
        assert audit(site, root) == {PRIVATE_FINDING: 3, DRAFT_FINDING: 4}
        embedded.write_text(
            '<div data-record=\'{"author":{"name":"Public attribution"},'
            '"reviewer":"Codex source verification","draft":false}\'></div>'
            '<div data-list=\'["Public label",{"publicationStatus":"published"}]\'></div>'
            '<div data-selector="[data-reading]"></div>',
            encoding="utf-8",
        )
        assert audit(site, root) == {PRIVATE_FINDING: 3, DRAFT_FINDING: 3}
        embedded.write_text(
            '<div data-record="{&quot;reviewerName&quot;:&quot;Synthetic&quot;,'
            '&quot;reviewerName&quot;:null}"></div>', encoding="utf-8"
        )
        try:
            audit(site, root)
        except ValueError:
            pass
        else:
            raise AssertionError("Duplicate JSON attribute keys must fail release")
        embedded.write_text('<div data-record=\'{"reviewerName":\'></div>', encoding="utf-8")
        try:
            audit(site, root)
        except ValueError:
            pass
        else:
            raise AssertionError("Malformed declared JSON attribute must fail release")
        embedded.write_text('<div data-record=\'[1,{"reviewerName":\'></div>', encoding="utf-8")
        try:
            audit(site, root)
        except ValueError:
            pass
        else:
            raise AssertionError("Malformed JSON numeric-leading array must fail release")
        embedded.unlink()

        (site / "broken.html").write_text('<script type="application/json">{invalid}</script>')
        try:
            audit(site, root)
        except ValueError:
            pass
        else:
            raise AssertionError("Malformed declared JSON must fail release")
        (site / "broken.html").write_text(
            '<script type="application/json">{"reviewerName":"Synthetic","reviewerName":null}</script>'
        )
        try:
            audit(site, root)
        except ValueError:
            pass
        else:
            raise AssertionError("Duplicate declared JSON keys must fail release")
        (site / "broken.html").unlink()
        pack = site / "assets/reader-translations/fixture/en.json"
        pack.parent.mkdir(parents=True)
        pack.write_text('{"schema":1,"status":"reviewed","translations":{"m":{"text":"fixture","sourceSha256":"hash","sourcePage":"https://example.test/source"}}}')
        assert "Reader internal review metadata" not in audit(site, root)
        pack.write_text('{"schema":1,"status":"reviewed","translations":{"m":{"text":"fixture","reviewId":"internal"}}}')
        assert audit(site, root)["Reader internal review metadata"] == 1
        pack.unlink()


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
