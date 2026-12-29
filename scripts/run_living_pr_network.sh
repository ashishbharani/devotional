#!/usr/bin/env bash
# Ephemeral standard hosted runner namespaces; no repository or host settings.
set -euo pipefail
test "$#" -eq 1
case "$1" in a|b|network-probe|special-prepare) ;; *) exit 2 ;; esac
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "${RUNNER_OS:-}" = Linux
test "$(id -u)" -ne 0
uid="$(id -u)"
gid="$(id -g)"
outside_net="$(readlink /proc/self/ns/net)"
outside_mnt="$(readlink /proc/self/ns/mnt)"
root="$(pwd -P)"
# Explicit environment allowlist: no GH_TOKEN, secrets, proxy or account state.
vars=(HOME PATH USER LOGNAME SHELL LANG LC_ALL TZ CI GITHUB_ACTIONS GITHUB_SHA GITHUB_RUN_ID GITHUB_RUN_ATTEMPT GITHUB_EVENT_NAME GITHUB_EVENT_PATH GITHUB_STEP_SUMMARY GITHUB_REPOSITORY GITHUB_REF GITHUB_REF_NAME GITHUB_JOB GITHUB_HEAD_REF GITHUB_BASE_REF GITHUB_OUTPUT GITHUB_WORKSPACE RUNNER_TEMP RUNNER_OS RUNNER_ARCH SOURCE_DATE_EPOCH PNPM_HOME UV_CACHE_DIR PLAYWRIGHT_BROWSERS_PATH XDG_CACHE_HOME SITE_URL HDC_PRACTICE_PREVIEW HDC_LIVING_FESTIVAL_RELEASE HDC_LAZY_MATERIAL_SEARCH HDC_CINEMATIC_REVIEW HDC_READER_ADDITIONS HDC_ROUND1_PREVIEW HDC_ROUND2_PREVIEW HDC_ROUND3_PREVIEW HDC_LEARNING_PATHS_PREVIEW LIVING_A_RECEIPT LIVING_B_RECEIPT)
allowed=("UV_OFFLINE=1" "HDC_OUTSIDE_NETNS=$outside_net" "HDC_OUTSIDE_MNTNS=$outside_mnt")
for key in "${vars[@]}"; do
  if [[ -v "$key" ]]; then allowed+=("$key=${!key}"); fi
done
# Actual diagnostic 52549174708 established that inherited sysfs may expose
# outer interfaces. A fresh read-only sysfs mount in a private scratch mount
# namespace restores an affirmative sysfs witness, without touching host /sys.
sudo -n unshare --net --mount --propagation private -- /bin/bash -euo pipefail -c '
  outside_net="$1"; outside_mnt="$2"; uid="$3"; gid="$4"; root="$5"; mode="$6"; shift 6
  test "$(readlink /proc/self/ns/net)" != "$outside_net"
  test "$(readlink /proc/self/ns/mnt)" != "$outside_mnt"
  test "$(findmnt -n -o PROPAGATION -T /tmp)" = private
  ip link set lo up
  scratch="$(mktemp -d /tmp/hdc-living-sysfs-XXXXXXXX)"
  chmod 755 "$scratch"
  mounted=0
  cleanup() {
    if [[ "$mounted" == 1 ]]; then umount "$scratch"; fi
    rmdir "$scratch"
  }
  trap cleanup EXIT
  test "$(findmnt -n -o PROPAGATION -T "$scratch")" = private
  mount -t sysfs -o ro,nosuid,nodev,noexec sysfs "$scratch"
  mounted=1
  test "$(findmnt -n -o TARGET --mountpoint "$scratch")" = "$scratch"
  test "$(findmnt -n -o FSTYPE --mountpoint "$scratch")" = sysfs
  test "$(findmnt -n -o PROPAGATION --mountpoint "$scratch")" = private
  options="$(findmnt -n -o OPTIONS --mountpoint "$scratch")"
  [[ ",$options," != *",rw,"* ]]
  for required in ro nosuid nodev noexec; do
    [[ ",$options," == *",$required,"* ]]
  done
  cd "$root"
  setpriv --reuid "$uid" --regid "$gid" --init-groups -- env -i "$@" "HDC_PRIVATE_SYSFS=$scratch" python scripts/pr_living_qualification.py "$mode"
' _ "$outside_net" "$outside_mnt" "$uid" "$gid" "$root" "$1" "${allowed[@]}"
test "$(readlink /proc/self/ns/net)" = "$outside_net"
test "$(readlink /proc/self/ns/mnt)" = "$outside_mnt"
