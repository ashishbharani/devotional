"""Audit the browser translation catalogue without third-party dependencies."""

from __future__ import annotations

import json
from pathlib import Path


LANGUAGES = {
    "en": "English",
    "hi": "Hindi",
    "mr": "Marathi",
    "gu": "Gujarati",
    "bn": "Bengali",
    "pa": "Punjabi",
    "te": "Telugu",
    "kn": "Kannada",
    "ml": "Malayalam",
    "ta": "Tamil",
}


def audit_catalogue(path: Path) -> tuple[list[str], list[str]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    sections = data.get("sections", [])
    keys = [key for section in sections for key in section.get("keys", [])]
    errors: list[str] = []
    if len(keys) != len(set(keys)):
        duplicates = sorted({key for key in keys if keys.count(key) > 1})
        errors.append(f"duplicate translation keys: {', '.join(duplicates)}")

    report = []
    for code, label in LANGUAGES.items():
        present = 0
        missing = []
        for section in sections:
            section_keys = section.get("keys", [])
            values = section.get("values", {}).get(code, [])
            if len(values) != len(section_keys):
                errors.append(
                    f"{label}: section '{section.get('name', 'unnamed')}' has {len(values)} values for {len(section_keys)} keys"
                )
            for index, key in enumerate(section_keys):
                value = values[index].strip() if index < len(values) and isinstance(values[index], str) else ""
                if value:
                    present += 1
                else:
                    missing.append(key)
        percent = round((present / len(keys)) * 100) if keys else 100
        report.append(f"Registered interface keys — {label}: {percent}% ({present}/{len(keys)}); NOT whole-site coverage")
        if missing:
            errors.append(f"{label}: missing interface keys: {', '.join(missing)}")

    phrases = data.get("textTranslations", {})
    for source, translations in phrases.items():
        if not source.strip() or not isinstance(translations, dict):
            errors.append(f"invalid hosted-text translation entry: {source!r}")
            continue
        for code in LANGUAGES:
            if code == "en":
                continue
            value = translations.get(code)
            if not isinstance(value, str) or not value.strip():
                errors.append(f"{code}: missing hosted-text translation for {source!r}")
    report.append(f"Registered hosted-text phrases: {len(phrases)} with all nine target-language values")

    packs = data.get("contentCatalogues", {})
    if packs:
        for code, label in LANGUAGES.items():
            if code == "en":
                continue
            relative = packs.get(code, "")
            expected = f"assets/translations/{code}.json"
            if relative != expected:
                errors.append(f"{label}: local content catalogue must use {expected}")
                continue
            try:
                pack = json.loads((path.parent / "translations" / f"{code}.json").read_text(encoding="utf-8"))
            except (OSError, ValueError) as error:
                errors.append(f"{label}: unreadable local content catalogue: {error}")
                continue
            if not isinstance(pack, dict) or pack.get("language") != code or not isinstance(pack.get("translations"), dict):
                errors.append(f"{label}: invalid local content catalogue structure/language")
                continue
            seen = set()
            for source, value in pack["translations"].items():
                normalized = " ".join(source.split()).lower()
                if not normalized or normalized in seen or not isinstance(value, str) or not value.strip():
                    errors.append(f"{label}: empty/duplicate content translation for {source!r}")
                if value == source:
                    errors.append(f"{label}: unchanged source cannot be counted as a prose translation: {source!r}")
                seen.add(normalized)
            report.append(f"{label} full-text pack: {len(pack['translations'])} registered units; status {pack.get('status', 'unreviewed')} (NOT completeness)")

    canonical = json.loads((Path(__file__).resolve().parent.parent / "data" / "collection.json").read_text(encoding="utf-8"))["categories"]
    category_count = len(canonical)
    if [category["num"] for category in canonical] != list(range(1, category_count + 1)):
        errors.append("canonical category numbers must be contiguous and ordered")
    category_names = data.get("categoryNames", {})
    if not isinstance(category_names, dict):
        errors.append("categoryNames must be a dictionary")
        category_names = {}
    if set(category_names) != set(LANGUAGES) - {"en"}:
        errors.append("categoryNames must provide exactly the nine target language lists")
    for code, label in LANGUAGES.items():
        if code == "en":
            report.append(f"Category names — {label}: {category_count}/{category_count} canonical source labels")
            continue
        names = category_names.get(code, [])
        if not isinstance(names, list):
            errors.append(f"{label}: category-name translations must be a list")
            names = []
        valid = [value.strip() for value in names if isinstance(value, str) and value.strip()]
        report.append(f"Category-name translations — {label}: {len(valid)}/{category_count} (registered labels, not linguistic certification)")
        if len(names) != category_count or len(valid) != category_count or len(set(valid)) != category_count:
            errors.append(f"{label}: category-name translation list must contain {category_count} distinct nonempty entries")

    report.append(
        "Scope warning — this checks registered keys and category names only; "
        "page prose, generated sections, dynamic tool output, and linguistic "
        "accuracy require separate coverage and review."
    )

    return report, errors


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    report, errors = audit_catalogue(root / "docs" / "assets" / "i18n.json")
    print("\n".join(report))
    if errors:
        print("\nTranslation audit errors:")
        print("\n".join(f"- {error}" for error in errors))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
