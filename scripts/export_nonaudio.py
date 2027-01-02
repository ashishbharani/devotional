"""Derive an optional non-audio staging export from an already-qualified Pages tree.

This is not a release gate or an audio verification. The normal package job has
already checked the immutable complete output; this export does not open audio
files, alter that output, or create an audio placeholder.
"""
import argparse
import gzip
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import stat
import tarfile
import tempfile
import unicodedata

from qualified_release import context, expected_from_env, read_manifest, require

ASSET_CAP = 25 * 1024 * 1024
MAX_RAW_JSON = 32 * 1024 * 1024
MAX_EXPORT_BYTES = 480_000_000
BLOCKED_AUDIO = frozenset({
    "assets/reader-audio/gita-chapter-1-hebbar.mp3",
    "assets/reader-audio/gita-chapter-1-hebbar-low-data.mp3",
    "assets/reader-audio/pronunciation/dental-ta.mp3",
    "assets/reader-audio/pronunciation/dental-tha.mp3",
    "assets/reader-audio/pronunciation/ganesha.mp3",
    "assets/reader-audio/pronunciation/palatal-sha.mp3",
    "assets/reader-audio/pronunciation/retroflex-sha.mp3",
    "assets/reader-audio/pronunciation/retroflex-ta.mp3",
    "assets/reader-audio/pronunciation/retroflex-tha.mp3",
    "assets/reader-audio/susrota/isha-verse-3.mp3",
    "assets/reader-audio/susrota/bhagavata-sample.mp3",
    "assets/reader-audio/gita-verse/ch2-48.mp3",
    "assets/reader-audio/gita-verse/ch2-49.mp3",
    "assets/reader-audio/gita-verse/ch2-50.mp3",
    "assets/temple-audio/kerala-chenda-vis-m-excerpt.mp3",
})
# Only these exact owner-approved, independently inspected video-only assets
# may enter the non-audio export. Any replacement needs a new review and pin.
VERIFIED_SILENT_VIDEO = {
    "assets/living-light/bell-film.mp4": {
        "size": 568683,
        "sha256": "0fd746499e25c8c10e50d8a2680ea4ff83a482e82f48fd52e50c15498e571439",
    },
    "assets/living-light/bell-film.webm": {
        "size": 272197,
        "sha256": "b3cc45611d40a9ca807c27158ef6f26ae784ebfefbfa20322a43d6b8b9a056aa",
    },
}
MEDIA_SUFFIXES = frozenset({
    ".mp3", ".wav", ".wave", ".ogg", ".oga", ".opus", ".m4a", ".flac", ".aac",
    ".aif", ".aiff", ".alac", ".wma", ".amr", ".mid", ".midi", ".mka", ".caf",
    ".mp4", ".m4v", ".webm", ".mov", ".avi", ".mkv", ".mpeg", ".mpg",
    ".m3u", ".m3u8", ".pls", ".mpd", ".aifc", ".au", ".ra", ".rm",
})
ARCHIVE_SUFFIXES = frozenset({
    ".gz", ".zip", ".tar", ".tgz", ".bz2", ".xz", ".7z", ".rar", ".zst",
})
KNOWN_ARCHIVES = frozenset({
    "sitemap.xml.gz",
    "assets/ephemeris/vendor/swiss-0.2.2/source-v0.2.2.tar.gz",
})
HOST_CONTROLS = frozenset({"_headers", "_redirects", "_worker.js", "functions", ".wrangler"})
OVERSIZE = "assets/reader-books/mahabharata.json"
GZIP_NAME = "mahabharata.transport.json.gz"


def digest_stream(source):
    digest = hashlib.sha256()
    size = 0
    while chunk := source.read(1024 * 1024):
        digest.update(chunk)
        size += len(chunk)
    return {"size": size, "sha256": digest.hexdigest()}


def digest_file(path):
    with path.open("rb") as source:
        return digest_stream(source)


def safe_public_paths(paths):
    normalized = set()
    for name in paths:
        parts = PurePosixPath(name).parts
        require(not any(part.startswith(".") or part.casefold() in HOST_CONTROLS
                        for part in parts), "Hidden or hosting-control path in export: " + name)
        key = unicodedata.normalize("NFC", name).casefold()
        require(key not in normalized, "Case/NFC collision in export: " + name)
        normalized.add(key)


def require_verified_non_audio_media(name, info):
    suffixes = set(part.casefold() for part in PurePosixPath(name).suffixes)
    if suffixes & MEDIA_SUFFIXES:
        require(name in VERIFIED_SILENT_VIDEO and info == VERIFIED_SILENT_VIDEO[name],
                "Unexpected/unverified media-like path; hold export: " + name)


