"""No-artifact historical #286 test replay, exact GitHub job log evidence only."""
from __future__ import annotations
import argparse, base64, binascii, hashlib, json, os, re, subprocess, tempfile, time
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener
import historical286_benchmark as h

PURPOSE='historical286-log-only-benchmark'
PREFIX=b'HDC286LOG1'
CHUNK=3072
MAX_RAW=2*1024*1024
MAX_JOB=8*1024*1024
LANES=('serial','1','2','3','4')
JOB_PREFIX='Historical log-only lane '
STEP='Run exact historical suites and emit bounded evidence'
WORKFLOW='Historical 286 log-only benchmark (no publish)'
SAFE_ENV=frozenset('PATH HOME USER LOGNAME SHELL LANG LC_ALL LC_CTYPE TZ TMPDIR TMP TEMP CI GITHUB_ACTIONS GITHUB_WORKSPACE GITHUB_SHA GITHUB_REF GITHUB_REPOSITORY GITHUB_EVENT_NAME GITHUB_RUN_ID GITHUB_RUN_ATTEMPT RUNNER_TEMP RUNNER_OS RUNNER_ARCH RUNNER_TOOL_CACHE AGENT_TOOLSDIRECTORY PNPM_HOME PLAYWRIGHT_BROWSERS_PATH UV_CACHE_DIR UV_PYTHON_INSTALL_DIR UV_TOOL_DIR UV_TOOL_BIN_DIR XDG_CACHE_HOME npm_config_cache SSL_CERT_FILE SSL_CERT_DIR REQUESTS_CA_BUNDLE CURL_CA_BUNDLE VIRTUAL_ENV'.split())
SECRET_NAME=re.compile(r'TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH|COOKIE|PRIVATE_KEY|ACCESS_KEY',re.I)
SECRET_SHAPES=(
    re.compile(rb'github_pat_[A-Za-z0-9_]{20,}'),
    re.compile(rb'gh[pousr]_[A-Za-z0-9]{20,}'),
    re.compile(rb'-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----'),
    re.compile(rb'(?i)\bAuthorization\s*[:=]\s*Bearer\s+[A-Za-z0-9._~+/-]{12,}'),
    re.compile(rb'\bAKIA[0-9A-Z]{16}\b'),
)
HEX=re.compile(rb'[0-9a-f]{64}\Z')
STAMP=re.compile(rb'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z ')
BASE=Path(__file__).resolve().parent

BRANCH='benchmark/historical286-log-only-v2'
REF='refs/heads/'+BRANCH
ADDITIONS=frozenset({
 '.github/workflows/historical286-log-only-benchmark.yml',
 'scripts/historical286_benchmark.py',
 'scripts/test_historical286_benchmark.py',
 'scripts/historical286-deploy-fixture.yml',
 'scripts/historical286-approval.json',
 'drafts/historical286-shadow-benchmark.yml.txt',
 'scripts/historical286_log_only.py',
 'scripts/test_historical286_log_only.py',
 'scripts/historical286-log-only-approval.json',
})
def approve(a):
    h.need(set(a)=={'schema','purpose','approved','baseCommit','baseTree'} and a['schema']==1 and a['purpose']==PURPOSE and a['approved'] is True and all(isinstance(a[k],str) and re.fullmatch(r'[0-9a-f]{40}',a[k]) for k in ('baseCommit','baseTree')),'temporary benchmark push is not approved or exact base absent')

def clean_env(env):
    out={k:v for k,v in env.items() if k in SAFE_ENV and not SECRET_NAME.search(k)}
    h.need('PATH' in out and 'HOME' in out,'required ordinary runtime context absent')
    return out

def assert_safe(raw,original_env):
    # Fail closed, never replace bytes and claim old hash. No secret or encoded secret emission.
    for name,value in original_env.items():
        if SECRET_NAME.search(name) and len(value.encode('utf-8'))>=8:
            v=value.encode('utf-8')
            h.need(v not in raw and base64.b64encode(v) not in raw and base64.urlsafe_b64encode(v).rstrip(b'=') not in raw,'unsafe suite evidence rejected')
    h.need(not any(pattern.search(raw) for pattern in SECRET_SHAPES),'suspected credential material in suite evidence')

