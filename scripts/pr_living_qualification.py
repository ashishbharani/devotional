"""Exact normal-PR Living Light command qualification; no production publishing."""
import argparse
import errno
import hashlib
import http.server
import ipaddress
import json
import os
from pathlib import Path
import socket
import subprocess
import threading
import time
from urllib.request import urlopen

from qualified_release import canonical, digest_bytes, require, snapshot, SHA, NUMBER

COMMANDS = (
    "uv run mkdocs build --strict",
    "uv run python scripts/test_stylesheet_bundle.py",
    "uv run python scripts/test_growth_discovery.py",
    "uv run python scripts/test_growth_diagnostics.py",
    "python scripts/install_living_light.py site",
    "uv run python scripts/test_learning_paths_source.py . site",
    "node scripts/test_learning_paths_state.mjs .",
    "uv run python scripts/test_learning_paths_release_gate.py enabled",
    "node scripts/test_learning_paths_release_browser.mjs",
    "python scripts/check_internal_refs.py site",
    "python scripts/test_protected_catalogue_links.py",
    "node scripts/test_living_light_release.mjs",
    "node scripts/test_home_hero_scope_browser.mjs",
    "node scripts/test_panchang_hero_browser.mjs",
    "node scripts/test_tools_frame_browser.mjs",
    "node scripts/test_room_cohesion_browser.mjs",
    "node scripts/test_reader_hub_family_browser.mjs",
    "node scripts/test_direct_hub_orientation_browser.mjs",
    "node scripts/test_library_hero_browser.mjs",
    "node scripts/test_ephemeris_warmup_browser.mjs",
    "node scripts/test_post_audit_accessibility_browser.mjs",
    "node scripts/test_translation_labels_round2_browser.mjs",
    "node scripts/test_search_transport_browser.mjs",
    "node scripts/test_title_spelling_recovery_browser.mjs",
    "node scripts/test_compact_header_words_browser.mjs",
    "node scripts/test_compact_header_stability_browser.mjs",
    "node scripts/test_dynamic_translation_browser.mjs",
    "node scripts/test_favourites_links_browser.mjs",
    "node scripts/test_category_taxonomy_browser.mjs",
    "node scripts/test_round1_practice_browser.mjs",
    "uv run python scripts/test_deity_browse_markup.py",
    "node scripts/test_deity_browse_browser.mjs",
    "uv run python scripts/test_campus_related.py site",
    "node scripts/test_campus_related_browser.mjs",
    "node scripts/test_round1_parallel_browser.mjs",
    "uv run python scripts/test_reader_isha_historical.py",
    "node scripts/test_reader_isha_historical_browser.mjs",
    "node scripts/test_reader_listen_only.mjs",
    "node scripts/test_recording_shelf_browser.mjs",
    "node scripts/test_offline_shelf_browser.mjs",
    "node scripts/test_saved_shelf_browser.mjs",
    "node scripts/test_reader_repeat_passage.mjs",
    "node scripts/test_reader_recite_along.mjs",
    "node scripts/test_reader_sleep_timer.mjs",
    "node scripts/test_reader_first_line_browser.mjs",
    "node scripts/test_recent_finds.mjs",
    "node scripts/test_recent_finds_browser.mjs",
    "node scripts/test_online_darshan_browser.mjs",
    "node scripts/test_round3_install_help_browser.mjs",
    "node scripts/test_panchang_learning_browser.mjs",
    "node scripts/test_seasonal_practice_browser.mjs",
    "node scripts/test_reader_source_explorer_browser.mjs",
    "node scripts/test_reader_catalogue_discovery_browser.mjs",
    "node scripts/test_reader_panchang_operational_locale_browser.mjs",
    "node scripts/test_site_updates_filters_browser.mjs",
    "uv run python scripts/test_find_form_directory.py",
    "node scripts/test_find_browse_browser.mjs",
    "node scripts/test_calendar_export.mjs",
    "PANCHANG_CALENDAR_EXPORT_ONLY=1 node scripts/test_panchang_browser.mjs",
    "PANCHANG_FESTIVAL_LIST_ONLY=1 node scripts/test_panchang_browser.mjs",
    "node scripts/test_panchang_polar_browser.mjs",
    "node scripts/test_easy_mode_browser.mjs",
    "node scripts/test_living_editorial.mjs",
    "node scripts/test_living_nav_finish.mjs",
    "node scripts/test_public_share_kit.mjs",
    "node scripts/test_living_shell_continuity.mjs",
    "node scripts/test_material_search_loading_browser.mjs",
    "node scripts/test_reader_release_handoff_browser.mjs",
    "python scripts/check_living_shell_coverage.py site",
    "uv run python scripts/test_reader_additions.py enabled",
    "uv run python -m unittest discover -s scripts -p test_reader_authentic_recordings.py -v",
    "uv run python scripts/test_reader_level10_corpus.py",
    "uv run python scripts/test_reader_level50_corpus.py",
    "uv run python scripts/test_reader_telang_1882.py",
    "uv run python scripts/test_reader_maitri_1884.py",
    "uv run python scripts/test_reader_kena1879.py",
    "uv run python scripts/test_sapphire_icon_contract.py",
    "uv run python scripts/test_reader_iast.py",
    "uv run python scripts/test_reader_generation_reuse.py",
    "uv run python scripts/test_reader_mundaka1884.py",
    "uv run python scripts/test_reader_katha1884.py",
    "uv run python scripts/test_reader_prashna1884.py",
    "uv run python scripts/test_reader_taittiriya1884.py",
    "uv run python scripts/test_reader_devi1904.py",
    "node scripts/test_reader_additions_browser.mjs",
    "node scripts/test_reader_level10_browser.mjs",
    "node scripts/test_reader_level50_browser.mjs",
    "node scripts/test_reader_quiet_passage_browser.mjs",
    "node scripts/test_reader_listen_browser.mjs",
    "node scripts/test_living_motion_tools.mjs",
    "node scripts/test_dhc_practice_companions.mjs",
)
FLAGS = {
    "SITE_URL": "https://ashishbharani.github.io/devotional/",
    "HDC_PRACTICE_PREVIEW": "1",
    "HDC_LIVING_FESTIVAL_RELEASE": "1",
    "HDC_LAZY_MATERIAL_SEARCH": "1",
    "HDC_CINEMATIC_REVIEW": "1",
    "HDC_READER_ADDITIONS": "1",
    "HDC_ROUND1_PREVIEW": "1",
    "HDC_ROUND2_PREVIEW": "1",
    "HDC_ROUND3_PREVIEW": "1",
    "HDC_LEARNING_PATHS_PREVIEW": "1",
}
RANGES = {"a": tuple(range(1, 33)), "b": (1, 5, *range(33, 92))}
SPECIAL_BRANCH = "integration/qualified-five-technical-packages"
SPECIAL_BASE = "7a1aac1068c678f4c14bd1afd2a6cd04a4b5c762"

