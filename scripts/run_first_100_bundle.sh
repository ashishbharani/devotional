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

# An isolated feature failure must not hide results from unrelated checks.
# Build and integrity checks above remain hard prerequisites.
failures=()
check() {
  local name=$1
  shift
  printf '\n=== %s ===\n' "$name"
  if "$@"; then
    printf 'PASS: %s\n' "$name"
  else
    local status=$?
    failures+=("$name (exit $status)")
    printf 'FAIL: %s (exit %s)\n' "$name" "$status" >&2
  fi
}
panchang_browser="${HDC_CHROME:-${PANCHANG_BROWSER:-}}"
check 'Panchang rules' node scripts/test_panchang.mjs
check 'Calendar export format' node scripts/test_calendar_export.mjs
check 'Catalogue search' node scripts/test_universal_search.mjs
check 'Find journeys' node scripts/test_find_browse_browser.mjs
check 'Calendar export browser' env PANCHANG_BROWSER="$panchang_browser" PANCHANG_CALENDAR_EXPORT_ONLY=1 node scripts/test_panchang_browser.mjs
check 'Festival list browser' env PANCHANG_BROWSER="$panchang_browser" PANCHANG_FESTIVAL_LIST_ONLY=1 node scripts/test_panchang_browser.mjs
check 'Panchang learning' node scripts/test_panchang_learning_browser.mjs
check 'Panchang city comparison' node scripts/test_panchang_city_compare_browser.mjs
check 'Seasonal practice' node scripts/test_seasonal_practice_browser.mjs
check 'Easy Mode and Reader comfort' node scripts/test_easy_mode_browser.mjs
check 'Reduced motion' node scripts/test_living_motion_tools.mjs
check 'Install help' node scripts/test_round3_install_help_browser.mjs
check 'Help me choose' node scripts/test_tools_chooser_browser.mjs
test "$(git rev-parse HEAD)" = "$before"
test -z "$(git status --short --untracked-files=normal)"
if ((${#failures[@]})); then
  printf 'FAIL: %s\n' "${failures[@]}" >&2
  exit 1
fi
echo "PASS: one build and all selected regression checks for $before. This is not a publication or a 100-item completion claim."
