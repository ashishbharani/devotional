#!/usr/bin/env python3
"""Byte-reconstruct exact already-built candidate from verified live baseline.
No source build, provider, media extraction or executable change. Fail closed
unless complete reconstructed inventory hash equals actual full strict result.
"""
import argparse,hashlib,json,shutil
from pathlib import Path
from csp_attr_static import OLD,NEW,EXEMPT,MEDIA,STAMP,VERSION,audit,digest,once
EXPECTED="09d473d85dc0d7b307436bb31c58238119d2c339d00bba0defa499867dcbaaa3"
OLD_VERSION=b"5aedfabe45d9"
NEW_VERSION=b"aab9277014b6"
COMMIT="274acb6b512ad096f2a2e7b79af7f927e211d2e8"
def main():
    p=argparse.ArgumentParser();p.add_argument("mode",choices=("restore","verify"));p.add_argument("baseline",type=Path);p.add_argument("manifest",type=Path);p.add_argument("candidate",type=Path);p.add_argument("inventory",type=Path);a=p.parse_args()
    assert digest(a.manifest)=="50fc0a1815ebf38a54b68719de51aca17bcc2341a11c79c4c03d95f6c4ebe660"
    manifest=json.loads(a.manifest.read_bytes())
    assert manifest["context"]=={"commit":COMMIT,"run":"52564902785","attempt":"1"}
    files,dirs=manifest["files"],manifest["dirs"]
    assert len(files)==9102 and len(dirs)==7124
    if a.mode=="restore":
        assert not a.candidate.exists() and not a.inventory.exists()
        a.candidate.mkdir()
        for rel in dirs:(a.candidate/rel).mkdir(parents=True,exist_ok=True)
    else:
        assert digest(a.inventory)==EXPECTED
    actual={};changed=stamps=skipped=0;families={}
    for rel,entry in sorted(files.items()):
        old=a.baseline/rel;new=a.candidate/rel
        assert new.resolve().is_relative_to(a.candidate.resolve())
        if MEDIA.search(rel):
            assert not old.exists() and not new.exists(),rel
            actual[rel]=entry["sha256"];skipped+=1;continue
        assert old.is_file() and digest(old)==entry["sha256"] and old.stat().st_size==entry["size"],rel
        raw=old.read_bytes();out=raw
        if rel=="sw.js":
            assert VERSION.findall(raw)==[OLD_VERSION]
            out=once(raw,b'const VERSION = "'+OLD_VERSION+b'";',b'const VERSION = "'+NEW_VERSION+b'";',rel)
        elif rel.endswith(".html"):
            before=audit(raw)
            assert not before.events and not before.urls and not before.early,rel
            if rel not in EXEMPT:
                assert before.policies==[(OLD.decode(),True)],(rel,before.policies)
                out=once(raw,OLD,NEW,rel);changed+=1
                if STAMP.search(out):
                    old_stamp=b'<meta name="hdc-reader-release" content="'+OLD_VERSION+b'">'
                    new_stamp=b'<meta name="hdc-reader-release" content="'+NEW_VERSION+b'">'
                    assert STAMP.findall(out)==[old_stamp],rel
                    out=once(out,old_stamp,new_stamp,rel);stamps+=1
                family="home" if rel=="index.html" else "material"
                after=audit(out)
                assert after.policies==[(NEW.decode(),True)] and not after.events and not after.urls and not after.early,rel
                assert after.exec==before.exec and after.inert==before.inert,rel
            else:
                family=rel
                assert len(before.policies)==1
            families[family]=families.get(family,0)+1
        if a.mode=="restore":
            with new.open("xb") as fp:fp.write(out)
        assert new.is_file() and new.stat().st_size==len(out)
        actual[rel]=digest(new)
        assert actual[rel]==hashlib.sha256(out).hexdigest(),rel
    assert changed==7055 and stamps==3428 and skipped==62
    assert families=={"home":1,"material":7054,"full-site-tools.html":1,"assets/scripture-companion/recitation-studio.html":1}
    assert {x.relative_to(a.candidate).as_posix() for x in a.candidate.rglob("*") if x.is_file()}=={x for x in files if not MEDIA.search(x)}
    assert sorted(x.relative_to(a.candidate).as_posix() for x in a.candidate.rglob("*") if x.is_dir())==dirs
    encoded=(json.dumps({"commit":COMMIT,"files":actual},sort_keys=True,separators=(",",":"))+"\n").encode()
    assert hashlib.sha256(encoded).hexdigest()==EXPECTED,"actual prior strict candidate inventory mismatch; no browser execution authorized"
    if a.mode=="restore":
        with a.inventory.open("xb") as fp:fp.write(encoded)
    else:assert a.inventory.read_bytes()==encoded
    print(json.dumps({"mode":a.mode,"exactPriorStrictRun":52573412592,"candidateInventorySHA":EXPECTED,"allFiles":len(files),"dirs":len(dirs),"restoredNonmedia":len(files)-skipped,"skippedMediaByPriorDigest":skipped,"changedMeta":changed,"changedReaderStamp":stamps,"swVersion":NEW_VERSION.decode()}))
if __name__=="__main__":main()