def inventory_digest():
    return digest_bytes(canonical(COMMANDS).encode("utf-8"))

def check_partition():
    require(len(COMMANDS) == len(set(COMMANDS)) == 91, "Original normal inventory drift")
    require(RANGES["a"] == tuple(range(1, 33)) and RANGES["b"] == (1, 5, *range(33, 92)),
            "Exact normal partition drift")
    require(tuple(RANGES["a"]) + tuple(n for n in RANGES["b"] if n not in (1, 5)) == tuple(range(1, 92)),
            "Incomplete or reordered original normal inventory")
    require(set(RANGES["a"]) & set(RANGES["b"]) == {1, 5}, "Only strict build and installer may repeat")

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def identity():
    commit = os.environ["GITHUB_SHA"]
    run = os.environ["GITHUB_RUN_ID"]
    attempt = os.environ["GITHUB_RUN_ATTEMPT"]
    event = os.environ["GITHUB_EVENT_NAME"]
    require(SHA.fullmatch(commit) and NUMBER.fullmatch(run) and NUMBER.fullmatch(attempt),
            "Invalid normal release context")
    require(git("rev-parse", "HEAD") == commit, "Normal checkout differs from exact workflow SHA")
    tree = git("rev-parse", "HEAD^{tree}")
    require(SHA.fullmatch(tree), "Invalid checkout tree")
    require(os.environ["GITHUB_REPOSITORY"] == "ashishbharani/devotional", "Unexpected repository")
    head, base = commit, None
    if event == "pull_request":
        obj = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
        head, base = obj["pull_request"]["head"]["sha"], obj["pull_request"]["base"]["sha"]
        require(SHA.fullmatch(head) and SHA.fullmatch(base), "Invalid PR source identity")
        parents = [line[7:] for line in git("cat-file", "-p", commit).split("\n\n", 1)[0].split("\n") if line.startswith("parent ")]
        require(parents == [base, head], "PR merge checkout does not have exact base/head parents")
    else:
        require(event in {"push", "workflow_dispatch"}, "Unexpected qualification event")
    return {"commit":commit, "tree":tree, "head":head, "base":base, "run":run, "attempt":attempt, "event":event}