def push_context(sha,a,env,event):
    h.need(env.get('GITHUB_EVENT_NAME')=='push' and env.get('GITHUB_REPOSITORY')==h.REPO and env.get('GITHUB_REF')==REF and env.get('GITHUB_SHA')==sha,'wrong benchmark event/ref/source')
    h.need(event.get('ref')==REF and event.get('before')==a['baseCommit'] and event.get('after')==sha and event.get('created') is False and event.get('deleted') is False and event.get('forced') is False,'not the one approved non-force branch update')
    repo=event.get('repository',{})
    h.need(repo.get('full_name')==h.REPO and repo.get('id')==h.REPO_ID,'wrong authoritative event repository')
def source_guard(repo,a):
    root=Path(repo);sha=h.git(root,'rev-parse','HEAD');tree=h.git(root,'rev-parse','HEAD^{tree}')
    h.need(h.git(root,'rev-list','--parents','-n','1','HEAD').split()==[sha,a['baseCommit']],'helper commit not sole exact approved parent')
    h.need(h.git(root,'rev-parse',a['baseCommit']+'^{tree}')==a['baseTree'],'approved parent tree differs')
    raw=subprocess.check_output(['git','-C',str(root),'diff','--name-status','--no-renames','-z',a['baseCommit'],'HEAD'])
    fields=raw.split(b'\0');h.need(fields[-1]==b'' and len(fields[:-1])%2==0,'malformed source delta')
    entries=list(zip(fields[0:-1:2],fields[1:-1:2]))
    h.need(len(entries)==len(ADDITIONS) and all(status==b'A' for status,_ in entries) and {path.decode('utf-8') for _,path in entries}==ADDITIONS,'benchmark-only additions mismatch; product or extra files changed')
    h.need(subprocess.run(['git','-C',str(root),'diff','--quiet','HEAD','--'],check=False).returncode==0,'benchmark helper source modified')
    return sha,tree
def identity(plan,a,repo='.'):
    approve(a);sha,tree=source_guard(repo,a)
    path=os.environ.get('GITHUB_EVENT_PATH','');h.need(bool(path),'missing authoritative push event')
    push_context(sha,a,os.environ,h.load(path))
    run=os.environ.get('GITHUB_RUN_ID','');attempt=os.environ.get('GITHUB_RUN_ATTEMPT','')
    h.need(run.isdigit() and attempt.isdigit() and int(run)>0 and int(attempt)>0,'missing benchmark run identity')
    return {'purpose':PURPOSE,'benchmarkCommit':sha,'benchmarkTree':tree,'benchmarkRef':REF,'benchmarkBaseCommit':a['baseCommit'],'benchmarkBaseTree':a['baseTree'],'benchmarkRun':run,'benchmarkAttempt':attempt,'historicalCommit':h.COMMIT,'historicalTree':h.TREE,'historicalRun':h.RUN,'planSha256':h.digest(h.canonical(plan)),'profileSha256':h.digest(h.canonical(plan['profile'])),'approvalSha256':h.digest(h.canonical(a))}

def ident_sha(ident):return h.digest(h.canonical(ident))

