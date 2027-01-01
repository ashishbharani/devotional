"""Synthetic metadata and byte tests; no audio bodies or provider access."""
import gzip
import hashlib
import io
import tarfile
import unittest
from pathlib import PurePosixPath
from unittest.mock import patch

import export_nonaudio as m
from qualified_release import validate_manifest, artifact_name


def info(data):
    return {"size": len(data), "sha256": hashlib.sha256(data).hexdigest()}


CTX = {"commit": "a" * 40, "run": "1", "attempt": "1"}
RAW = b'{"value":"' + b'x' * 2048 + b'"}'
BODY = {"index.html": b"synthetic non-audio HTML", m.OVERSIZE: RAW}


def fixture():
    files = {name: info(data) for name, data in BODY.items()}
    # Excluded paths exist only as metadata in this fixture: no audio files.
    files.update({name: {"size": 123, "sha256": "a" * 64} for name in m.BLOCKED_AUDIO})
    dirs = sorted({str(parent) for name in files for parent in PurePosixPath(name).parents if str(parent) != "."})
    return validate_manifest({"version": 1, "context": CTX, "artifact": artifact_name(CTX),
                              "files": files, "dirs": dirs}, CTX)


class NonaudioExportTests(unittest.TestCase):
    def setUp(self):
        self.manifest = fixture()
        self.opens = []

    def open_source(self, name):
        self.opens.append(name)
        if name in m.BLOCKED_AUDIO:
            raise AssertionError("Audio body was requested")
        return io.BytesIO(BODY[name])

    def build(self):
        with patch.object(m, "ASSET_CAP", 128):
            included, large = m.selection(self.manifest)
            out = io.BytesIO()
            mapping, sidecar = m.write_archive(out, self.manifest["dirs"], included, large, self.open_source)
        return included, out.getvalue(), mapping, sidecar

    def test_exact_archive_and_deterministic_transport(self):
        included, archive, mapping, sidecar = self.build()
        self.assertEqual(set(included), set(BODY))
        self.assertEqual(set(self.opens), set(BODY))
        self.assertEqual(len(self.opens), len(BODY))
        self.assertEqual(m.verify_archive(io.BytesIO(archive), self.manifest["dirs"], included), len(BODY))
        self.assertEqual(gzip.decompress(sidecar), RAW)
        self.assertEqual(mapping[m.OVERSIZE]["gzip"], info(sidecar))
        self.assertEqual(mapping[m.OVERSIZE]["raw"], info(RAW))
        self.assertEqual(mapping[m.OVERSIZE]["logical"], "/devotional/" + m.OVERSIZE)
        self.assertEqual((archive, mapping, sidecar), self.build()[1:])
        with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
            self.assertEqual({x.name for x in tar if x.isreg()}, {"site/" + p for p in BODY})

    def test_unexpected_media_and_archive_refused_before_source_open(self):
        for name in ("assets/new.MP3", "assets/x.wav", "assets/x.mp3.gz",
                     "assets/x.midi", "assets/x.mp4", "assets/new.zip"):
            with self.subTest(name=name):
                manifest = fixture()
                manifest["files"][name] = info(b"metadata")
                with self.assertRaises(ValueError):
                    m.selection(manifest)
        self.assertEqual(self.opens, [])

    def test_exact_silent_video_metadata_only_allowlist(self):
        manifest = fixture()
        manifest["files"].update({p: dict(v) for p, v in m.VERIFIED_SILENT_VIDEO.items()})
        included, _ = m.selection(manifest)
        self.assertEqual(set(included), set(BODY) | set(m.VERIFIED_SILENT_VIDEO))
        for name, pinned in m.VERIFIED_SILENT_VIDEO.items():
            for changes in ({"sha256": "d" * 64}, {"size": pinned["size"] + 1}):
                with self.subTest(name=name, changes=changes):
                    manifest["files"][name] = {**pinned, **changes}
                    with self.assertRaises(ValueError):
                        m.selection(manifest)
                    manifest["files"][name] = dict(pinned)
            del manifest["files"][name]
            with self.assertRaises(ValueError):
                m.selection(manifest)
            manifest["files"][name] = dict(pinned)
        self.assertEqual(self.opens, [])

    def test_silent_video_archive_hash_and_no_media_bypass(self):
        synthetic = {name: b"synthetic inert video fixture " + bytes([i])
                     for i, name in enumerate(m.VERIFIED_SILENT_VIDEO)}
        pins = {name: info(data) for name, data in synthetic.items()}
        manifest = fixture()
        manifest["files"].update(pins)
        with patch.object(m, "VERIFIED_SILENT_VIDEO", pins):
            included, large = m.selection(manifest)
            def source(name):
                self.opens.append(name)
                return io.BytesIO(synthetic[name] if name in synthetic else BODY[name])
            out = io.BytesIO()
            m.write_archive(out, manifest["dirs"], included, large, source)
            self.assertEqual(m.verify_archive(io.BytesIO(out.getvalue()), manifest["dirs"], included), len(included))
            self.assertEqual(set(self.opens), set(BODY) | set(synthetic))
            name = next(iter(synthetic))
            tamper = {p: dict(v) for p, v in included.items()}
            tamper[name]["sha256"] = "b" * 64
            with self.assertRaises(ValueError):
                m.verify_archive(io.BytesIO(out.getvalue()), manifest["dirs"], tamper)
            with self.assertRaises(ValueError):
                m.write_archive(io.BytesIO(), manifest["dirs"], tamper, large, source)
            def corrupted(name):
                data = synthetic[name] if name in synthetic else BODY[name]
                return io.BytesIO(bytes([data[0] ^ 1]) + data[1:] if name in synthetic else data)
            with self.assertRaises(ValueError):
                m.write_archive(io.BytesIO(), manifest["dirs"], included, large, corrupted)

    def test_missing_expected_audio_metadata_refused(self):
        self.manifest["files"].pop(next(iter(m.BLOCKED_AUDIO)))
        with self.assertRaises(ValueError):
            m.selection(self.manifest)
        self.assertEqual(self.opens, [])

    def test_hidden_and_host_control_paths_refused(self):
        for name in ("assets/.private", "_headers", "assets/_worker.js"):
            with self.subTest(name=name):
                manifest = fixture()
                manifest["files"][name] = info(b"metadata")
                with self.assertRaises(ValueError):
                    m.selection(manifest)

    def test_case_unicode_collision_refused(self):
        for pair in (("assets/A.json", "assets/a.json"), ("assets/é.json", "assets/e\u0301.json")):
            with self.subTest(pair=pair):
                manifest = fixture()
                for name in pair:
                    manifest["files"][name] = info(b"metadata")
                with self.assertRaises(ValueError):
                    m.selection(manifest)

    def test_unknown_oversize_refused(self):
        self.manifest["files"]["unknown.json"] = {"size": m.ASSET_CAP + 1, "sha256": "a" * 64}
        with self.assertRaises(ValueError):
            m.selection(self.manifest)

    def test_exact_source_integrity_refuses_tamper_or_extra(self):
        for data in (b"synthetic non-audio HTMM", BODY["index.html"] + b"x"):
            with self.subTest(data=data), patch.object(m, "ASSET_CAP", 128):
                included, large = m.selection(self.manifest)
                def source(name):
                    return io.BytesIO(data if name == "index.html" else BODY[name])
                with self.assertRaises(ValueError):
                    m.write_archive(io.BytesIO(), self.manifest["dirs"], included, large, source)

    def test_archive_verifier_rejects_audio_or_tampered_manifest(self):
        included, archive, _, _ = self.build()
        altered = {p: dict(v) for p, v in included.items()}
        altered["index.html"]["sha256"] = "b" * 64
        with self.assertRaises(ValueError):
            m.verify_archive(io.BytesIO(archive), self.manifest["dirs"], altered)
        evil = io.BytesIO()
        with tarfile.open(fileobj=evil, mode="w:gz") as tar:
            name = next(iter(m.BLOCKED_AUDIO))
            # A metadata-only tar entry with size zero tests rejection, no audio body.
            tar.addfile(m.tar_info("site/" + name))
        with self.assertRaises(ValueError):
            m.verify_archive(io.BytesIO(evil.getvalue()), self.manifest["dirs"], included)


if __name__ == "__main__":
    unittest.main()
