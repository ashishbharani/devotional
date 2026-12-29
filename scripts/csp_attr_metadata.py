#!/usr/bin/env python3
"""Metadata read only for immutable prior candidate artifact. Exact patched runtime first."""
import argparse,hashlib,json,os,sys
from pathlib import Path
from urllib.request import Request,build_opener,HTTPRedirectHandler
from urllib.error import HTTPError
COMMIT="274acb6b512ad096f2a2e7b79af7f927e211d2e8"
RUN="52564902785"
ARTIFACT="18161564579"
MANIFEST="50fc0a1815ebf38a54b68719de51aca17bcc2341a11c79c4c03d95f6c4ebe660"
ARCHIVE="4834aea1d9bccc183178a0f6a259592dd41e8c80b904e93e9473d93bba778deb"
OUTER="7feb026dfaf1aff244e4c1ab137b5da4a5c8c50d9c9aedc5bdd1cccc6fe1314d"
PREFIX="https://api.github.com/repos/ashishbharani/devotional/"
class RefuseRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise HTTPError(req.full_url,code,"Unexpected metadata redirect",headers,fp)

def blob(path):
    b=path.read_bytes();return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def main():
    p=argparse.ArgumentParser();p.add_argument("source",type=Path);p.add_argument("output",type=Path);a=p.parse_args()
    assert sys.implementation.name=="cpython" and sys.version_info[:3]==(3,14,11) and sys.version_info.releaselevel=="final"
    scripts=a.source.resolve()/"scripts"
    assert blob(scripts/"qualified_release.py")=="6858d6e4d70b88361c5910e75cc8598e43e65c3e"
    assert blob(scripts/"http_runtime_guard.py")=="f45404a6e33a8c0d6a59402b5ee4ea6f7a0ecc94"
    sys.path.insert(0,str(scripts))
    from http_runtime_guard import require_patched_http_runtime
    import qualified_release as qr
    require_patched_http_runtime()
    assert qr.inventory_digest()=="3b6a2566bd444095f6dedb5a5bc3bc5cd4957a6fbd9ab0136c2dc1aad56963a0"
    assert os.environ.get("GITHUB_REPOSITORY")=="ashishbharani/devotional" and os.environ.get("GH_TOKEN")
    opener=build_opener(RefuseRedirect())
    def get(path):
        require_patched_http_runtime()
        original=PREFIX+path
        request=Request(original,headers={"Authorization":"Bearer "+os.environ["GH_TOKEN"],"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"})
        with opener.open(request,timeout=20) as response:
            assert response.status==200 and response.geturl()==original
            return json.load(response)
    run=get("actions/runs/"+RUN)
    assert str(run["id"])==RUN and run["head_sha"]==COMMIT and run["run_attempt"]==1 and run["status"]=="completed" and run["conclusion"]=="success" and run["workflow_id"]==370866711
    for jid in ("162641456862","162641457454","162644280706","162644279802","162644279599","162655828673","162657249459","162658214988"):
        j=get("actions/jobs/"+jid);assert str(j["run_id"])==RUN and j["run_attempt"]==1 and j["conclusion"]=="success"
    prior=get("actions/runs/52573412592")
    assert prior["head_sha"]=="71b2b7b8a60d5b5e209b4656cbedadf9c4745433" and prior["run_attempt"]==1 and prior["status"]=="completed" and prior["conclusion"]=="failure"
    prior_job=get("actions/jobs/162671170701")
    assert prior_job["run_id"]==52573412592 and prior_job["conclusion"]=="failure"
    step={s["number"]:s["conclusion"] for s in prior_job["steps"]}
    assert all(step[i]=="success" for i in (11,12,13,15,16)) and step[14]=="failure"
    witness=get("actions/artifacts/18170381997")
    assert witness["id"]==18170381997 and witness["digest"]=="sha256:c64f40c44670fadc0050abdde633d6277f6599303580149ef29a899984ae3724" and witness["size_in_bytes"]==1325 and witness["workflow_run"]["id"]==52573412592
    replay=get("actions/runs/52584004583")
    assert replay["head_sha"]=="bcea7d4426bb6abb92d6303bfea95ddd26512355" and replay["run_attempt"]==1 and replay["status"]=="completed" and replay["conclusion"]=="failure"
    replay_job=get("actions/jobs/162708008418")
    assert replay_job["run_id"]==52584004583 and replay_job["conclusion"]=="failure"
    replay_steps={s["number"]:s["conclusion"] for s in replay_job["steps"]}
    assert all(replay_steps[i]=="success" for i in (7,10,12,13)) and replay_steps[11]=="failure"
    replay_witness=get("actions/artifacts/18172431860")
    assert replay_witness["id"]==18172431860 and replay_witness["digest"]=="sha256:1e341916514c9a159f69ed83f1bff3f4319c38c922ec6edb2560345043071c8d" and replay_witness["size_in_bytes"]==1941 and replay_witness["workflow_run"]["id"]==52584004583
    artifact=get("actions/artifacts/"+ARTIFACT)
    ctx={"commit":COMMIT,"run":RUN,"attempt":"1"}
    identity={"artifact_id":ARTIFACT,"artifact_digest":OUTER,"manifest_sha":MANIFEST,"archive_sha":ARCHIVE}
    qr.bind_metadata(ctx,identity,artifact)
    assert artifact["size_in_bytes"]==421569458
    with a.output.open("x",encoding="utf-8") as f:json.dump(artifact,f)
    print("PASS guarded exact verified-live pager baseline metadata; no new publication approval")
if __name__=="__main__":main()