def clean_source():
    subprocess.run(["git", "diff", "--quiet", "HEAD", "--"], check=True)

def site_digest():
    return digest_bytes(canonical(snapshot(Path("site"))).encode("utf-8"))

def verify_kernel_witnesses(direct, netlink, proc, fresh):
    require(direct == netlink == proc == fresh == {"lo"},
            "Current kernel interfaces or fresh private sysfs do not prove loopback-only")

def verify_routes(entries, family):
    require(isinstance(entries, list), "Invalid route table")
    for entry in entries:
        require(isinstance(entry, dict) and entry.get("dev") == "lo"
                and not any(key in entry for key in ("gateway","via","nexthops")),
                "Non-loopback or indirect route exists")
        dst = entry.get("dst")
        require(isinstance(dst, str) and dst != "default", "Unexpected default route")
        network = ipaddress.ip_network(dst, strict=False)
        local_multicast = (family == "-6" and str(network) == "ff00::/8"
                           and entry.get("type") == "multicast" and entry.get("table") == "local")
        require(network.is_loopback or local_multicast, "Non-loopback unicast route exists")
        if "prefsrc" in entry:
            require(ipaddress.ip_address(entry["prefsrc"]).is_loopback, "Non-loopback route source")

def verify_network():
    require(os.getuid() != 0, "Browser tests must not run as root")
    outside_net = os.environ["HDC_OUTSIDE_NETNS"]
    outside_mnt = os.environ["HDC_OUTSIDE_MNTNS"]
    net, mnt = os.readlink("/proc/self/ns/net"), os.readlink("/proc/self/ns/mnt")
    require(net != outside_net and net.startswith("net:["), "Network namespace not isolated")
    require(mnt != outside_mnt and mnt.startswith("mnt:["), "Mount namespace not isolated")
    require(subprocess.check_output(["readlink", "/proc/self/ns/net"], text=True).strip() == net
            and subprocess.check_output(["readlink", "/proc/self/ns/mnt"], text=True).strip() == mnt,
            "Child did not inherit isolated namespaces")
    status = Path("/proc/self/status").read_text()
    require(any(line.split()[1] == "0000000000000000" for line in status.splitlines()
                if line.startswith("CapEff:")), "Unexpected process capabilities")
    scratch = os.environ["HDC_PRIVATE_SYSFS"]
    require(scratch.startswith("/tmp/hdc-living-sysfs-"), "Unexpected private sysfs mount path")
    def mount_field(field):
        return subprocess.check_output(["findmnt","-n","-o",field,"--mountpoint",scratch], text=True).strip()
    require(mount_field("TARGET") == scratch and mount_field("FSTYPE") == "sysfs"
            and mount_field("PROPAGATION") == "private", "Fresh private sysfs mount not independently verified")
    options = set(mount_field("OPTIONS").split(","))
    require({"ro","nosuid","nodev","noexec"} <= options and "rw" not in options,
            "Fresh sysfs is not read-only and restricted")
    direct = {name for _, name in socket.if_nameindex()}
    netlink = {entry["ifname"] for entry in json.loads(subprocess.check_output(["ip","-j","link","show"], text=True))}
    proc_lines = Path("/proc/self/net/dev").read_text().splitlines()
    require(len(proc_lines) >= 3 and "|" in proc_lines[0] and "|" in proc_lines[1], "Invalid proc/net/dev")
    proc = {line.split(":",1)[0].strip() for line in proc_lines[2:] if ":" in line}
    fresh = set(os.listdir(Path(scratch)/"class/net"))
    inherited = set(os.listdir("/sys/class/net"))
    # Actual diagnostic 52549174708 proved inherited sysfs may reflect the outer
    # mount namespace. Keep an affirmative sysfs gate on a verified fresh mount
    # and cross-check all three independent current-kernel views.
    verify_kernel_witnesses(direct, netlink, proc, fresh)
    for family in ("-4","-6"):
        entries = json.loads(subprocess.check_output(["ip","-j",family,"route","show","table","all"], text=True))
        verify_routes(entries, family)
    print("PASS fresh private readonly sysfs and three kernel loopback-only witnesses; inherited sysfs:", sorted(inherited), flush=True)
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"local-only")
        def log_message(self, *_):
            pass
    with http.server.HTTPServer(("127.0.0.1", 0), Handler) as server:
        worker = threading.Thread(target=server.handle_request, daemon=True)
        worker.start()
        with urlopen(f"http://127.0.0.1:{server.server_port}/", timeout=3) as response:
            require(response.read() == b"local-only", "Loopback positive failed")
        worker.join(timeout=3)
        require(not worker.is_alive(), "Local test server did not finish")
    # Documentation-only addresses; with no non-loopback interface or route, no packet can leave.
    for family, address, accepted in (
        (socket.AF_INET, ("192.0.2.1", 80), {errno.ENETUNREACH, errno.EHOSTUNREACH}),
        (socket.AF_INET6, ("2001:db8::1", 80), {errno.ENETUNREACH, errno.EHOSTUNREACH, errno.EAFNOSUPPORT, errno.EADDRNOTAVAIL}),
    ):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as connection:
                connection.settimeout(1)
                result = connection.connect_ex(address)
        except OSError as error:
            result = error.errno
        require(result in accepted, "No-route negative failed")
    print("PASS kernel loopback-only network/private mount namespaces, nonroot/no capabilities, child inheritance, fresh readonly sysfs, local HTTP and IPv4/IPv6 no-route")

