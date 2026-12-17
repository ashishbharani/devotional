"""Positive/negative fixtures for exact local tar and native artifact metadata."""
from io import BytesIO
from pathlib import Path
import tarfile
from tempfile import TemporaryDirectory
import unittest

from pages_catalogue_provenance import bind_metadata, compare_catalogue_in_tar


class ProvenanceTest(unittest.TestCase):
    def test_archive(self):
        with TemporaryDirectory() as tmp:
            site = Path(tmp) / "site"
            pairs = {"categories/x/index.html": b"protected work",
                     "assets/works-index.json": b"protected index"}
            for name, body in pairs.items():
                (site / name).parent.mkdir(parents=True, exist_ok=True)
                (site / name).write_bytes(body)
            archive = Path(tmp) / "artifact.tar"
            def write(rows):
                with tarfile.open(archive, "w") as tar:
                    for name, data in rows:
                        member = tarfile.TarInfo("./" + name)
                        member.size = len(data)
                        tar.addfile(member, BytesIO(data))
            write(pairs.items())
            self.assertEqual(compare_catalogue_in_tar(site, archive)[0], 2)
            write([*pairs.items(), ("assets/works-index.json", b"another row")])
            with self.assertRaisesRegex(ValueError, "ambiguous"):
                compare_catalogue_in_tar(site, archive)
            write([("categories/x/index.html", b"changed"), ("assets/works-index.json", b"protected index")])
            with self.assertRaisesRegex(ValueError, "differs"):
                compare_catalogue_in_tar(site, archive)
            write([("assets/works-index.json", b"protected index")])
            with self.assertRaisesRegex(ValueError, "missing"):
                compare_catalogue_in_tar(site, archive)

    def test_metadata_keeps_outer_and_inner_distinct(self):
        receipt = {"artifact_id": "12", "artifact_name": "package",
                   "run_id": "34", "commit": "a" * 40, "pages_tar_sha256": "c" * 64}
        metadata = {"id": 12, "name": "package", "expired": False, "digest": "sha256:" + "d" * 64,
                    "workflow_run": {"id": 34, "head_sha": "a" * 40}}
        evidence = bind_metadata(receipt, metadata)
        self.assertEqual(evidence["pages_tar_sha256"], "c" * 64)
        self.assertEqual(evidence["actions_archive_digest"], "sha256:" + "d" * 64)
        for wrong in ({"id": 13}, {"expired": True}, {"digest": ""},
                      {"workflow_run": {"id": 35, "head_sha": "a" * 40}},
                      {"workflow_run": {"id": 34, "head_sha": "b" * 40}}):
            with self.assertRaises(ValueError):
                bind_metadata(receipt, {**metadata, **wrong})


if __name__ == "__main__":
    unittest.main()
