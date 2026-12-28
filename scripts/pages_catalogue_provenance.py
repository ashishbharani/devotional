"""Bind protected rendered catalogue bytes to the native Pages artifact."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import tarfile
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

HEX = re.compile(r"[0-9a-f]{64}")


def compare_catalogue_in_tar(site, archive):
    protected = {"assets/works-index.json", *(
        p.relative_to(site).as_posix() for p in (site / "categories").rglob("index.html")
    )}
    if len(protected) < 2:
        raise ValueError("protected catalogue pages missing")
    seen = set()
    with tarfile.open(archive, "r:") as tar:
        for member in tar:
            name = member.name.removeprefix("./")
            if name not in protected:
                continue
            if name in seen or not member.isfile() or ".." in PurePosixPath(name).parts:
                raise ValueError(f"ambiguous or unsafe catalogue tar member: {name}")
            with tar.extractfile(member) as payload, (site / name).open("rb") as expected:
                if hashlib.file_digest(payload, "sha256").digest() != hashlib.file_digest(expected, "sha256").digest():
                    raise ValueError(f"catalogue tar member differs from verified site: {name}")
            seen.add(name)
    if seen != protected:
        raise ValueError("some protected catalogue pages are missing from Pages tar")
    with archive.open("rb") as payload:
        return len(seen), hashlib.file_digest(payload, "sha256").hexdigest()


def github_metadata(receipt):
    # Fail before opening any live HTTP connection on an unqualified interpreter.
    from http_runtime_guard import require_patched_http_runtime
    require_patched_http_runtime()
    repo = os.environ["GITHUB_REPOSITORY"]
    run_id, name = receipt["run_id"], receipt["artifact_name"]
    request = Request(f'{os.environ["GITHUB_API_URL"]}/repos/{repo}/actions/runs/{run_id}/artifacts?name={name}',
                      headers={"Authorization": f'Bearer {os.environ["GH_TOKEN"]}',
                               "Accept": "application/vnd.github+json",
                               "X-GitHub-Api-Version": "2022-11-28"})
    for wait in (1, 2, 4, 8, 0):
        try:
            with urlopen(request, timeout=10) as response:
                candidates = json.load(response)
                if candidates.get('total_count') == 1 and len(candidates.get('artifacts', [])) == 1:
                    return candidates['artifacts'][0]
                if candidates.get('total_count') != 0 or not wait:
                    raise ValueError('expected exactly one named Pages artifact in this run')
                time.sleep(wait)
        except HTTPError as exc:
            if exc.code not in (404, 429, 502, 503) or not wait:
                raise
            time.sleep(wait)
    raise AssertionError("artifact metadata unavailable")


def parse_receipt(path):
    receipt = json.loads(path.read_text())
    if (receipt["commit"] != os.environ["GITHUB_SHA"] or receipt["run_id"] != os.environ["GITHUB_RUN_ID"]
            or not HEX.fullmatch(receipt["pages_tar_sha256"]) or receipt["protected_files"] < 2
            or not receipt["artifact_id"].isdigit()
            or not re.fullmatch(r"github-pages-[0-9a-f]{40}-[1-9][0-9]*", receipt["artifact_name"])
            or not receipt["artifact_name"].startswith(f'github-pages-{receipt["commit"]}-')):
        raise ValueError("Pages artifact receipt does not match release context")
    return receipt


def bind_metadata(receipt, meta):
    run = meta.get("workflow_run") or {}
    digest = meta.get("digest") or ""
    if (str(meta.get("id")) != receipt["artifact_id"] or meta.get("name") != receipt["artifact_name"]
            or str(run.get("id")) != receipt["run_id"] or run.get("head_sha") != receipt["commit"]
            or meta.get("expired") is not False or not digest.startswith("sha256:")
            or not HEX.fullmatch(digest.removeprefix("sha256:"))):
        raise ValueError("uploaded GitHub Actions artifact metadata does not match Pages receipt")
    return {**receipt, "actions_archive_digest": digest}


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("mode", choices=("record", "preflight"))
    cli.add_argument("receipt", type=Path)
    cli.add_argument("--site", type=Path)
    cli.add_argument("--tar", type=Path)
    args = cli.parse_args()
    if args.mode == "record":
        count, digest = compare_catalogue_in_tar(args.site, args.tar)
        receipt = {"commit": os.environ["GITHUB_SHA"], "run_id": os.environ["GITHUB_RUN_ID"],
                   "artifact_id": os.environ["PAGES_ARTIFACT_ID"], "artifact_name": os.environ["PAGES_ARTIFACT_NAME"],
                   "pages_tar_sha256": digest, "protected_files": count}
        args.receipt.write_text(json.dumps(receipt, sort_keys=True) + "\n")
        print("Protected rendered files match the native Pages tar:", count)
        print("Pages tar SHA-256:", digest)
    else:
        receipt = parse_receipt(args.receipt)
        if receipt["artifact_name"] != os.environ["EXPECTED_ARTIFACT_NAME"]:
            raise ValueError("deployment input differs from uploaded Pages artifact")
        attestation = bind_metadata(receipt, github_metadata(receipt))
        print(json.dumps(attestation, sort_keys=True))


if __name__ == "__main__":
    main()
