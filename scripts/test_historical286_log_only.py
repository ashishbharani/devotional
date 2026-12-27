import base64,json,tempfile,unittest,subprocess,yaml
from pathlib import Path
import historical286_benchmark as h
import historical286_log_only as l

HERE=Path(__file__).resolve().parent
PLAN=h.derive_plan(HERE/'historical286-deploy-fixture.yml')
STAMP=b'2026-12-27T01:30:20.8760460Z '
IDENT={'purpose':l.PURPOSE,'benchmarkCommit':'a'*40,'benchmarkTree':'b'*40,'benchmarkRef':l.REF,'benchmarkBaseCommit':'d'*40,'benchmarkBaseTree':'e'*40,'benchmarkRun':'123','benchmarkAttempt':'1','historicalCommit':h.COMMIT,'historicalTree':h.TREE,'historicalRun':h.RUN,'planSha256':h.digest(h.canonical(PLAN)),'profileSha256':h.digest(h.canonical(PLAN['profile'])),'approvalSha256':'d'*64}
class LogOnly(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name)
    def tearDown(self):self.temp.cleanup()
    def fail(self,fn,*args,**kwargs):
        with self.assertRaises((ValueError,OSError)):fn(*args,**kwargs)
    def fixture(self,lane):
        p=self.root/lane;p.mkdir(exist_ok=True);(p/'logs').mkdir(exist_ok=True);results=[]
        for x in h.relevant(PLAN,lane):
            raw=(b'' if x['id'].endswith('01') else b'\x00\xff\nordinary fixture HDC286LOG1\n'+('देव'.encode())+(b'x'*4000 if x['id'].endswith('02') else b''))
            (p/'logs'/(x['id']+'.log')).write_bytes(raw)
            results.append({'id':x['id'],'commandSha256':h.digest(x['command'].encode()),'returncode':0,'durationNs':1,'logSha256':h.digest(raw)})
        receipt={'schema':1,'identity':IDENT,'lane':lane,'nativeZipSha256':h.NATIVE['sha256'],'witnessZipSha256':h.WITNESS['sha256'],'tarSha256':h.TAR_SHA,'memberSha256':'e'*64,'memberCount':h.PIN['memberCount'],'siteUnchanged':True,'downloadNs':1,'unpackNs':1,'elapsedNs':100,'results':results}
        (p/'result.json').write_text(json.dumps(receipt));records=l.collect_records(PLAN,IDENT,lane,p,{})
        lines=[STAMP+line for name,raw in records for line in l.chunks(IDENT,lane,name,raw)]
        return receipt,records,lines
    def test_all_five_actual_bytes_roundtrip_and_existing_compare(self):
        paths=[]
        for lane in l.LANES:
            receipt,records,lines=self.fixture(lane);actual,logs=l.decode_log(b'\xef\xbb\xbf'+STAMP+b'ordinary runner header\n'+b'\n'.join(lines)+b'\n'+STAMP+b'completed\n',PLAN,IDENT,lane)
            self.assertEqual(actual,receipt);self.assertEqual(logs,dict(records[1:-1]))
            out=self.root/('decoded-'+lane);out.mkdir();(out/'logs').mkdir()
            h.save(out/'result.json',actual);paths.append(out/'result.json')
            for name,b in logs.items():(out/'logs'/(name+'.log')).write_bytes(b)
        self.assertEqual(h.compare(PLAN,IDENT,paths)['suiteCount'],70)
    def test_duplicate_missing_truncated_escaped_foreign_frames(self):
        _,records,lines=self.fixture('1')
        variants=[
            lines[:-1],lines[:1]+lines,lines[1:],
            [STAMP+b'escaped \\'+lines[0][len(STAMP):]]+lines,
            [b'\x1b[31m'+lines[0]]+lines[1:],
            [lines[0][:-3]]+lines[1:],
            [lines[0].replace(l.ident_sha(IDENT).encode(),b'f'*64)]+lines[1:],
            [lines[0].replace(b'|1|receipt|',b'|2|receipt|')]+lines[1:],
            [lines[0],lines[2],lines[1]]+lines[3:],
            lines+[lines[-1]],
            [STAMP+b'ordinary text HDC286LOG1']+lines,
        ]
        for bad in variants:self.fail(l.decode_log,b'\n'.join(bad),PLAN,IDENT,'1')
        self.fail(l.decode_log,b'x'*(l.MAX_JOB+1),PLAN,IDENT,'1')
        self.fail(lambda:list(l.chunks(IDENT,'1','receipt',b'x'*(l.MAX_RAW+1))))
    def test_record_hash_and_canonical_base64(self):
        _,_,lines=self.fixture('1')
        f=lines[0].split(b'|');f[-1]=b'***';self.fail(l.decode_log,b'\n'.join([b'|'.join(f)]+lines[1:]),PLAN,IDENT,'1')
        f=lines[0].split(b'|');f[-2]=b'0'*64;self.fail(l.decode_log,b'\n'.join([b'|'.join(f)]+lines[1:]),PLAN,IDENT,'1')
        f=lines[0].split(b'|');f[4]=b'00';self.fail(l.decode_log,b'\n'.join([b'|'.join(f)]+lines[1:]),PLAN,IDENT,'1')
    def test_credential_and_environment_gate(self):
        env={'HOME':'/home/runner','PATH':'/bin','GH_TOKEN':'secret_fixture_0001','ACTIONS_RUNTIME_TOKEN':'secret_fixture_0002','GITHUB_OUTPUT':'/tmp/output','CI':'true'}
        self.assertEqual(l.clean_env(env),{'HOME':'/home/runner','PATH':'/bin','CI':'true'})
        for raw in (b'secret_fixture_0001',base64.b64encode(b'secret_fixture_0002'),b'github_pat_'+b'x'*25,b'-----BEGIN PRIVATE KEY-----'):
            self.fail(l.assert_safe,raw,env)
        l.assert_safe(b'public test summary only',env)
        self.fixture('1');p=self.root/'1';r=h.load(p/'result.json');name=r['results'][0]['id'];raw=b'secret_fixture_0001';(p/'logs'/(name+'.log')).write_bytes(raw);r['results'][0]['logSha256']=h.digest(raw);(p/'result.json').write_text(json.dumps(r));self.fail(l.collect_records,PLAN,IDENT,'1',p,env)
    def job_fixture(self,head='a'*40):
        run={'id':123,'run_attempt':1,'event':'push','head_sha':head,'head_branch':l.BRANCH,'repository':{'full_name':h.REPO,'id':h.REPO_ID},'head_repository':{'full_name':h.REPO,'id':h.REPO_ID}}
        jobs=[]
        for i,lane in enumerate(l.LANES,1):
            jobs.append({'id':i,'run_id':123,'run_attempt':1,'head_sha':head,'head_branch':l.BRANCH,'name':l.JOB_PREFIX+lane,'status':'completed','conclusion':'success','workflow_name':l.WORKFLOW,'steps':[{'name':l.STEP,'status':'completed','conclusion':'success'}]})
        return run,{'total_count':5,'jobs':jobs}
    def test_exact_actual_job_metadata_guards(self):
        for head in ('a'*40,):
            r,j=self.job_fixture(head);self.assertEqual(len(l.job_ids(r,j,IDENT)),5)
        r,j=self.job_fixture('f'*40);self.fail(l.job_ids,r,j,IDENT)
        r,j=self.job_fixture('c'*40);self.fail(l.job_ids,r,j,IDENT)
        for mutation in ('wrong_run','wrong_attempt','wrong_head','failed','missing','duplicate','wrong_name','wrong_step','incomplete','wrong_event','wrong_branch','wrong_repo','wrong_head_repo','job_branch'):
            r,j=self.job_fixture()
            if mutation=='wrong_run':r['id']=999
            if mutation=='wrong_attempt':r['run_attempt']=2
            if mutation=='wrong_head':j['jobs'][0]['head_sha']='f'*40
            if mutation=='failed':j['jobs'][0]['conclusion']='failure'
            if mutation=='missing':j['jobs'].pop();j['total_count']=4
            if mutation=='duplicate':j['jobs'][1]['id']=j['jobs'][0]['id']
            if mutation=='wrong_name':j['jobs'][0]['workflow_name']='unrelated'
            if mutation=='wrong_step':j['jobs'][0]['steps'][0]['conclusion']='skipped'
            if mutation=='incomplete':j['total_count']=6
            if mutation=='wrong_event':r['event']='pull_request'
            if mutation=='wrong_branch':r['head_branch']='main'
            if mutation=='wrong_repo':r['repository']['id']=0
            if mutation=='wrong_head_repo':r['head_repository']['full_name']='other/repo'
            if mutation=='job_branch':j['jobs'][0].pop('head_branch')
            self.fail(l.job_ids,r,j,IDENT)
    def test_approval_disabled(self):
        # The deployed trial may be explicitly enabled; the denial test must
        # exercise a disabled copy without depending on its actual approval state.
        actual=h.load(HERE/'historical286-log-only-approval.json')
        self.assertIs(type(actual['approved']),bool)
        self.fail(l.approve,{**actual,'approved':False})
        l.approve({**actual,'approved':True})
        l.approve({'schema':1,'purpose':l.PURPOSE,'approved':True,'baseCommit':'d'*40,'baseTree':'e'*40})
    def test_push_context_exact_one_update(self):
        a={'baseCommit':'d'*40}; sha='a'*40
        env={'GITHUB_EVENT_NAME':'push','GITHUB_REPOSITORY':h.REPO,'GITHUB_REF':l.REF,'GITHUB_SHA':sha}
        event={'ref':l.REF,'before':a['baseCommit'],'after':sha,'created':False,'deleted':False,'forced':False,'repository':{'full_name':h.REPO,'id':h.REPO_ID}}
        l.push_context(sha,a,env,event)
        for key in env:self.fail(l.push_context,sha,a,{**env,key:'wrong'},event)
        for key in ('ref','before','after'):self.fail(l.push_context,sha,a,env,{**event,key:'wrong'})
        for key in ('created','deleted','forced'):
            self.fail(l.push_context,sha,a,env,{**event,key:True});e=dict(event);e.pop(key);self.fail(l.push_context,sha,a,env,e)
        self.fail(l.push_context,sha,a,env,{**event,'repository':{'id':0,'full_name':h.REPO}})
    def test_exact_source_guard(self):
        r=self.root/'repo';r.mkdir()
        def git(*args):return subprocess.check_output(['git','-C',str(r),*args],stderr=subprocess.STDOUT,text=True).strip()
        git('init','-q');git('config','user.name','Synthetic Fixture');git('config','user.email','fixture@example.invalid');(r/'README').write_text('original');git('add','.');git('commit','-qm','base');base=git('rev-parse','HEAD');tree=git('rev-parse','HEAD^{tree}')
        a={'baseCommit':base,'baseTree':tree}
        for name in l.ADDITIONS:
            p=r/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text('fixture')
        git('add','.');git('commit','-qm','exact helper additions');child=git('rev-parse','HEAD');self.assertEqual(l.source_guard(r,a)[0],child)
        self.fail(l.source_guard,r,{**a,'baseTree':'0'*40});self.fail(l.source_guard,r,{**a,'baseCommit':'0'*40})
        (r/'README').write_text('changed');self.fail(l.source_guard,r,a);git('restore','README')
        (r/'extra').write_text('extra');git('add','extra');git('commit','-qm','extra child');self.fail(l.source_guard,r,a)
        git('reset','--hard',child);(r/'extra').write_text('extra');git('add','extra');git('commit','--amend','--no-edit','-q');self.fail(l.source_guard,r,a)
        git('reset','--hard',child);(r/'README').write_text('changed');git('add','README');git('commit','--amend','--no-edit','-q');self.fail(l.source_guard,r,a)
    def test_workflow_exact_branch_no_publication(self):
        active=HERE.parent/'.github'/'workflows'/'historical286-log-only-benchmark.yml'
        draft=HERE.parent/'drafts'/'historical286-log-only-benchmark.yml.txt'
        target=active if active.is_file() else draft
        if active.is_file() and draft.is_file():self.assertEqual(active.read_bytes(),draft.read_bytes())
        w=yaml.safe_load(target.read_text())
        self.assertEqual(w[True],{'push':{'branches':[l.BRANCH]}}) # PyYAML YAML1.1 parses `on` as True
        self.assertEqual(w['jobs']['historical']['strategy']['matrix']['lane'],list(l.LANES))
        self.assertEqual(w['jobs']['compare']['needs'],['preflight','historical'])
        self.assertEqual(w['permissions'],{'contents':'read'})
        for j in w['jobs'].values():
            for p,v in j.get('permissions',{}).items():self.assertEqual(v,'read')
            for step in j['steps']:
                action=step.get('uses','');self.assertNotRegex(action,r'upload-artifact|download-artifact|deploy-pages|upload-pages-artifact')
                if action.startswith('actions/checkout'):
                    self.assertFalse(step['with']['persist-credentials'])
                    if step['with']['ref']=='${{ github.sha }}':self.assertEqual(step['with']['fetch-depth'],2)
if __name__=='__main__':unittest.main(verbosity=2)


