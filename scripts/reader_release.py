"""Stamp the exact worker release into generated Sacred Reader documents."""
from pathlib import Path
import re


_READER_RELEASE = re.compile(r'<meta name="hdc-reader-release" content="(?:__HDC_READER_RELEASE__|[0-9a-f]{12})">')


def stamp(site: Path, version: str) -> None:
    if not re.fullmatch(r"[0-9a-f]{12}", version):
        raise ValueError("Invalid Sacred Reader release")
    root = site / "reader"
    if not root.is_dir():
        return
    for target in sorted(root.rglob("*.html")):
        before = target.read_text(encoding="utf-8")
        after, count = _READER_RELEASE.subn(f'<meta name="hdc-reader-release" content="{version}">', before)
        if count > 1 or (not count and "hdc-reader-release" in before):
            raise ValueError(f"Invalid Sacred Reader release marker: {target}")
        if before != after:
            target.write_text(after, encoding="utf-8")