def selection(manifest):
    files, dirs = manifest["files"], manifest["dirs"]
    safe_public_paths(list(files) + dirs)
    require(BLOCKED_AUDIO <= files.keys(), "Expected audio inventory changed; hold export")
    present_video = VERIFIED_SILENT_VIDEO.keys() & files.keys()
    require(not present_video or present_video == VERIFIED_SILENT_VIDEO.keys(),
            "Reviewed silent video pair is incomplete; hold export")
    for name in files:
        suffixes = set(part.casefold() for part in PurePosixPath(name).suffixes)
        if name not in BLOCKED_AUDIO:
            require_verified_non_audio_media(name, files[name])
        if suffixes & ARCHIVE_SUFFIXES:
            require(name in KNOWN_ARCHIVES, "Unexpected compressed archive; hold export: " + name)
    included = {name: info for name, info in files.items() if name not in BLOCKED_AUDIO}
    require(len(included) == len(files) - len(BLOCKED_AUDIO) > 0,
            "Non-audio selection count mismatch")
    large = {name for name, info in included.items() if info["size"] > ASSET_CAP}
    require(large <= {OVERSIZE}, "Unexpected oversized non-audio path; hold export")
    require(not large or included[OVERSIZE]["size"] <= MAX_RAW_JSON,
            "Oversized JSON exceeds bounded transport preparation")
    require(len(included) + 4 <= 20_000, "Non-audio paths exceed free static-file capacity")
    return included, large


def check_metadata_inventory(root, manifest):
    """Compare names/types/sizes only, including excluded media; never open them."""
    observed, dirs = {}, []
    for target in sorted(root.rglob("*")):
        name = target.relative_to(root).as_posix()
        info = target.lstat()
        if stat.S_ISDIR(info.st_mode):
            dirs.append(name)
        elif stat.S_ISREG(info.st_mode):
            observed[name] = info.st_size
        else:
            raise ValueError("Unsupported output entry: " + name)
    require(observed == {name: v["size"] for name, v in manifest["files"].items()}
            and sorted(dirs) == manifest["dirs"], "Qualified path/type/size inventory changed")


class HashReader:
    def __init__(self, source):
        self.source = source
        self.digest = hashlib.sha256()
        self.size = 0

    def read(self, n=-1):
        chunk = self.source.read(n)
        self.digest.update(chunk)
        self.size += len(chunk)
        return chunk

    def result(self):
        return {"size": self.size, "sha256": self.digest.hexdigest()}


def tar_info(name, size=0, directory=False):
    info = tarfile.TarInfo(name)
    info.type = tarfile.DIRTYPE if directory else tarfile.REGTYPE
    info.mode = 0o755 if directory else 0o644
    info.size = 0 if directory else size
    info.mtime = info.uid = info.gid = 0
    info.uname = info.gname = ""
    return info


def deterministic_gzip(raw):
    output = io.BytesIO()
    with gzip.GzipFile(filename="", fileobj=output, mode="wb", mtime=0, compresslevel=9) as gz:
        gz.write(raw)
    data = output.getvalue()
    require(len(data) <= ASSET_CAP and gzip.decompress(data) == raw,
            "Compressed transport exceeds file cap or is not lossless")
    return data


def write_archive(destination, dirs, included, large, open_source):
    mapping, sidecar = {}, None
    with gzip.GzipFile(filename="", fileobj=destination, mode="wb", mtime=0, compresslevel=6) as gz:
        with tarfile.open(fileobj=gz, mode="w|", format=tarfile.PAX_FORMAT) as archive:
            archive.addfile(tar_info("site", directory=True))
            for name in sorted(dirs):
                archive.addfile(tar_info("site/" + name, directory=True))
            for name, wanted in sorted(included.items()):
                require(name not in BLOCKED_AUDIO, "Refuse to open excluded audio")
                require_verified_non_audio_media(name, wanted)
                with open_source(name) as source:
                    if name in large:
                        raw = source.read(MAX_RAW_JSON + 1)
                        require(len(raw) == wanted["size"] and
                                hashlib.sha256(raw).hexdigest() == wanted["sha256"],
                                "Oversized raw source differs: " + name)
                        sidecar = deterministic_gzip(raw)
                        mapping[name] = {
                            "logical": "/devotional/" + name,
                            "raw": wanted,
                            "sidecar": GZIP_NAME,
                            "storage_route": "/devotional/__dhc_transport__/mahabharata.json.gz",
                            "mime": "application/json",
                            "content_encoding": "gzip",
                            "gzip": {"size": len(sidecar), "sha256": hashlib.sha256(sidecar).hexdigest()},
                        }
                        archive.addfile(tar_info("site/" + name, wanted["size"]), io.BytesIO(raw))
                    else:
                        hashed = HashReader(source)
                        archive.addfile(tar_info("site/" + name, wanted["size"]), hashed)
                        require(hashed.result() == wanted, "Export source bytes differ: " + name)
                        require(source.read(1) == b"", "Export source has extra bytes: " + name)
    return mapping, sidecar


