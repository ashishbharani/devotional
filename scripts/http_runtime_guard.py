"""Require a CPython runtime with the HTTP framing security fix before live fetches.

CVE-2026-103995: https://www.cve.org/CVERecord?id=2026-103995
The documented pinned maintenance interpreter is CPython 3.14.11. This guard
also accepts other officially fixed stable version families, not prereleases.
It does not alter the shared build or extraction interpreter requirements.
"""
import sys

_FIXED_PATCH = {(3, 12): 17, (3, 13): 19, (3, 14): 11, (3, 15): 3}


def require_patched_http_runtime():
    version = sys.version_info
    fixed = _FIXED_PATCH.get(tuple(version[:2]))
    if (sys.implementation.name != "cpython" or fixed is None
            or version.micro < fixed or version.releaselevel != "final"):
        raise RuntimeError(
            "Live HTTP maintenance requires a CPython runtime with the "
            "CVE-2026-103995 fix. Run this script with "
            "uv run --no-project --python 3.14.11 python <script> [arguments]."
        )
