"""Synthetic integrity controls for the immutable release qualification."""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

import qualified_release as release

CTX = {"commit": "a"*40, "run": "12345", "attempt": "1"}
IDENTITY = {"manifest_sha": "b"*64, "archive_sha": "c"*64,
            "artifact_id": "67890", "artifact_digest": "d"*64}

class ImmutableReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.site = self.root / "site"
        self.site.mkdir()
        (self.site / "nested").mkdir()
        (self.site / "empty").mkdir()
        (self.site / "index.html").write_bytes(b"abcd")
        (self.site / ".nojekyll").write_bytes(b"")
        (self.site / "nested" / "x.txt").write_bytes(b"original")
        self.manifest = {"version": 1, "context": CTX, "artifact": release.artifact_name(CTX),
                         **release.snapshot(self.site)}

    def tar(self, name, root="site", change=None):
        target = self.root / name
        with tarfile.open(target, "w:gz" if name.endswith(".gz") else "w:") as tar:
            member = tarfile.TarInfo(root)
            member.type = tarfile.DIRTYPE
            tar.addfile(member)
            for directory in self.manifest["dirs"]:
                if change == ("missing-dir", directory):
                    continue
                member = tarfile.TarInfo(root + "/" + directory)
                member.type = tarfile.DIRTYPE
                tar.addfile(member)
            for path in self.manifest["files"]:
                if change == ("missing", path):
                    continue
                content = (self.site / path).read_bytes()
                if change == ("changed", path):
                    content = b"DCBA"
                member = tarfile.TarInfo(root + "/" + path)
                member.size = len(content)
                tar.addfile(member, io.BytesIO(content))
                if change == ("duplicate", path):
                    tar.addfile(member, io.BytesIO(content))
            if change and change[0] in {"extra", "escape", "absolute", "link"}:
                member = tarfile.TarInfo(change[1])
                if change[0] == "link":
                    member.type = tarfile.SYMTYPE
                    member.linkname = "/etc/passwd"
                    tar.addfile(member)
                else:
                    member.size = 1
                    tar.addfile(member, io.BytesIO(b"!"))
        return target

    def test_exact_complete_restore_and_pages_tar(self):
        release.validate_manifest(self.manifest, CTX)
        archive = self.tar("archive.tar.gz")
        restored = self.root / "restored"
        release.compare_tar(archive, self.manifest, "site", restored)
        release.compare_site(restored, self.manifest)
        release.compare_tar(self.tar("pages.tar", "."), self.manifest, ".")

    def test_site_mutations_and_symlink_rejected(self):
        for mode in ("replace", "delete", "add", "dir"):
            with self.subTest(mode=mode):
                f = self.site / "index.html"
                if mode == "replace":
                    f.write_bytes(b"dcba")
                elif mode == "delete":
                    f.unlink()
                elif mode == "add":
                    (self.site / "extra").write_bytes(b"x")
                else:
                    (self.site / "other-dir").mkdir()
                with self.assertRaises(ValueError):
                    release.compare_site(self.site, self.manifest)
                f.write_bytes(b"abcd")
                if (self.site / "extra").exists():
                    (self.site / "extra").unlink()
                if (self.site / "other-dir").exists():
                    (self.site / "other-dir").rmdir()
        (self.site / "link").symlink_to(self.site / "index.html")
        with self.assertRaises(ValueError):
            release.snapshot(self.site)

    def test_tar_missing_extra_duplicate_modified_traversal_and_symlinks_rejected(self):
        for index, change in enumerate((
            ("missing","index.html"), ("changed","index.html"), ("duplicate","index.html"),
            ("extra","site/extra.txt"), ("escape","site/../escape"), ("absolute","/outside"),
            ("link","site/link"), ("missing-dir","empty"),
        )):
            with self.subTest(change=change):
                archive = self.tar(f"bad-{index}.tar.gz", change=change)
                with self.assertRaises(ValueError):
                    release.compare_tar(archive, self.manifest, "site")
        for index, change in enumerate((
            ("missing","index.html"), ("changed","index.html"), ("duplicate","index.html"),
            ("extra","./extra.txt"), ("escape","./../escape"), ("link","./link"),
        )):
            with self.subTest(pages=change):
                with self.assertRaises(ValueError):
                    release.compare_tar(self.tar(f"pages-bad-{index}.tar", ".", change), self.manifest, ".")

    def test_manifest_digest_context_and_archive_digest_negative(self):
        p = self.root / "manifest.json"
        release.dump(p, self.manifest)
        sha = release.digest_file(p)
        self.assertEqual(release.read_manifest(p, CTX, sha), self.manifest)
        with self.assertRaises(ValueError):
            release.read_manifest(p, CTX, "0"*64)
        with self.assertRaises(ValueError):
            release.read_manifest(p, {**CTX, "commit":"f"*40}, sha)
        with self.assertRaises(ValueError):
            release.validate_manifest({**self.manifest, "artifact":"wrong"}, CTX)
        archive = self.tar("archive.tar.gz")
        archive_sha = release.digest_file(archive)
        release.check_archive(archive, archive_sha)
        with archive.open("ab") as stream:
            stream.write(b"tampered")
        with self.assertRaises(ValueError):
            release.check_archive(archive, archive_sha)

    def test_artifact_metadata_identity_and_expiration_negative(self):
        meta = {"id": 67890, "name": release.artifact_name(CTX), "digest": "sha256:"+"d"*64,
                "expired": False, "workflow_run": {"id": 12345, "head_sha": "a"*40}}
        release.bind_metadata(CTX, IDENTITY, meta)
        for delta in ({"id":1}, {"name":"wrong"}, {"digest":"sha256:"+"0"*64}, {"expired": True},
                      {"workflow_run":{"id":1,"head_sha":"a"*40}}, {"workflow_run":{"id":12345,"head_sha":"b"*40}}):
            with self.subTest(delta=delta), self.assertRaises(ValueError):
                release.bind_metadata(CTX, IDENTITY, {**meta, **delta})

    def test_exact_78_command_inventory_and_disjoint_receipts(self):
        self.assertEqual(len(release.COMMANDS), 78)
        self.assertEqual(len(set(release.COMMANDS)), 78)
        self.assertEqual(release.command_ids("a"), list(range(1,16)))
        self.assertEqual(release.command_ids("b"), list(range(16,50)))
        self.assertEqual(release.command_ids("c"), list(range(50,79)))
        self.assertEqual(release.command_ids("a") + release.command_ids("b") + release.command_ids("c"), list(range(1,79)))
        self.assertEqual(release.inventory_digest(), "3b6a2566bd444095f6dedb5a5bc3bc5cd4957a6fbd9ab0136c2dc1aad56963a0")
        a, b, c = (release.shard_receipt(s, CTX, IDENTITY) for s in ("a","b","c"))
        receipts = (a,b,c)
        validate = lambda values: release.validate_receipts(*(release.canonical(v) for v in values), CTX, IDENTITY)
        validate(receipts)
        # Every lane, not only the first, must bind its complete exact sequence to
        # the same artifact and commit/run/attempt. Foreign or duplicate lanes fail.
        for index, receipt in enumerate(receipts):
            for change in ({"ids":receipt["ids"][:-1]}, {"ids":receipt["ids"]+[receipt["ids"][0]]},
                           {"ids":receipt["ids"]+[receipts[(index+1)%3]["ids"][0]]},
                           {"ids":list(reversed(receipt["ids"]))}, {"shard":receipts[(index+1)%3]["shard"]},
                           {"artifact":{**IDENTITY,"artifact_id":"1"}}, {"artifact":{**IDENTITY,"artifact_digest":"0"*64}},
                           {"artifact":{**IDENTITY,"manifest_sha":"0"*64}}, {"artifact":{**IDENTITY,"archive_sha":"0"*64}},
                           {"context":{**CTX,"attempt":"2"}}, {"context":{**CTX,"run":"99999"}},
                           {"context":{**CTX,"commit":"f"*40}}, {"inventory_sha":"0"*64}):
                changed = list(receipts)
                changed[index] = {**receipt,**change}
                with self.subTest(shard=receipt["shard"],change=change), self.assertRaises(ValueError):
                    validate(changed)
            changed = list(receipts)
            changed[index] = receipts[(index+1)%3]
            with self.assertRaises(ValueError):
                validate(changed)
            changed[index] = None
            with self.assertRaises(ValueError):
                validate(changed)
        # Historic two-lane receipts (both old production and held proposal)
        # cannot authorize a new three-lane package, even with a valid C receipt.
        for split in (39,22,27):
            with self.subTest(split=split), self.assertRaises(ValueError):
                validate(({**a,"ids":list(range(1,split+1))},{**b,"ids":list(range(split+1,79))},c))
        with self.assertRaises(TypeError):
            release.validate_receipts(release.canonical(a), release.canonical(b), CTX, IDENTITY)

    def test_runner_strict_commands_exact_and_failure_no_receipt(self):
        for shard in ("a","b","c"):
            receipt = self.root / ("receipt-"+shard)
            with patch.object(release.subprocess, "run") as mocked, contextlib.redirect_stdout(io.StringIO()):
                release.run_tests(shard, receipt)
            self.assertEqual([call.args[0][-1] for call in mocked.call_args_list],
                             [release.COMMANDS[n-1] for n in release.command_ids(shard)])
            self.assertTrue(all(call.kwargs == {"check":True} for call in mocked.call_args_list))
            self.assertEqual(json.loads(receipt.read_text()), {"shard":shard,"ids":release.command_ids(shard),"inventory_sha":release.inventory_digest()})
        for shard in ("a","b","c"):
            bad = self.root / ("failed-shard-"+shard)
            with patch.object(release.subprocess, "run", side_effect=release.subprocess.CalledProcessError(1,"test")), contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(release.subprocess.CalledProcessError):
                    release.run_tests(shard, bad)
            self.assertFalse(bad.exists())

if __name__ == "__main__":
    unittest.main()