def verify_archive(source, dirs, included):
    """Independently re-read only the derived non-audio archive."""
    expected_dirs = {"site", *("site/" + name for name in dirs)}
    observed_dirs, observed_files = set(), set()
    with tarfile.open(fileobj=source, mode="r|gz") as archive:
        for member in archive:
            name = member.name
            if member.isdir():
                require(name in expected_dirs and name not in observed_dirs,
                        "Unexpected/duplicate export directory: " + name)
                observed_dirs.add(name)
                continue
            require(member.isreg() and name.startswith("site/"), "Unsafe export tar member")
            path = name[len("site/"):]
            require(path in included and path not in observed_files and path not in BLOCKED_AUDIO,
                    "Unexpected/duplicate export file: " + path)
            require_verified_non_audio_media(path, included[path])
            require(member.size == included[path]["size"], "Export tar member size differs: " + path)
            with archive.extractfile(member) as payload:
                require(digest_stream(payload) == included[path], "Export tar member bytes differ: " + path)
            observed_files.add(path)
    require(observed_dirs == expected_dirs and observed_files == set(included),
            "Independent non-audio tar inventory differs")
    return len(observed_files)


def package(root, manifest_path, output, ctx, identity):
    require(not root.is_symlink(), "Qualified site root cannot be a symlink")
    root = root.resolve(strict=True)
    require(root.is_dir() and not output.exists(), "Export root/output must be existing/fresh")
    output = output.resolve()
    require(output != root and root not in output.parents and output not in root.parents,
            "Export output must remain separate from qualified site")
    source_manifest = manifest_path.resolve(strict=True)
    require(output != source_manifest and output not in source_manifest.parents,
            "Export output must remain separate from original manifest")
    manifest = read_manifest(source_manifest, ctx, identity["manifest_sha"])
    included, large = selection(manifest)
    check_metadata_inventory(root, manifest)
    def open_source(name):
        require(name in included and name not in BLOCKED_AUDIO, "Refuse excluded source")
        path = root / name
        require(path.resolve(strict=True) == path and stat.S_ISREG(path.lstat().st_mode),
                "Export source is not an exact regular path: " + name)
        handle = os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW), "rb")
        try:
            info = os.fstat(handle.fileno())
            require(stat.S_ISREG(info.st_mode) and info.st_size == included[name]["size"],
                    "Export source metadata changed: " + name)
        except Exception:
            handle.close()
            raise
        return handle
    with tempfile.TemporaryDirectory(prefix="nonaudio-", dir=output.parent) as temp:
        work = Path(temp)
        archive_path = work / "nonaudio-site.tar.gz"
        with archive_path.open("wb") as destination:
            mapping, sidecar = write_archive(destination, manifest["dirs"], included, large, open_source)
        with archive_path.open("rb") as source:
            count = verify_archive(source, manifest["dirs"], included)
        if sidecar is not None:
            (work / GZIP_NAME).write_bytes(sidecar)
            require(digest_file(work / GZIP_NAME) == mapping[OVERSIZE]["gzip"],
                    "Stored gzip sidecar digest differs")
        original = source_manifest.read_bytes()
        require(hashlib.sha256(original).hexdigest() == identity["manifest_sha"],
                "Original signed manifest changed")
        (work / "source-manifest.json").write_bytes(original)
        receipt = {
            "version": 1, "context": ctx, "source_artifact": identity,
            "source_manifest_sha256": identity["manifest_sha"],
            "source_file_count": len(manifest["files"]), "verified_nonaudio_count": count,
            "files": included, "dirs": manifest["dirs"],
            "excluded_audio_metadata": {name: manifest["files"][name] for name in sorted(BLOCKED_AUDIO)},
            "transport": mapping,
            "archive": {"name": archive_path.name, **digest_file(archive_path)},
            "notice": "Non-audio-only export of already-qualified public bytes; no audio parity or availability claim.",
        }
        (work / "nonaudio-receipt.json").write_text(
            json.dumps(receipt, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n",
            encoding="utf-8")
        total = sum(p.stat().st_size for p in work.iterdir())
        require(total <= MAX_EXPORT_BYTES, "Export exceeds one bounded short-retention artifact")
        os.replace(work, output)
    print("Verified non-audio archive: ", count, "files;",
          len(BLOCKED_AUDIO), "audio paths omitted; source manifest",
          identity["manifest_sha"], "; export bytes", total)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    package(args.site, args.manifest, args.output, context(), expected_from_env())
