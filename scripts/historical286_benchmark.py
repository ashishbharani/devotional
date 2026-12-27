"""Historical no-publication benchmark; never eligible for a current Pages release."""
from __future__ import annotations
import argparse, hashlib, json, os, re, shlex, subprocess, tarfile, time, zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, HTTPRedirectHandler, build_opener
import yaml

PURPOSE='historical286-benchmark-only';REPO='ashishbharani/devotional';REPO_ID=1397168986
COMMIT='3dc3fe35b272fb6a1b432d3492eba513c0886f94';TREE='2b8bba0261a4a1cfd373023ac466c02360bbc9c9';RUN=52028400191
WORKFLOW_BLOB='8032b994be280832f4a01b5142d073b1c9e4caa6'
NATIVE={'id':17945225602,'name':f'github-pages-{COMMIT}-1','bytes':420013554,'sha256':'7d7fdbbd0e08b788a4dd5859eb47dcda6348fa6452399d2689694424c3a3de4c','expires':'2026-12-28T00:32:28Z'}
WITNESS={'id':17944722022,'name':f'pages-release-witnesses-{COMMIT}','bytes':2160,'sha256':'9f4f3a28c969ce8d0fe432be37180565b1c181e2d4e6aec57015e05b1147d0ee','expires':'2027-01-03T00:32:50Z'}
TAR_SHA='1ed5a3adceaaad55e7ee751a6ad71cd38eaf685138045909666b34ec6669eefa'
PIN={'commit':COMMIT,'tree':TREE,'run':RUN,'repoId':REPO_ID,'native':NATIVE,'witness':WITNESS,'tarSha256':TAR_SHA,'protectedCount':3196,'memberCount':9083,'witnessCount':32}
MAX_EVIDENCE=2*1024*1024;MAX_TAR=3*1024**3;SHA=re.compile(r'[0-9a-f]{64}\Z')
BASE=Path(__file__).resolve().parent

def need(ok,msg):
    if not ok:raise ValueError(msg)
def distinct(pairs):
    d={}
    for k,v in pairs:need(k not in d,'duplicate JSON key');d[k]=v
    return d
