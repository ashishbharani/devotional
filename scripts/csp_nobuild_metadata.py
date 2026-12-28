#!/usr/bin/env python3
"""Metadata read only for immutable prior candidate artifact. Exact patched runtime first."""
import argparse,hashlib,json,os,sys
from pathlib import Path
from urllib.request import Request,urlopen
COMMIT="2eb3c025d63d39ab3bf4f72df19aa5035702f50d"
RUN="52369190616"
ARTIFACT="18079189920"
MANIFEST="fd751a89a4731593c6d4554f92a9411f8e5f024c9f55ca9c34dc6571c1814dbe"
ARCHIVE="d84931db98932fc0194b2b9ca8eef5a79372a36ef7cf7a4a905d503359ad2c05"
OUTER="76a71eca06d1c4c14ca361b8aede0a385f5f494345caaf7741ef236f3a4306cf"
PREFIX="https://api.github.com/repos/ashishbharani/devotional/"
def blob(path):
    b=path.read_bytes();return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def main():
    p=argparse.ArgumentParser();p.add_argument("source",type=Path);p.add_argument("output",type=Path);a=p.parse_args()
    assert sys.implementation.name=="cpython" and sys.version_info[:3]==(3,14,11) and sys.version_info.releaselevel=="final"
    scripts=a.source.resolve()/"scripts"
    assert blob(scripts/"qualified_release.py")=="a779eadb57eb1ab5c86c0e1bf29505d6fcccb00c"
    assert blob(scripts/"http_runtime_guard.py")=="f45404a6e33a8c0d6a59402b5ee4ea6f7a0ecc94"
    sys.path.insert(0,str(scripts))
    from http_runtime_guard import require_patched_http_runtime
    import qualified_release as qr
    require_patched_http_runtime()
    assert os.environ.get("GITHUB_REPOSITORY")=="ashishbharani/devotional" and os.environ.get("GH_TOKEN")
    def get(path):
        require_patched_http_runtime()
        request=Request(PREFIX+path,headers={"Authorization":"Bearer "+os.environ["GH_TOKEN"],"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"})
        with urlopen(request,timeout=20) as response:
            assert response.status==200 and response.geturl().startswith(PREFIX)
            return json.load(response)
    run=get("actions/runs/"+RUN)
    assert str(run["id"])==RUN and run["head_sha"]==COMMIT and run["run_attempt"]==1 and run["status"]=="completed" and run["conclusion"]=="failure"
    for jid in ("161980665967","161984762031","161984762050","161996470125"):
        j=get("actions/jobs/"+jid);assert str(j["run_id"])==RUN and j["conclusion"]=="success"
    verify=get("actions/jobs/161997851967");assert str(verify["run_id"])==RUN and verify["conclusion"]=="failure"
    steps={s["name"]:s.get("conclusion") for s in verify["steps"]}
    for n in ("Verify exact generated union and every prior protected route","Retain complete public boundaries and original links","Prove all generated output unchanged after actual focused tests"):
        assert steps[n]=="success",n
    assert steps["Actual seasonal movement, exact captions and protected masks across all approved profiles"]=="failure"
    assert steps["Actual standalone CSP allowed and blocked operations, original passages, no-JS, worker upgrade and offline"]=="skipped"
    artifact=get("actions/artifacts/"+ARTIFACT)
    ctx={"commit":COMMIT,"run":RUN,"attempt":"1"}
    identity={"artifact_id":ARTIFACT,"artifact_digest":OUTER,"manifest_sha":MANIFEST,"archive_sha":ARCHIVE}
    qr.bind_metadata(ctx,identity,artifact)
    assert artifact["size_in_bytes"]==421434816
    with a.output.open("x",encoding="utf-8") as f:json.dump(artifact,f)
    print("PASS guarded exact prior nonproduction artifact metadata and qualification limits; not live or release approved")
if __name__=="__main__":main()
