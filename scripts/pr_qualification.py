"""PR-only no-publish exact-profile benchmark; no production command is changed."""
from __future__ import annotations
import argparse, hashlib, json, os, subprocess, sys, time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import qualified_release as qr
from http_runtime_guard import require_patched_http_runtime

SOURCE_CHECK_PIN = "4765aa7f156084acd29e1862d10088a67951aa3b"
COMMANDS = tuple([
    "uv run mkdocs build --strict",
    "uv run python scripts/test_stylesheet_bundle.py",
    "uv run python scripts/test_growth_discovery.py",
    "uv run python scripts/test_growth_diagnostics.py",
    "python scripts/install_living_light.py site",
    "uv run python scripts/test_learning_paths_source.py . site",
    "node scripts/test_learning_paths_state.mjs .",
    "uv run python scripts/test_learning_paths_release_gate.py enabled",
    "node scripts/test_learning_paths_release_browser.mjs",
    "python scripts/check_internal_refs.py site",
    "python scripts/test_protected_catalogue_links.py",
    "node scripts/test_living_light_release.mjs",
    "node scripts/test_home_hero_scope_browser.mjs",
    "node scripts/test_panchang_hero_browser.mjs",
    "node scripts/test_tools_frame_browser.mjs",
    "node scripts/test_room_cohesion_browser.mjs",
    "node scripts/test_reader_hub_family_browser.mjs",
    "node scripts/test_direct_hub_orientation_browser.mjs",
    "node scripts/test_library_hero_browser.mjs",
    "node scripts/test_ephemeris_warmup_browser.mjs",
    "node scripts/test_post_audit_accessibility_browser.mjs",
    "node scripts/test_translation_labels_round2_browser.mjs",
    "node scripts/test_search_transport_browser.mjs",
    "node scripts/test_title_spelling_recovery_browser.mjs",
    "node scripts/test_compact_header_words_browser.mjs",
    "node scripts/test_compact_header_stability_browser.mjs",
    "node scripts/test_dynamic_translation_browser.mjs",
    "node scripts/test_favourites_links_browser.mjs",
    "node scripts/test_category_taxonomy_browser.mjs",
    "node scripts/test_round1_practice_browser.mjs",
    "uv run python scripts/test_deity_browse_markup.py",
    "node scripts/test_deity_browse_browser.mjs",
    "uv run python scripts/test_campus_related.py site",
    "node scripts/test_campus_related_browser.mjs",
    "node scripts/test_round1_parallel_browser.mjs",
    "uv run python scripts/test_reader_isha_historical.py",
    "node scripts/test_reader_isha_historical_browser.mjs",
    "node scripts/test_reader_listen_only.mjs",
    "node scripts/test_recording_shelf_browser.mjs",
    "node scripts/test_offline_shelf_browser.mjs",
    "node scripts/test_saved_shelf_browser.mjs",
    "node scripts/test_reader_repeat_passage.mjs",
    "node scripts/test_reader_recite_along.mjs",
    "node scripts/test_reader_sleep_timer.mjs",
    "node scripts/test_reader_first_line_browser.mjs",
    "node scripts/test_recent_finds.mjs",
    "node scripts/test_recent_finds_browser.mjs",
    "node scripts/test_online_darshan_browser.mjs",
    "node scripts/test_round3_install_help_browser.mjs",
    "node scripts/test_panchang_learning_browser.mjs",
    "node scripts/test_seasonal_practice_browser.mjs",
    "node scripts/test_reader_source_explorer_browser.mjs",
    "node scripts/test_reader_catalogue_discovery_browser.mjs",
    "node scripts/test_reader_panchang_operational_locale_browser.mjs",
    "node scripts/test_site_updates_filters_browser.mjs",
    "uv run python scripts/test_find_form_directory.py",
    "node scripts/test_find_browse_browser.mjs",
    "node scripts/test_calendar_export.mjs",
    "PANCHANG_CALENDAR_EXPORT_ONLY=1 node scripts/test_panchang_browser.mjs",
    "PANCHANG_FESTIVAL_LIST_ONLY=1 node scripts/test_panchang_browser.mjs",
    "node scripts/test_panchang_polar_browser.mjs",
    "node scripts/test_easy_mode_browser.mjs",
    "node scripts/test_living_editorial.mjs",
    "node scripts/test_living_nav_finish.mjs",
    "node scripts/test_public_share_kit.mjs",
    "node scripts/test_living_shell_continuity.mjs",
    "node scripts/test_material_search_loading_browser.mjs",
    "node scripts/test_reader_release_handoff_browser.mjs",
    "python scripts/check_living_shell_coverage.py site",
    "uv run python scripts/test_reader_additions.py enabled",
    "uv run python -m unittest discover -s scripts -p test_reader_authentic_recordings.py -v",
    "uv run python scripts/test_reader_level10_corpus.py",
    "uv run python scripts/test_reader_level50_corpus.py",
    "uv run python scripts/test_reader_telang_1882.py",
    "uv run python scripts/test_reader_maitri_1884.py",
    "uv run python scripts/test_reader_kena1879.py",
    "uv run python scripts/test_sapphire_icon_contract.py",
    "uv run python scripts/test_reader_iast.py",
    "uv run python scripts/test_reader_generation_reuse.py",
    "uv run python scripts/test_reader_mundaka1884.py",
    "uv run python scripts/test_reader_katha1884.py",
    "uv run python scripts/test_reader_prashna1884.py",
    "uv run python scripts/test_reader_taittiriya1884.py",
    "uv run python scripts/test_reader_devi1904.py",
    "node scripts/test_reader_additions_browser.mjs",
    "node scripts/test_reader_level10_browser.mjs",
    "node scripts/test_reader_level50_browser.mjs",
    "node scripts/test_reader_quiet_passage_browser.mjs",
    "node scripts/test_reader_listen_browser.mjs",
    "node scripts/test_living_motion_tools.mjs",
    "node scripts/test_dhc_practice_companions.mjs"
])
RANGES = {"prepare": (1, 5), "a": (6, 21), "b": (22, 57), "c": (58, 91)}
PROFILE = {
    "SITE_URL": "https://ashishbharani.github.io/devotional/",
    "HDC_PRACTICE_PREVIEW": "1", "HDC_LIVING_FESTIVAL_RELEASE": "1",
    "HDC_LAZY_MATERIAL_SEARCH": "1", "HDC_CINEMATIC_REVIEW": "1",
    "HDC_READER_ADDITIONS": "1", "HDC_ROUND1_PREVIEW": "1",
    "HDC_ROUND2_PREVIEW": "1", "HDC_ROUND3_PREVIEW": "1",
    "HDC_LEARNING_PATHS_PREVIEW": "1",
}
def req(cond, msg):
    qr.require(cond, msg)
