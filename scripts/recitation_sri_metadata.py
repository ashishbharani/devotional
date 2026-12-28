#!/usr/bin/env python3
"""Metadata read only for immutable prior candidate artifact. Exact patched runtime first."""
import argparse,hashlib,json,os,sys
from pathlib import Path
from urllib.request import Request,urlopen
COMMIT="a64e93effaa020dd00125a8e97855604bc131fec"
RUN="52391931640"
ARTIFACT="18091306245"
MANIFEST="7c1d8bed6a39ed6e1559338e3d0b7459d5247f01fabdf443258f2a5e41fd1f4b"
ARCHIVE="756cdfcf4bfc96b96477a529d81ab91d5e4e7073931e2a860312fcb5cc3cd382"
OUTER="9643be16eeb8d385e2e11c957b59569a4472f3fe24d7308c33c83e6e05aa10a9"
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
    for jid in ("162058416623","162058417021","162061011186","162061011270","162073840089","162075511500","162076321389"):
        j=get("actions/jobs/"+jid);assert str(j["run_id"])==RUN and j["conclusion"]=="success"
    artifact=get("actions/artifacts/"+ARTIFACT)
    ctx={"commit":COMMIT,"run":RUN,"attempt":"1"}
    identity={"artifact_id":ARTIFACT,"artifact_digest":OUTER,"manifest_sha":MANIFEST,"archive_sha":ARCHIVE}
    qr.bind_metadata(ctx,identity,artifact)
    assert artifact["size_in_bytes"]==422392003
    with a.output.open("x",encoding="utf-8") as f:json.dump(artifact,f)
    print("PASS exact verified live baseline metadata; prospective overlay test only")
if __name__=="__main__":main()