def run_command(number):
    command = COMMANDS[number - 1]
    print(f"BEGIN normal #{number:02d}: {command}", flush=True)
    then = time.monotonic()
    subprocess.run(["bash", "-e", "-o", "pipefail", "-c", command], check=True)
    print(f"PASS normal #{number:02d}: {time.monotonic()-then:.3f}s", flush=True)

def require_flags():
    require(all(os.environ.get(key) == value for key, value in FLAGS.items()), "Living feature flags drift")
    require(os.environ.get("UV_OFFLINE") == "1", "Pinned dependency offline mode missing")

def validate_receipts(a, b, ctx):
    check_partition()
    values = (json.loads(a), json.loads(b))
    for lane, value in zip(("a", "b"), values):
        require(isinstance(value, dict) and set(value) == {"context","lane","ids","inventory_sha","flags","pre","post","after"},
                "Invalid normal receipt shape")
        require(value["context"] == ctx and value["lane"] == lane and value["ids"] == list(RANGES[lane])
                and value["inventory_sha"] == inventory_digest() and value["flags"] == FLAGS,
                "Missing, foreign, incomplete or reordered normal receipt")
        require(all(isinstance(value[k], str) and len(value[k]) == 64
                    and all(c in "0123456789abcdef" for c in value[k]) for k in ("pre","post","after"))
                and value["post"] == value["after"], "Generated site mutated during qualification")
    require(values[0]["pre"] == values[1]["pre"] and values[0]["post"] == values[1]["post"],
            "Independently built Living site bytes differ")
    return values

