#!/usr/bin/env python3
"""Metadata read only for immutable prior candidate artifact. Exact patched runtime first."""
import argparse,hashlib,json,os,sys
from pathlib import Path
from urllib.request import Request,urlopen
COMMIT="4f4433659efa75ef853c48337513352d9791fb20"
RUN="52429864592"
ARTIFACT="18107260647"
MANIFEST="79bfeea144d9c16f29074be69975833e841215b4d18c7360cb50d7a5d6343e35"
ARCHIVE="b52ae55d30778d32e33dc9acf8e0f4092a5f8418efdc4d0281bed6c43111154c"
OUTER="ceeb81dc5f3f27257293f5cee271d5ee39cee3e7b679f68b8eff610f6312fa5b"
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
    assert str(run["id"])==RUN and run["head_sha"]==COMMIT and run["run_attempt"]==1 and run["status"]=="completed" and run["conclusion"]=="success"
    for jid in ("162186339685","162186340293","162189329077","162189329116","162198059519","162198923379","162199621025"):
        j=get("actions/jobs/"+jid);assert str(j["run_id"])==RUN and j["conclusion"]=="success"
    artifact=get("actions/artifacts/"+ARTIFACT)
    ctx={"commit":COMMIT,"run":RUN,"attempt":"1"}
    identity={"artifact_id":ARTIFACT,"artifact_digest":OUTER,"manifest_sha":MANIFEST,"archive_sha":ARCHIVE}
    qr.bind_metadata(ctx,identity,artifact)
    assert artifact["size_in_bytes"]==422533029
    with a.output.open("x",encoding="utf-8") as f:json.dump(artifact,f)
    print("PASS exact verified live baseline metadata; prospective overlay test only")
if __name__=="__main__":main()