def ids(lane):
    a,b=RANGES[lane];return list(range(a,b+1))
def inv():
    return qr.digest_bytes(qr.canonical(COMMANDS).encode())
def verify_inventory(workflow):
    raw=workflow.read_bytes()
    pin=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
    req(pin==SOURCE_CHECK_PIN,"Original normal-PR workflow pin changed")
    text=raw.decode()
    start="      - name: Build the approved Living Light site and verify real route handoffs\n"
    seg=text.split(start)
    req(len(seg)==2,"Missing or duplicate exact original Living Light step")
    block=seg[1].split("\n      - name:",1)[0]
    commands=block.split("        run: |\n",1)
    req(len(commands)==2,"Missing exact original Living Light shell block")
    extracted=tuple(line.strip() for line in commands[1].splitlines() if line.strip())
    req(extracted==COMMANDS and len(set(COMMANDS))==91,"Original command sequence mismatch")
    req(sum((ids(l) for l in RANGES),[])==list(range(1,92)),"Command partition does not cover exact inventory")
def context(env):
    ctx={"checkout":env["GITHUB_SHA"],"source_head":env["PR_SOURCE_HEAD"],
         "run":env["GITHUB_RUN_ID"],"attempt":env["GITHUB_RUN_ATTEMPT"],
         "profile":dict(PROFILE),"inventory_sha":inv()}
    req(qr.SHA.fullmatch(ctx["checkout"]) and qr.SHA.fullmatch(ctx["source_head"])
        and qr.NUMBER.fullmatch(ctx["run"]) and qr.NUMBER.fullmatch(ctx["attempt"]),"Invalid PR run identity")
    req(all(env.get(k)==v for k,v in PROFILE.items()),"Release flag profile changed")
    return ctx
def name(ctx):
    return f'pr-qualification-{ctx["checkout"]}-{ctx["run"]}-{ctx["attempt"]}'
def receipt(lane,ctx,identity):
    return {"lane":lane,"ids":ids(lane),"context":ctx,"artifact":identity}
def validate_receipts(values,ctx,identity):
    req(set(values)==set(RANGES),"Missing or extra lane receipt")
    for lane in RANGES:
        req(json.loads(values[lane])==receipt(lane,ctx,identity),"Invalid lane receipt: "+lane)
def validate_manifest(m,ctx):
    req(set(m)=={"context","site","prepared"} and m["context"]==ctx and m["prepared"]==ids("prepare"),"PR manifest identity/prepare mismatch")
    site_ctx={"commit":ctx["checkout"],"run":ctx["run"],"attempt":ctx["attempt"]}
    return qr.validate_manifest(m["site"],site_ctx)
def bind_metadata(ctx,identity,m):
    run=m.get("workflow_run") or {}
    req(str(m.get("id"))==identity["artifact_id"] and m.get("name")==name(ctx)
        and str(run.get("id"))==ctx["run"] and run.get("head_sha")==ctx["source_head"]
        and m.get("expired") is False and m.get("digest")=="sha256:"+identity["artifact_digest"],
        "PR Actions artifact metadata mismatch")
