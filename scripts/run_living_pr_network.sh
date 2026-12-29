#!/usr/bin/env bash
# Ephemeral standard hosted runner network namespace; no repository or host settings.
set -euo pipefail
test "$#" -eq 1
case "$1" in a|b|network-probe|special-prepare) ;; *) exit 2 ;; esac
test "$(id -u)" -ne 0
uid="$(id -u)"
gid="$(id -g)"
outside="$(readlink /proc/self/ns/net)"
root="$(pwd -P)"
# Explicit environment allowlist: no GH_TOKEN, secrets, proxy or account state.
vars=(HOME PATH USER LOGNAME SHELL LANG LC_ALL TZ CI GITHUB_ACTIONS GITHUB_SHA GITHUB_RUN_ID GITHUB_RUN_ATTEMPT GITHUB_EVENT_NAME GITHUB_EVENT_PATH GITHUB_STEP_SUMMARY GITHUB_REPOSITORY GITHUB_REF GITHUB_REF_NAME GITHUB_JOB GITHUB_HEAD_REF GITHUB_BASE_REF GITHUB_OUTPUT GITHUB_WORKSPACE RUNNER_TEMP RUNNER_OS RUNNER_ARCH SOURCE_DATE_EPOCH PNPM_HOME UV_CACHE_DIR PLAYWRIGHT_BROWSERS_PATH XDG_CACHE_HOME SITE_URL HDC_PRACTICE_PREVIEW HDC_LIVING_FESTIVAL_RELEASE HDC_LAZY_MATERIAL_SEARCH HDC_CINEMATIC_REVIEW HDC_READER_ADDITIONS HDC_ROUND1_PREVIEW HDC_ROUND2_PREVIEW HDC_ROUND3_PREVIEW HDC_LEARNING_PATHS_PREVIEW LIVING_A_RECEIPT LIVING_B_RECEIPT)
allowed=("UV_OFFLINE=1" "HDC_OUTSIDE_NETNS=$outside")
for key in "${vars[@]}"; do
  if [[ -v "$key" ]]; then allowed+=("$key=${!key}"); fi
done
# The new namespace starts with loopback down and no external interface. Fail
# closed if unshare, loopback setup or privilege drop is unavailable.
sudo -n unshare --net -- /bin/bash -euo pipefail -c '
  outside="$1"; uid="$2"; gid="$3"; root="$4"; shift 4
  test "$(readlink /proc/self/ns/net)" != "$outside"
  ip link set lo up
  cd "$root"
  exec setpriv --reuid "$uid" --regid "$gid" --init-groups -- env -i "$@"
' _ "$outside" "$uid" "$gid" "$root" "${allowed[@]}" python scripts/pr_living_qualification.py "$1"