def run_lane(lane):
    check_partition()
    require_flags()
    verify_network()
    ctx = identity()
    clean_source()
    run_command(1)
    pre = site_digest()
    completed = [1]
    if lane == "a":
        for number in (2, 3, 4):
            run_command(number)
            completed.append(number)
        require(site_digest() == pre, "Pre-install tests changed built site")
    run_command(5)
    completed.append(5)
    post = site_digest()
    try:
        for number in RANGES[lane]:
            if number <= 5:
                continue
            run_command(number)
            completed.append(number)
    finally:
        after = site_digest()
        require(after == post, "Generated site changed during normal tests")
        clean_source()
    require(completed == list(RANGES[lane]), "Incomplete exact normal test dispatch")
    receipt = {"context":ctx,"lane":lane,"ids":completed,"inventory_sha":inventory_digest(),
               "flags":FLAGS,"pre":pre,"post":post,"after":after}
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        output.write("receipt=" + canonical(receipt) + "\n")
    print(f"PASS normal Living {lane}: exact {len(completed)} commands, pre/post/after snapshot")

def verify_special_prepare():
    require_flags()
    verify_network()
    ctx = identity()
    require(ctx["event"] == "pull_request" and os.environ.get("GITHUB_HEAD_REF") == SPECIAL_BRANCH
            and ctx["base"] == SPECIAL_BASE, "Unexpected historical supplemental scope")
    a, _ = validate_receipts(os.environ["LIVING_A_RECEIPT"], os.environ["LIVING_B_RECEIPT"], ctx)
    run_command(1)
    require(site_digest() == a["pre"], "Supplemental pre-install snapshot differs")
    run_command(5)
    require(site_digest() == a["post"], "Supplemental installed snapshot differs")
    clean_source()

def check_aggregate(ordinary, special_result, special):
    require(len(ordinary) == 5 and all(result == "success" for result in ordinary),
            "A mandatory normal lane did not pass")
    require(special_result == ("success" if special else "skipped"),
            "Unexpected historical supplemental result")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("a","b","verify","network-probe","special-prepare","special-verify","aggregate"))
    args = parser.parse_args()
    if args.mode in ("a","b"):
        run_lane(args.mode)
    elif args.mode == "network-probe":
        require_flags()
        verify_network()
        identity()
        clean_source()
    elif args.mode == "special-prepare":
        verify_special_prepare()
    elif args.mode == "special-verify":
        ctx = identity()
        a, _ = validate_receipts(os.environ["LIVING_A_RECEIPT"], os.environ["LIVING_B_RECEIPT"], ctx)
        require(site_digest() == a["post"], "Supplemental tests changed installed output")
        clean_source()
    elif args.mode == "aggregate":
        ctx = identity()
        validate_receipts(os.environ["LIVING_A_RECEIPT"], os.environ["LIVING_B_RECEIPT"], ctx)
        special = ctx["event"] == "pull_request" and os.environ.get("GITHUB_HEAD_REF") == SPECIAL_BRANCH
        check_aggregate([os.environ[key] for key in ("BASE_RESULT","CONTINUITY_RESULT","LIVING_A_RESULT",
                         "LIVING_B_RESULT","DISABLED_RESULT")], os.environ["SPECIAL_RESULT"], special)
        print("PASS all normal lanes and exact historical conditional result; both site receipts agree")
    else:
        validate_receipts(os.environ["LIVING_A_RECEIPT"], os.environ["LIVING_B_RECEIPT"], identity())
        print("PASS both exact normal receipts: all 91 commands once, strict/installer repeated only; identical site bytes")

if __name__ == "__main__":
    main()
