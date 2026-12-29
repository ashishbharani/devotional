"""Fail-closed release artifact, test-shard and Pages payload qualification."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import tarfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

# Original post-install command sequence from deploy.yml blob c5344a80...
# The pre-install stylesheet gate, protected catalogue/boundary and release
# provenance remain separate workflow steps. Do not skip or duplicate tests.
COMMANDS = (
    "uv run python scripts/test_learning_paths_source.py . site",
    "node scripts/test_learning_paths_state.mjs .",
    "uv run python scripts/test_learning_paths_release_gate.py enabled",
    "node scripts/test_learning_paths_release_browser.mjs",
    "python scripts/check_internal_refs.py site",
    "node scripts/test_living_light_release.mjs",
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
    "node scripts/test_tools_frame_browser.mjs",
    "node scripts/test_room_cohesion_browser.mjs",
    "node scripts/test_reader_hub_family_browser.mjs",
    "node scripts/test_direct_hub_orientation_browser.mjs",
    "node scripts/test_library_hero_browser.mjs",
    "node scripts/test_ephemeris_warmup_browser.mjs",
    "node scripts/test_round1_parallel_browser.mjs",
    "uv run python scripts/test_reader_isha_historical.py",
    "node scripts/test_reader_isha_historical_browser.mjs",
    "node scripts/test_reader_listen_only.mjs",
    "node scripts/test_recording_shelf_browser.mjs",
    "node scripts/test_reader_repeat_passage.mjs",
    "node scripts/test_reader_recite_along.mjs",
    "node scripts/test_reader_sleep_timer.mjs",
    "node scripts/test_reader_first_line_browser.mjs",
    "node scripts/test_recent_finds.mjs",
    "node scripts/test_recent_finds_browser.mjs",
    "uv run python scripts/test_find_form_directory.py",
    "node scripts/test_find_browse_browser.mjs",
    "node scripts/test_calendar_export.mjs",
    "PANCHANG_CALENDAR_EXPORT_ONLY=1 node scripts/test_panchang_browser.mjs",
    "PANCHANG_FESTIVAL_LIST_ONLY=1 node scripts/test_panchang_browser.mjs",
    "node scripts/test_panchang_polar_browser.mjs",
    "node scripts/test_online_darshan_browser.mjs",
    "node scripts/test_round3_install_help_browser.mjs",
    "node scripts/test_panchang_learning_browser.mjs",
    "node scripts/test_seasonal_practice_browser.mjs",
    "node scripts/test_reader_source_explorer_browser.mjs",
    "node scripts/test_reader_catalogue_discovery_browser.mjs",
    "node scripts/test_reader_panchang_operational_locale_browser.mjs",
    "node scripts/test_site_updates_filters_browser.mjs",
    "node scripts/test_living_editorial.mjs",
    "node scripts/test_living_nav_finish.mjs",
    "node scripts/test_living_shell_continuity.mjs",
    "node scripts/test_material_search_loading_browser.mjs",
    "node scripts/test_reader_release_handoff_browser.mjs",
    "node scripts/test_practice_graph_browser.mjs",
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
    "node scripts/test_reader_additions_browser.mjs",
    "node scripts/test_reader_level10_browser.mjs",
    "node scripts/test_reader_level50_browser.mjs",
    "node scripts/test_reader_quiet_passage_browser.mjs",
    "node scripts/test_reader_listen_browser.mjs",
    "node scripts/test_dhc_practice_companions.mjs",
)
# Keep contiguous order and every original command. The 22/56 boundary
# balances observed release wall time without adding runners or changing gates.
SHARDS = {"a": (0, 22), "b": (22, 78)}
HEX = re.compile(r"[0-9a-f]{64}")
SHA = re.compile(r"[0-9a-f]{40}")
NUMBER = re.compile(r"[1-9][0-9]*")

def require(condition, message):
    if not condition:
        raise ValueError(message)

def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)

def digest_bytes(value):
    return hashlib.sha256(value).hexdigest()

def digest_file(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def dump(path, value):
    path.write_text(canonical(value) + "\n", encoding="utf-8")

def context():
    result = {key: os.environ[env] for key, env in (
        ("commit", "GITHUB_SHA"), ("run", "GITHUB_RUN_ID"), ("attempt", "GITHUB_RUN_ATTEMPT"),
    )}
    require(SHA.fullmatch(result["commit"]) and NUMBER.fullmatch(result["run"]) and NUMBER.fullmatch(result["attempt"]), "Invalid run identity")
    return result

def artifact_name(ctx):
    return f'qualified-site-{ctx["commit"]}-{ctx["run"]}-{ctx["attempt"]}'

def output(name, value):
    require("\n" not in str(value) and "\r" not in str(value), "Unsafe job output")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
        f.write(f"{name}={value}\n")

def safe_path(name):
    require(isinstance(name, str) and name and not name.startswith("/") and "\\" not in name and all(ord(c) >= 32 and ord(c) != 127 for c in name),
            "Unsafe output path")
    parts = name.split("/")
    require(all(part not in {"", ".", "..", ".git", ".github"} for part in parts) and PurePosixPath(name).as_posix() == name,
            "Unsafe output path: " + name)
    return name

def snapshot(root):
    require(root.is_dir() and not root.is_symlink(), "Output root is not a regular directory")
    files, dirs = {}, []
    for path in sorted(root.rglob("*")):
        name = safe_path(path.relative_to(root).as_posix())
        mode = path.lstat().st_mode
        if stat.S_ISDIR(mode):
            dirs.append(name)
        elif stat.S_ISREG(mode):
            files[name] = {"size": path.stat().st_size, "sha256": digest_file(path)}
        else:
            raise ValueError("Unsupported output entry: " + name)
    require(bool(files), "Empty site output")
    return {"files": files, "dirs": sorted(dirs)}

def validate_manifest(manifest, ctx):
    require(set(manifest) == {"version", "context", "artifact", "files", "dirs"} and manifest["version"] == 1
            and manifest["context"] == ctx and manifest["artifact"] == artifact_name(ctx), "Manifest release identity mismatch")
    files, dirs = manifest["files"], manifest["dirs"]
    require(isinstance(files, dict) and files and isinstance(dirs, list) and dirs == sorted(set(dirs)), "Invalid manifest inventory")
    for name in dirs:
        safe_path(name)
    for name, value in files.items():
        safe_path(name)
        require(isinstance(value, dict) and set(value) == {"size", "sha256"} and type(value["size"]) is int and value["size"] >= 0
                and isinstance(value["sha256"], str) and HEX.fullmatch(value["sha256"]), "Invalid file manifest entry")
    require(not (set(files) & set(dirs)), "Overlapping file and directory entries")
    for name in list(files) + dirs:
        parent = PurePosixPath(name).parent
        require(str(parent) == "." or parent.as_posix() in dirs, "Manifest has missing parent directory")
    return manifest

def expected_from_env():
    result = {key: os.environ[env] for key, env in (
        ("manifest_sha", "MANIFEST_SHA"), ("archive_sha", "ARCHIVE_SHA"), ("artifact_id", "BUILD_ARTIFACT_ID"), ("artifact_digest", "BUILD_ARTIFACT_DIGEST"),
    )}
    require(HEX.fullmatch(result["manifest_sha"]) and HEX.fullmatch(result["archive_sha"]) and
            NUMBER.fullmatch(result["artifact_id"]) and HEX.fullmatch(result["artifact_digest"]), "Invalid build artifact identity")
    return result

def read_manifest(path, ctx, expected_sha):
    require(digest_file(path) == expected_sha, "Manifest SHA-256 mismatch")
    return validate_manifest(json.loads(path.read_text(encoding="utf-8")), ctx)

def compare_site(root, manifest):
    require(snapshot(root) == {"files": manifest["files"], "dirs": manifest["dirs"]}, "Output inventory differs from immutable build")

def check_archive(archive, expected_sha):
    require(digest_file(archive) == expected_sha, "Archive SHA-256 mismatch")


def compare_tar(archive, manifest, root_member, destination=None):
    """Check every member, optionally restore regular files only, never extractall."""
    expected_files, expected_dirs = manifest["files"], set(manifest["dirs"])
    files, dirs = set(), set()
    found_root = False
    if destination is not None:
        require(not destination.exists(), "Restore destination already exists")
        destination.mkdir()
    with tarfile.open(archive, "r:*") as tf:
        for member in tf:
            raw = member.name
            if raw == root_member:
                require(not found_root and member.isdir(), "Invalid tar root")
                found_root = True
                continue
            prefix = root_member + "/"
            require(raw.startswith(prefix), "Tar entry outside expected root: " + raw)
            name = safe_path(raw[len(prefix):])
            require(name not in files and name not in dirs, "Duplicate tar entry: " + name)
            if member.isdir():
                require(name in expected_dirs, "Unexpected tar directory: " + name)
                dirs.add(name)
                if destination is not None:
                    (destination / name).mkdir(parents=True, exist_ok=True)
            elif member.isfile():
                require(name in expected_files, "Unexpected tar file: " + name)
                wanted = expected_files[name]
                require(member.size == wanted["size"], "Tar file size mismatch: " + name)
                with tf.extractfile(member) as payload:
                    h = hashlib.sha256()
                    if destination is None:
                        while block := payload.read(1024 * 1024):
                            h.update(block)
                    else:
                        path = destination / name
                        path.parent.mkdir(parents=True, exist_ok=True)
                        with path.open("xb") as target:
                            while block := payload.read(1024 * 1024):
                                h.update(block)
                                target.write(block)
                    require(h.hexdigest() == wanted["sha256"], "Tar file SHA-256 mismatch: " + name)
                files.add(name)
            else:
                raise ValueError("Unsafe/nonregular tar entry: " + name)
    require(found_root and files == set(expected_files) and dirs == expected_dirs, "Tar inventory does not match full immutable output")
    print("Exact tar inventory verified:", len(files), "files,", len(dirs), "directories")

def bind_metadata(ctx, identity, metadata):
    run = metadata.get("workflow_run") or {}
    require(str(metadata.get("id")) == identity["artifact_id"] and metadata.get("name") == artifact_name(ctx)
            and str(run.get("id")) == ctx["run"] and run.get("head_sha") == ctx["commit"]
            and metadata.get("expired") is False and metadata.get("digest") == "sha256:" + identity["artifact_digest"],
            "Immutable artifact metadata mismatch")

def fetch_metadata(ctx, identity):
    # Fail before opening any live HTTP connection on an unqualified interpreter.
    from http_runtime_guard import require_patched_http_runtime
    require_patched_http_runtime()
    request = Request(f'{os.environ["GITHUB_API_URL"]}/repos/{os.environ["GITHUB_REPOSITORY"]}/actions/runs/{ctx["run"]}/artifacts?name={artifact_name(ctx)}',
                      headers={"Authorization": f'Bearer {os.environ["GH_TOKEN"]}', "Accept": "application/vnd.github+json",
                               "X-GitHub-Api-Version": "2022-11-28"})
    for wait in (1, 2, 4, 8, 0):
        try:
            with urlopen(request, timeout=10) as response:
                result = json.load(response)
            if result.get("total_count") == 1 and len(result.get("artifacts", [])) == 1:
                bind_metadata(ctx, identity, result["artifacts"][0])
                print("Exact Actions artifact metadata bound:", identity["artifact_id"], identity["artifact_digest"])
                return
            require(result.get("total_count") == 0 and wait, "Expected exactly one named immutable build artifact")
            time.sleep(wait)
        except HTTPError as exc:
            if exc.code not in (404, 429, 502, 503) or not wait:
                raise
            time.sleep(wait)
    raise ValueError("Immutable artifact metadata unavailable")

def inventory_digest():
    return digest_bytes(canonical(COMMANDS).encode("utf-8"))

def command_ids(shard):
    start, end = SHARDS[shard]
    return list(range(start + 1, end + 1))

def run_tests(shard, receipt_path):
    require(len(COMMANDS) == len(set(COMMANDS)) == 78 and command_ids("a") + command_ids("b") == list(range(1, 79)), "Production command inventory drift")
    completed = []
    started = time.monotonic()
    for number in command_ids(shard):
        then = time.monotonic()
        command = COMMANDS[number - 1]
        print(f"BEGIN shard-{shard} #{number:02d}: {command}", flush=True)
        subprocess.run(["bash", "-e", "-o", "pipefail", "-c", command], check=True)
        completed.append(number)
        print(f"PASS shard-{shard} #{number:02d}: {time.monotonic()-then:.3f}s", flush=True)
    dump(receipt_path, {"shard": shard, "ids": completed, "inventory_sha": inventory_digest()})
    print(f"TEST WALL shard-{shard}: {time.monotonic()-started:.3f}s; {len(completed)} commands", flush=True)

def shard_receipt(shard, ctx, identity):
    return {"context": ctx, "artifact": identity, "shard": shard, "ids": command_ids(shard), "inventory_sha": inventory_digest()}

def record_shard(shard, path, ctx, identity):
    expected = {"shard": shard, "ids": command_ids(shard), "inventory_sha": inventory_digest()}
    require(json.loads(path.read_text(encoding="utf-8")) == expected, "Missing or incorrect test-command receipt")
    output("receipt", canonical(shard_receipt(shard, ctx, identity)))

def validate_receipts(a, b, ctx, identity):
    require(json.loads(a) == shard_receipt("a", ctx, identity) and json.loads(b) == shard_receipt("b", ctx, identity),
            "Missing, mismatched or incomplete shard receipt")

def main():
    p = argparse.ArgumentParser()
    p.add_argument("mode", choices=("pack","metadata","restore","verify-site","test","record-shard","verify-receipts","verify-pages"))
    p.add_argument("--site", type=Path, default=Path("site"))
    p.add_argument("--package", type=Path)
    p.add_argument("--tar", type=Path)
    p.add_argument("--shard", choices=SHARDS)
    p.add_argument("--receipt", type=Path)
    args = p.parse_args()
    ctx = context()
    if args.mode == "pack":
        require(args.site.name == "site" and args.package is not None and not args.package.exists(), "Unexpected package destination")
        args.package.mkdir(parents=True)
        manifest = validate_manifest({"version": 1, "context": ctx, "artifact": artifact_name(ctx), **snapshot(args.site)}, ctx)
        manifest_path = args.package / "manifest.json"
        archive = args.package / "site.tar.gz"
        dump(manifest_path, manifest)
        subprocess.run(["tar", "--hard-dereference", "-czf", str(archive.resolve()), "-C", str(args.site.resolve().parent), "site"], check=True)
        compare_tar(archive, manifest, "site")
        compare_site(args.site, manifest)
        output("artifact_name", artifact_name(ctx))
        output("manifest_sha", digest_file(manifest_path))
        output("archive_sha", digest_file(archive))
        print("Immutable build manifest and tar recorded:", len(manifest["files"]), "files")
    elif args.mode == "test":
        run_tests(args.shard, args.receipt)
    else:
        identity = expected_from_env()
        if args.mode == "metadata":
            fetch_metadata(ctx, identity)
        elif args.mode == "verify-receipts":
            validate_receipts(os.environ["SHARD_A_RECEIPT"], os.environ["SHARD_B_RECEIPT"], ctx, identity)
            print(f"Both disjoint {len(command_ids('a'))}+{len(command_ids('b'))} command shard receipts bound to identical artifact")
        elif args.mode == "record-shard":
            record_shard(args.shard, args.receipt, ctx, identity)
        else:
            manifest = read_manifest(args.package / "manifest.json", ctx, identity["manifest_sha"])
            if args.mode == "restore":
                archive = args.package / "site.tar.gz"
                check_archive(archive, identity["archive_sha"])
                compare_tar(archive, manifest, "site", args.site)
                compare_site(args.site, manifest)
            elif args.mode == "verify-site":
                compare_site(args.site, manifest)
                print("Exact full generated site inventory unchanged:", len(manifest["files"]))
            elif args.mode == "verify-pages":
                compare_site(args.site, manifest)
                compare_tar(args.tar, manifest, ".")
                print("Full native Pages tar SHA-256:", digest_file(args.tar))

if __name__ == "__main__":
    main()