def chunks(ident,lane,name,raw):
    h.need(len(raw)<=MAX_RAW,'record too large')
    s=ident_sha(ident);d=h.digest(raw);total=max(1,(len(raw)+CHUNK-1)//CHUNK)
    for i in range(total):
        part=raw[i*CHUNK:(i+1)*CHUNK]
        yield b'|'.join([PREFIX,s.encode(),lane.encode(),name.encode(),str(i).encode(),str(total).encode(),str(len(raw)).encode(),d.encode(),base64.b64encode(part)])

def record_names(plan,lane):
    return ['receipt']+[x['id'] for x in h.relevant(plan,lane)]+['seal']

def seal_bytes(ident,lane,records):
    return h.canonical({'schema':1,'identitySha256':ident_sha(ident),'lane':lane,'records':[[name,h.digest(raw)] for name,raw in records]})

def collect_records(plan,ident,lane,out,env):
    out=Path(out);r=h.load(out/'result.json');expected=h.relevant(plan,lane)
    h.need(r['identity']==ident and r['lane']==lane and r['siteUnchanged'] is True and len(r['results'])==len(expected),'invalid original lane receipt')
    records=[('receipt',h.canonical(r))]
    for x,y in zip(expected,r['results']):
        h.need(x['id']==y['id'] and y['commandSha256']==h.digest(x['command'].encode()) and type(y['returncode']) is int and y['returncode']==0,'incomplete or failed suite')
        log=out/'logs'/(x['id']+'.log');h.need(log.is_file() and not log.is_symlink(),'missing actual suite log')
        raw=log.read_bytes();h.need(h.digest(raw)==y['logSha256'],'actual suite log changed');records.append((x['id'],raw))
    records.append(('seal',seal_bytes(ident,lane,records)))
    h.need(sum(len(raw) for _,raw in records)<=MAX_RAW,'lane evidence exceeds raw bound')
    # Check EVERY record before any emission. Credential-like content stops the lane.
    for _,raw in records:assert_safe(raw,env)
    return records

def emit(plan,ident,lane,out,original_env):
    records=collect_records(plan,ident,lane,out,original_env)
    # No partial emission for validation failures. Source data bounded before constructing output.
    lines=[line for name,raw in records for line in chunks(ident,lane,name,raw)]
    h.need(sum(map(len,lines))<=4*1024*1024,'encoded lane exceeds cap')
    for line in lines:print(line.decode('ascii'),flush=True)

def number(b):
    h.need(re.fullmatch(rb'0|[1-9][0-9]{0,7}',b) is not None,'noncanonical frame number')
    return int(b)

def decode_log(raw,plan,ident,lane):
    h.need(len(raw)<=MAX_JOB and lane in LANES,'invalid job log size/lane')
    # GitHub logs carry per-line UTC timestamps. BOM allowed only once at beginning.
    if raw.startswith(b'\xef\xbb\xbf'):raw=raw[3:]
    expected=record_names(plan,lane);records=[];active=None;parts=[];total_bytes=0
    for line in raw.splitlines():
        if PREFIX not in line:continue
        stamp=STAMP.match(line);h.need(stamp is not None,'marker outside exact timestamped stdout')
        frame=line[stamp.end():];h.need(frame.startswith(PREFIX+b'|'),'embedded or escaped marker collision')
        fields=frame.split(b'|');h.need(len(fields)==9 and fields[0]==PREFIX,'malformed or embedded frame')
        _,s,l,n,i,c,size,sha,encoded=fields
        h.need(s==ident_sha(ident).encode() and l==lane.encode() and len(records)<len(expected) and n==expected[len(records)].encode() and HEX.fullmatch(sha),'foreign, duplicate, unexpected or reordered frame')
        index,count,length=map(number,(i,c,size));h.need(length<=MAX_RAW and count==max(1,(length+CHUNK-1)//CHUNK) and index<count,'invalid record bounds')
        if active is None:
            h.need(index==0,'missing first chunk');active=(n,count,length,sha)
        h.need(active==(n,count,length,sha) and index==len(parts),'duplicate, missing or changed chunk')
        try:part=base64.b64decode(encoded,validate=True)
        except (ValueError,binascii.Error):raise ValueError('invalid base64 frame') from None
        h.need(base64.b64encode(part)==encoded and len(part)==min(CHUNK,max(0,length-index*CHUNK)),'noncanonical or truncated frame')
        parts.append(part)
        if len(parts)==count:
            data=b''.join(parts);h.need(len(data)==length and h.digest(data).encode()==sha,'record digest mismatch')
            records.append((n.decode('ascii'),data));total_bytes+=len(data);h.need(total_bytes<=MAX_RAW,'lane total exceeds bound')
            active=None;parts=[]
    h.need(active is None and [n for n,_ in records]==expected,'missing or truncated lane records')
    h.need(records[-1][1]==seal_bytes(ident,lane,records[:-1]),'terminal seal mismatch')
    receipt=h.parse(records[0][1]);h.need(records[0][1]==h.canonical(receipt) and receipt['identity']==ident and receipt['lane']==lane,'wrong canonical lane receipt')
    # Existing historical compare later verifies original command/exit/log bytes from these reconstructed files.
    return receipt,dict(records[1:-1])

def api_json(path,token,max_bytes=1024*1024):
    opener=build_opener(h.NoRedirect())
    with opener.open(h.api_request(path,token),timeout=30) as response:
        body=response.read(max_bytes+1);h.need(len(body)<=max_bytes,'GitHub metadata exceeds bound')
    return h.parse(body)

def job_ids(run,listing,ident):
    h.need(str(run.get('id'))==ident['benchmarkRun'] and str(run.get('run_attempt'))==ident['benchmarkAttempt'] and run.get('event')=='push' and run.get('head_sha')==ident['benchmarkCommit'] and run.get('head_branch')==BRANCH and run.get('repository',{}).get('full_name')==h.REPO and run.get('repository',{}).get('id')==h.REPO_ID and run.get('head_repository',{}).get('full_name')==h.REPO and run.get('head_repository',{}).get('id')==h.REPO_ID and ident.get('benchmarkRef')==REF,'REST push run identity differs')
    h.need(listing.get('total_count')==len(listing.get('jobs',[])) and 5<=len(listing['jobs'])<=100,'incomplete attempt job list')
    found={}
    for j in listing['jobs']:
        name=j.get('name','')
        if not name.startswith(JOB_PREFIX):continue
        lane=name.removeprefix(JOB_PREFIX)
        h.need(lane in LANES and lane not in found and type(j.get('id')) is int and str(j.get('run_id'))==ident['benchmarkRun'] and j.get('head_sha')==run['head_sha'] and j.get('head_branch')==BRANCH and j.get('status')=='completed' and j.get('conclusion')=='success','missing/failed/foreign/duplicate exact benchmark job')
        h.need(j.get('workflow_name')==WORKFLOW and ('run_attempt' not in j or str(j['run_attempt'])==ident['benchmarkAttempt']),'wrong benchmark workflow/attempt')
        steps=[s for s in j.get('steps',[]) if s.get('name')==STEP]
        h.need(len(steps)==1 and steps[0].get('status')=='completed' and steps[0].get('conclusion')=='success','benchmark evidence step not successful')
        found[lane]=j['id']
    h.need(set(found)==set(LANES) and len(set(found.values()))==5,'missing or duplicate exact five jobs')
    return found

def fetch_log(job_id,token):
    opener=build_opener(h.NoRedirect())
    try:
        response=opener.open(h.api_request(f'/actions/jobs/{job_id}/logs',token),timeout=30)
        response.close();raise ValueError('expected temporary GitHub log URL')
    except HTTPError as exc:
        h.need(exc.code in (302,303,307,308),'job log API redirect unavailable');url=h.signed_url(exc.headers.get('Location',''))
    try:
        with opener.open(Request(url,headers={'Accept-Encoding':'identity'}),timeout=60) as response:
            raw=response.read(MAX_JOB+1)
    except (URLError,OSError):
        raise ValueError('job log transfer unavailable; no retry or alternative source') from None
    h.need(len(raw)<=MAX_JOB,'job log exceeds cap');return raw

def collect(plan,ident,token):
    runid=ident['benchmarkRun'];attempt=ident['benchmarkAttempt']
    run=api_json(f'/actions/runs/{runid}/attempts/{attempt}',token)
    listing=api_json(f'/actions/runs/{runid}/attempts/{attempt}/jobs?per_page=100',token)
    ids=job_ids(run,listing,ident)
    with tempfile.TemporaryDirectory() as directory:
        paths=[]
        for lane in LANES:
            raw=fetch_log(ids[lane],token)
            receipt,logs=decode_log(raw,plan,ident,lane)
            path=Path(directory)/lane;path.mkdir();(path/'logs').mkdir()
            h.save(path/'result.json',receipt);paths.append(path/'result.json')
            for name,data in logs.items():(path/'logs'/(name+'.log')).write_bytes(data)
        report=h.compare(plan,ident,paths)
        report['purpose']=PURPOSE
        report['jobIds']=ids
        return report

def main():
    p=argparse.ArgumentParser();p.add_argument('--approval',type=Path,default=BASE/'historical286-log-only-approval.json');p.add_argument('--fixture',type=Path,default=BASE/'historical286-deploy-fixture.yml');s=p.add_subparsers(dest='cmd',required=True)
    x=s.add_parser('lane');x.add_argument('--lane',choices=LANES,required=True);x.add_argument('--source',type=Path,required=True);x.add_argument('--temp',type=Path,required=True);x.add_argument('--out',type=Path,required=True)
    s.add_parser('compare')
    a=p.parse_args();plan=h.derive_plan(a.fixture);ident=identity(plan,h.load(a.approval));token=os.environ.get('GH_TOKEN');h.need(token,'scoped Actions read token unavailable')
    if a.cmd=='lane':
        original=dict(os.environ);child=clean_env(original)
        # Existing historical run_lane gets token as an explicit argument for the two pinned API GETs only.
        # Clear credential-bearing environment before it spawns browser/test suite subprocesses.
        with patch.dict(os.environ,child,clear=True):
            h.run_lane(plan,ident,a.lane,a.source,a.temp,a.out,token)
        emit(plan,ident,a.lane,a.out,original)
    else:
        report=collect(plan,ident,token)
        print(json.dumps({k:v for k,v in report.items() if k!='lanes'},sort_keys=True))
        # All successful per-suite timing and digest results already exist in verified job output.
if __name__=='__main__':main()