def fetch_metadata(ctx,identity):
    require_patched_http_runtime()
    req(os.environ["GITHUB_API_URL"]=="https://api.github.com" and os.environ["GITHUB_REPOSITORY"]=="ashishbharani/devotional","Unexpected GitHub API destination")
    request=Request(f'https://api.github.com/repos/ashishbharani/devotional/actions/runs/{ctx["run"]}/artifacts?name={name(ctx)}',
        headers={"Authorization":"Bearer "+os.environ["GH_TOKEN"],"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"})
    for wait in (1,2,4,8,0):
        try:
            with urlopen(request,timeout=10) as response:
                data=json.load(response)
            if data.get("total_count")==1 and len(data.get("artifacts",[]))==1:
                bind_metadata(ctx,identity,data["artifacts"][0]);print("Bound exact same-run PR artifact",identity["artifact_id"]);return
            req(data.get("total_count")==0 and wait,"Expected exactly one named same-run PR artifact")
        except HTTPError as exc:
            if exc.code not in (404,429,502,503) or not wait:raise
        time.sleep(wait)
    raise ValueError("PR artifact metadata unavailable")
def run_lane(lane,path,ctx):
    req(not path.exists(),"Command receipt already exists")
    completed=[];start=time.monotonic()
    for n in ids(lane):
        t=time.monotonic();print(f"BEGIN {lane} #{n:02d}: {COMMANDS[n-1]}",flush=True)
        subprocess.run(["bash","-e","-o","pipefail","-c",COMMANDS[n-1]],check=True)
        completed.append(n);print(f"PASS {lane} #{n:02d}: {time.monotonic()-t:.3f}s",flush=True)
    with path.open("x",encoding="utf-8") as f:f.write(qr.canonical({"lane":lane,"ids":completed,"context":ctx})+"\n")
    print(f"TEST WALL {lane}: {time.monotonic()-start:.3f}s; {len(completed)} commands",flush=True)
def local_receipt(path,lane,ctx):
    req(json.loads(path.read_text(encoding="utf-8"))=={"lane":lane,"ids":ids(lane),"context":ctx},"Missing or incomplete command receipt")
def pack(package,site,completed,ctx):
    local_receipt(completed,"prepare",ctx)
    req(site.name=="site" and not package.exists(),"Unexpected package destination")
    package.mkdir(parents=True)
    site_ctx={"commit":ctx["checkout"],"run":ctx["run"],"attempt":ctx["attempt"]}
    m={"context":ctx,"prepared":ids("prepare"),"site":{"version":1,"context":site_ctx,"artifact":qr.artifact_name(site_ctx),**qr.snapshot(site)}}
    sm=validate_manifest(m,ctx);mp=package/"manifest.json";archive=package/"site.tar.gz"
    qr.dump(mp,m)
    subprocess.run(["tar","--hard-dereference","-czf",str(archive.resolve()),"-C",str(site.resolve().parent),"site"],check=True)
    qr.compare_tar(archive,sm,"site");qr.compare_site(site,sm)
    qr.output("artifact_name",name(ctx));qr.output("manifest_sha",qr.digest_file(mp));qr.output("archive_sha",qr.digest_file(archive))
def read_manifest(package,ctx,identity):
    p=package/"manifest.json";req(qr.digest_file(p)==identity["manifest_sha"],"PR manifest hash mismatch")
    return validate_manifest(json.loads(p.read_text(encoding="utf-8")),ctx)
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("mode",choices=("run","pack","metadata","restore","verify-site","record","aggregate"))
    parser.add_argument("--lane",choices=RANGES)
    parser.add_argument("--site",type=Path,default=Path("site"))
    parser.add_argument("--package",type=Path)
    parser.add_argument("--receipt",type=Path)
    a=parser.parse_args();ctx=context(os.environ)
    verify_inventory(Path(".github/workflows/check.yml"))
    req(subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip()==ctx["checkout"],"Checkout identity mismatch")
    if a.mode=="run":run_lane(a.lane,a.receipt,ctx);return
    if a.mode=="pack":pack(a.package,a.site,a.receipt,ctx);return
    identity=qr.expected_from_env()
    if a.mode=="metadata":fetch_metadata(ctx,identity)
    elif a.mode=="record":
        local_receipt(a.receipt,a.lane,ctx);qr.output("receipt",qr.canonical(receipt(a.lane,ctx,identity)))
    elif a.mode=="aggregate":
        validate_receipts({l:os.environ["RECEIPT_"+l.upper()] for l in RANGES},ctx,identity)
        print("PASS exact all 91 normal PR commands, same-run/profile artifact, all lane receipts")
    else:
        m=read_manifest(a.package,ctx,identity)
        if a.mode=="restore":
            archive=a.package/"site.tar.gz";qr.check_archive(archive,identity["archive_sha"]);qr.compare_tar(archive,m,"site",a.site)
        qr.compare_site(a.site,m);print("PASS exact immutable generated inventory",len(m["files"]))
if __name__=="__main__":main()
