#!/usr/bin/env bash
# One attributable staging run for the existing first-100 implementation.
# This does not assert that all 100 roadmap items exist and cannot deploy.
set -euo pipefail
cd "$(dirname "$0")/.."
git diff --check
test -z "$(git status --short --untracked-files=normal)" || { echo "Use a clean checkpoint to verify the exact build."; exit 2; }
before=$(git rev-parse HEAD)
printf 'Testing first-100 integration build %s\n' "$before"
uv sync --frozen
export HDC_PRACTICE_PREVIEW=1 HDC_LIVING_FESTIVAL_RELEASE=1 HDC_CINEMATIC_REVIEW=1
export HDC_READER_ADDITIONS=1 HDC_ROUND1_PREVIEW=1 HDC_ROUND2_PREVIEW=1 HDC_ROUND3_PREVIEW=1
uv run mkdocs build --strict
uv run python scripts/install_living_light.py site
uv run python scripts/check_internal_refs.py site
uv run python scripts/test_protected_catalogue_links.py

# Reuse the exact same generated site for all of these browser checks.
node scripts/test_panchang.mjs
node scripts/test_calendar_export.mjs
node scripts/test_universal_search.mjs
node scripts/test_find_browse_browser.mjs
PANCHANG_BROWSER="${HDC_CHROME:-${PANCHANG_BROWSER:-}}" PANCHANG_CALENDAR_EXPORT_ONLY=1 node scripts/test_panchang_browser.mjs
PANCHANG_BROWSER="${HDC_CHROME:-${PANCHANG_BROWSER:-}}" PANCHANG_FESTIVAL_LIST_ONLY=1 node scripts/test_panchang_browser.mjs
node scripts/test_panchang_learning_browser.mjs
node scripts/test_seasonal_practice_browser.mjs
node scripts/test_easy_mode_browser.mjs
node scripts/test_living_motion_tools.mjs
node scripts/test_round3_install_help_browser.mjs
test "$(git rev-parse HEAD)" = "$before"
test -z "$(git status --short --untracked-files=normal)"
echo "PASS: one build and all selected regression checks for $before. This is not a publication or a 100-item completion claim."