def parse(b):return json.loads(b,object_pairs_hook=distinct)
def load(p):return parse(Path(p).read_bytes())
def save(p,x):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    with p.open('x',encoding='utf-8') as f:json.dump(x,f,sort_keys=True,indent=2);f.write('\n')
def canonical(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def digest(b):return hashlib.sha256(b).hexdigest()
def filehash(p):
    with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def gitblob(b):return hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()
def git(repo,*args):return subprocess.check_output(['git','-C',str(repo),*args],text=True).strip()

def approval(a):
    need(a=={'schema':1,'purpose':PURPOSE,'approved':True,'approvedEvidenceBytes':a.get('approvedEvidenceBytes')} and type(a['approvedEvidenceBytes']) is int and a['approvedEvidenceBytes']>=6*MAX_EVIDENCE,'small evidence capacity not approved; no download or execution')

def derive_plan(workflow):
    raw=Path(workflow).read_bytes();need(gitblob(raw)==WORKFLOW_BLOB,'wrong historical production workflow blob')
    flow=yaml.safe_load(raw);step=next(x for x in flow['jobs']['build']['steps'] if x.get('name','').startswith('Build the approved Living Light'))
    cmds=step['run'].strip().splitlines();cut=cmds.index('python scripts/install_living_light.py site')+1
    need(cut==3 and len(cmds[cut:])==70,'unexpected exact historical suite count')
    suites=[]
    for i,cmd in enumerate(cmds[cut:],1):
        argv=shlex.split(cmd);env={}
        while argv and '=' in argv[0]:k,v=argv.pop(0).split('=',1);need(k not in env,'duplicate inline env');env[k]=v
        need(argv and argv[0] in ('uv','python','node') and set(env)<= {'PANCHANG_CALENDAR_EXPORT_ONLY','PANCHANG_FESTIVAL_LIST_ONLY'} and all(v=='1' for v in env.values()),'invalid exact command')
        suites.append({'id':f'production-{i:02d}','command':cmd,'argv':argv,'env':env,'shard':1+sum(i>n for n in (18,31,54))})
    need(len({x['command'] for x in suites})==70 and len(step['env'])==10,'duplicate command or wrong profile')
    return {'profile':step['env'],'prepare':cmds[:cut],'suites':suites,'workflowBlob':WORKFLOW_BLOB,'purpose':PURPOSE}

def identity(plan,a,helper_root='.'):
    approval(a);root=Path(helper_root);sha=git(root,'rev-parse','HEAD');tree=git(root,'rev-parse','HEAD^{tree}')
    need(os.environ.get('GITHUB_EVENT_NAME')=='pull_request' and os.environ.get('GITHUB_REPOSITORY')==REPO and os.environ.get('GITHUB_SHA')==sha,'wrong benchmark workflow identity')
    need(subprocess.run(['git','-C',str(root),'diff','--quiet','HEAD','--'],check=False).returncode==0,'benchmark source modified')
    run=os.environ.get('GITHUB_RUN_ID','');attempt=os.environ.get('GITHUB_RUN_ATTEMPT','');need(run.isdigit() and attempt.isdigit() and int(run)>0 and int(attempt)>0,'missing benchmark run identity')
    return {'purpose':PURPOSE,'benchmarkCommit':sha,'benchmarkTree':tree,'benchmarkRun':run,'benchmarkAttempt':attempt,'historicalCommit':COMMIT,'historicalTree':TREE,'historicalRun':RUN,'planSha256':digest(canonical(plan)),'profileSha256':digest(canonical(plan['profile'])),'approvalSha256':digest(canonical(a))}

def metadata_ok(meta,pin,artifact,now=None):
    now=now or datetime.now(timezone.utc);expiry=datetime.fromisoformat(artifact['expires'].replace('Z','+00:00'));r=meta.get('workflow_run',{})
    need(meta.get('id')==artifact['id'] and meta.get('name')==artifact['name'] and meta.get('size_in_bytes')==artifact['bytes'] and meta.get('digest')=='sha256:'+artifact['sha256'] and meta.get('expired') is False and meta.get('expires_at')==artifact['expires'] and expiry>now,'artifact metadata, digest or expiry mismatch')
    need(r.get('id')==pin['run'] and r.get('repository_id')==pin['repoId'] and r.get('head_repository_id')==pin['repoId'] and r.get('head_branch')=='main' and r.get('head_sha')==pin['commit'],'historical artifact belongs to different source/run')

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def api_request(path,token):
    return Request('https://api.github.com/repos/'+REPO+path,headers={'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'devotional-historical-benchmark'})
def signed_url(url):
    x=urlsplit(url);h=x.hostname or ''
    need(x.scheme=='https' and not x.username and not x.password and x.port in (None,443) and any(h.endswith(t) for t in ('.blob.core.windows.net','.actions.githubusercontent.com','.githubusercontent.com')),'unapproved signed artifact download host')
    return url

def fetch_artifact(artifact,target,token,pin=PIN):
    # Explicit API redirect separation: bearer token is NEVER sent to signed object storage.
    opener=build_opener(NoRedirect());path=f"/actions/artifacts/{artifact['id']}"
    with opener.open(api_request(path,token),timeout=30) as response:meta=parse(response.read(128*1024))
    metadata_ok(meta,pin,artifact)
    try:
        response=opener.open(api_request(path+'/zip',token),timeout=30)
        response.close();raise ValueError('expected signed redirect, not unexpected API body')
    except HTTPError as exc:
        need(exc.code in (302,303,307,308),'artifact API did not return a validated redirect');url=signed_url(exc.headers.get('Location',''))
    hasher=hashlib.sha256();size=0;started=time.monotonic()
    try:
        # Signed URL is not emitted; no token attached to this request; no follow-up redirects.
        with opener.open(Request(url,headers={'Accept-Encoding':'identity'}),timeout=60) as response,Path(target).open('xb') as f:
            while chunk:=response.read(1024*1024):
                size+=len(chunk);need(size<=artifact['bytes'] and time.monotonic()-started<240,'artifact download exceeds exact bound/time');hasher.update(chunk);f.write(chunk)
    except (URLError,OSError):
        raise ValueError('signed archive transfer failed; no retry or alternate source') from None
    need(size==artifact['bytes'] and hasher.hexdigest()==artifact['sha256'],'raw archive digest mismatch')

def name_ok(raw):
    if raw in ('.','./'):return ''
    n=raw.removeprefix('./').rstrip('/');p=PurePosixPath(n)
    need(n and not p.is_absolute() and '\\' not in n and '\x00' not in n and all(x not in ('','.','..') for x in n.split('/')) and p.as_posix()==n,'unsafe archive member path');return n

def verify_zip(path,artifact,names):
    need(Path(path).stat().st_size==artifact['bytes'] and filehash(path)==artifact['sha256'],'raw ZIP does not match pinned artifact')
    z=zipfile.ZipFile(path);infos=z.infolist()
    need(len(infos)==len(names) and {x.filename for x in infos}==set(names) and all(not x.is_dir() and ((x.external_attr>>16)&0o170000) in (0,0o100000) for x in infos),'unexpected or unsafe ZIP entry')
    return z

def extract_native(z,tar,pin):
    info=z.getinfo('artifact.tar');need(0<info.file_size<=MAX_TAR,'native tar size outside safe bound');size=0;h=hashlib.sha256()
    with z.open(info) as source,Path(tar).open('xb') as out:
        while part:=source.read(1024*1024):
            size+=len(part);need(size<=info.file_size,'tar expanded beyond declared size');h.update(part);out.write(part)
    need(size==info.file_size and h.hexdigest()==pin['tarSha256'],'native tar differs from signed receipt')

def extract_tar(tar,site,pin):
    need(filehash(tar)==pin['tarSha256'],'tar digest mismatch');site=Path(site);need(not site.exists(),'fresh test site required');site.mkdir(parents=True)
    seen=set();files={}
    with tarfile.open(tar,'r:') as archive:
        for m in archive:
            n=name_ok(m.name);need(n not in seen,'duplicate tar member');seen.add(n)
            if m.isdir():
                if n:(site/n).mkdir(parents=True,exist_ok=True)
                continue
            need(m.isfile() and n,'unsafe tar type');p=site/n;p.parent.mkdir(parents=True,exist_ok=True);h=hashlib.sha256();size=0
            with archive.extractfile(m) as source,p.open('xb') as out:
                while part:=source.read(1024*1024):size+=len(part);h.update(part);out.write(part)
            need(size==m.size,'tar member size mismatch');files[n]={'size':size,'sha256':h.hexdigest()}
    need(len(files)==pin['memberCount'] and 'index.html' in files,'unexpected historical full site file count')
    return files

def scan(site):
    found={}
    for f in sorted(Path(site).rglob('*')):
        need(not f.is_symlink(),'site contains symlink')
        if f.is_dir():continue
        need(f.is_file(),'site contains nonregular file');found[f.relative_to(site).as_posix()]={'size':f.stat().st_size,'sha256':filehash(f)}
    return found

def verify_witness(z,files,pin):
    receipts={}
    for name in ('pages-release-witnesses.json','pages-catalogue-receipt.json'):
        info=z.getinfo(name);need(info.file_size<=MAX_EVIDENCE,'oversized witness metadata');receipts[name]=parse(z.read(info))
    w=receipts['pages-release-witnesses.json'];r=receipts['pages-catalogue-receipt.json'];a=pin['native']
    need(r['commit']==pin['commit'] and str(r['run_id'])==str(pin['run']) and r['artifact_name']==a['name'] and str(r['artifact_id'])==str(a['id']) and r['pages_tar_sha256']==pin['tarSha256'] and r['protected_files']==pin['protectedCount'],'catalogue receipt differs from native artifact pin')
    protected={x for x in files if x=='assets/works-index.json' or x.startswith('categories/') and x.endswith('/index.html')};need(len(protected)==pin['protectedCount'],'protected member count differs')
    need(w['commit']==pin['commit'] and len(w['witnesses'])==pin['witnessCount'],'wrong witness manifest identity')
    for path,sha in w['witnesses'].items():
        name=(path+'index.html') if not path or path.endswith('/') else path
        need(SHA.fullmatch(sha) and name in files and files[name]['sha256']==sha,'witness member byte mismatch')
    return w

def archived_source(source):
    source=Path(source);need(git(source,'rev-parse','HEAD')==COMMIT and git(source,'rev-parse','HEAD^{tree}')==TREE and subprocess.run(['git','-C',str(source),'diff','--quiet','HEAD','--'],check=False).returncode==0,'historical source checkout differs')
    return derive_plan(source/'.github/workflows/deploy.yml')

def relevant(plan,lane):
    need(lane in {'serial','1','2','3','4'},'unknown benchmark lane')
    return plan['suites'] if lane=='serial' else [x for x in plan['suites'] if x['shard']==int(lane)]

def run_lane(plan,ident,lane,source,temp,out,token):
    start=time.monotonic_ns();source=Path(source);temp=Path(temp);temp.mkdir(parents=True,exist_ok=False);out=Path(out);out.mkdir(parents=True,exist_ok=False);logs=out/'logs';logs.mkdir()
    need(archived_source(source)==plan,'source command plan mismatch')
    t0=time.monotonic_ns();native=temp/'native.zip';wit=temp/'witness.zip';tar=temp/'artifact.tar'
    fetch_artifact(NATIVE,native,token);fetch_artifact(WITNESS,wit,token);download_ns=time.monotonic_ns()-t0;t0=time.monotonic_ns()
    with verify_zip(native,NATIVE,{'artifact.tar'}) as z:extract_native(z,tar,PIN)
    site=source/'site';files=extract_tar(tar,site,PIN)
    with verify_zip(wit,WITNESS,{'pages-release-witnesses.json','pages-catalogue-receipt.json'}) as z:w=verify_witness(z,files,PIN)
    # Execute historical witness capture's real local anchor/link check, no network.
    import importlib.util
    spec=importlib.util.spec_from_file_location('archived_smoke',source/'scripts/pages_release_smoke.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    need(module.capture(site,COMMIT)==w,'historical exact witness capture changed')
    unpack_ns=time.monotonic_ns()-t0;results=[]
    # No GitHub token passed to website/browser test commands.
    env={k:v for k,v in os.environ.items() if k not in {'GH_TOKEN','GITHUB_TOKEN'}}
    env.update(plan['profile'])
    for x in relevant(plan,lane):
        began=time.monotonic_ns();log=logs/(x['id']+'.log');print('START',x['id'],x['command'],flush=True)
        with log.open('xb') as f:proc=subprocess.run(x['argv'],cwd=source,env={**env,**x['env']},stdout=f,stderr=subprocess.STDOUT,check=False)
        item={'id':x['id'],'commandSha256':digest(x['command'].encode()),'returncode':proc.returncode,'durationNs':time.monotonic_ns()-began,'logSha256':filehash(log)};results.append(item);print('FINISH',item,flush=True)
        if proc.returncode:break
    unchanged=scan(site)==files
    result={'schema':1,'identity':ident,'lane':lane,'nativeZipSha256':NATIVE['sha256'],'witnessZipSha256':WITNESS['sha256'],'tarSha256':TAR_SHA,'memberSha256':digest(canonical(files)),'memberCount':len(files),'siteUnchanged':unchanged,'downloadNs':download_ns,'unpackNs':unpack_ns,'elapsedNs':time.monotonic_ns()-start,'results':results}
    save(out/'result.json',result)
    need(sum(f.stat().st_size for f in out.rglob('*') if f.is_file())<=MAX_EVIDENCE,'compact evidence exceeds approved cap; no upload')
    need(unchanged and len(results)==len(relevant(plan,lane)) and all(x['returncode']==0 for x in results),'historical benchmark lane failed')

def compare(plan,ident,paths,pin=PIN):
    need(len(paths)==5,'missing benchmark lane');seen={};full_member=None;counts={}
    for path in paths:
        r=load(path);lane=r['lane'];need(r['identity']==ident and r['schema']==1 and lane not in seen and r['siteUnchanged'] is True,'different, duplicate or changed benchmark lane')
        need(r['nativeZipSha256']==pin['native']['sha256'] and r['witnessZipSha256']==pin['witness']['sha256'] and r['tarSha256']==pin['tarSha256'] and r['memberCount']==pin['memberCount'] and SHA.fullmatch(r['memberSha256']),'inconsistent historical artifact identity')
        if full_member is None:full_member=r['memberSha256']
        need(r['memberSha256']==full_member,'different full member map')
        expected=relevant(plan,lane);items=r['results'];need(len(expected)==len(items),'incomplete suite coverage')
        for x,y in zip(expected,items):
            need(y['id']==x['id'] and y['commandSha256']==digest(x['command'].encode()) and type(y['returncode']) is int and y['returncode']==0 and type(y['durationNs']) is int and y['durationNs']>=0,'omitted, changed or failed suite')
            log=Path(path).parent/'logs'/(y['id']+'.log');need(log.is_file() and not log.is_symlink() and filehash(log)==y['logSha256'],'missing or tampered log')
        need(all(type(r[k]) is int and r[k]>=0 for k in ('elapsedNs','downloadNs','unpackNs')) and r['elapsedNs']>=r['downloadNs']+r['unpackNs']+sum(y['durationNs'] for y in items),'invalid elapsed timing')
        seen[lane]=r;counts[lane]=Counter(y['id'] for y in items)
    need(set(seen)=={'serial','1','2','3','4'} and counts['serial']==sum((counts[str(n)] for n in range(1,5)),Counter()),'serial versus shards differ')
    return {'purpose':PURPOSE,'identity':ident,'memberSha256':full_member,'suiteCount':sum(counts['serial'].values()),'serialLocalElapsedNs':seen['serial']['elapsedNs'],'maxShardLocalElapsedNs':max(seen[str(n)]['elapsedNs'] for n in range(1,5)),'sumShardLocalElapsedNs':sum(seen[str(n)]['elapsedNs'] for n in range(1,5)),'lanes':seen,'note':'Historical replay only; no current-source or production release qualification. Use actual job timestamps for setup/queue and total wall time.'}

def main():
    p=argparse.ArgumentParser();p.add_argument('--approval',type=Path,default=BASE/'historical286-approval.json');p.add_argument('--fixture',type=Path,default=BASE/'historical286-deploy-fixture.yml');sp=p.add_subparsers(dest='cmd',required=True)
    a=sp.add_parser('lane');a.add_argument('--lane',required=True);a.add_argument('--source',type=Path,required=True);a.add_argument('--temp',type=Path,required=True);a.add_argument('--out',type=Path,required=True)
    a=sp.add_parser('compare');a.add_argument('--result',type=Path,nargs=5,required=True);a.add_argument('--out',type=Path,required=True)
    a=p.parse_args();plan=derive_plan(a.fixture);ident=identity(plan,load(a.approval))
    if a.cmd=='lane':
        token=os.environ.get('GH_TOKEN');need(token,'scoped Actions read token unavailable');run_lane(plan,ident,a.lane,a.source,a.temp,a.out,token)
    else:
        result=compare(plan,ident,a.result);save(a.out,result);need(a.out.stat().st_size<=MAX_EVIDENCE,'comparison exceeds approved compact cap');print(json.dumps({k:v for k,v in result.items() if k!='lanes'}))
if __name__=='__main__':main()

