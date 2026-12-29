#!/usr/bin/env python3
"""Metadata read only for immutable prior candidate artifact. Exact patched runtime first."""
import argparse,hashlib,json,os,sys
from pathlib import Path
from urllib.request import Request,urlopen
COMMIT="9afdba6c7d36ec2c43959c73030c88342a377c8c"
RUN="52484057255"
ARTIFACT="18130963958"
MANIFEST="02a1de7eba34294ad33d9aacf21163867b8ef5b0cc8811698b836645bd7ce0f9"
ARCHIVE="327bf739a6d73fbd86b929859fa93c2fdbf738d6d0f32e01adf5625a4fd05d2a"
OUTER="ee743fc7dd7086cc13e93b06df648bbf505a6634a9ead3cdc984cce3b14decc7"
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
    assert str(run["id"])==RUN and run["head_sha"]==COMMIT and run["run_attempt"]==2 and run["status"]=="completed" and run["conclusion"]=="success"
    for jid in ("162382125592","162382128015","162384929253","162384929301","162400370393","162401820277","162402482901"):
        j=get("actions/jobs/"+jid);assert str(j["run_id"])==RUN and j["run_attempt"]==2 and j["head_sha"]==COMMIT and j["conclusion"]=="success"
    artifact=get("actions/artifacts/"+ARTIFACT)
    ctx={"commit":COMMIT,"run":RUN,"attempt":"2"}
    identity={"artifact_id":ARTIFACT,"artifact_digest":OUTER,"manifest_sha":MANIFEST,"archive_sha":ARCHIVE}
    qr.bind_metadata(ctx,identity,artifact)
    assert artifact["size_in_bytes"]==422528464
    with a.output.open("x",encoding="utf-8") as f:json.dump(artifact,f)
    print("PASS exact verified live baseline metadata; strict no-publish candidate comparison")
if __name__=="__main__":main()
