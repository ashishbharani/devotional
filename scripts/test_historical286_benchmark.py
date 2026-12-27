import copy,io,json,tempfile,tarfile,unittest,zipfile
from datetime import datetime, timezone
from pathlib import Path
import historical286_benchmark as b

HERE=Path(__file__).resolve().parent
PLAN=b.derive_plan(HERE/'historical286-deploy-fixture.yml')
class Historical(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.r=Path(self.tmp.name)
        self.pin=copy.deepcopy(b.PIN);self.pin.update(memberCount=3,protectedCount=2,witnessCount=2)
        self.site=self.r/'source-site';(self.site/'assets').mkdir(parents=True);(self.site/'categories/a').mkdir(parents=True)
        (self.site/'index.html').write_text('home fixture');(self.site/'assets/works-index.json').write_text('{}');(self.site/'categories/a/index.html').write_text('category fixture')
        self.tar=self.r/'fixture.tar'
        with tarfile.open(self.tar,'w') as t:t.add(self.site,arcname='.')
        self.pin['tarSha256']=b.filehash(self.tar)
        self.native=self.r/'native.zip'
        with zipfile.ZipFile(self.native,'w',compression=zipfile.ZIP_DEFLATED) as z:z.write(self.tar,'artifact.tar')
        self.pin['native'].update(bytes=self.native.stat().st_size,sha256=b.filehash(self.native))
        self.files=b.scan(self.site)
        self.manifest={'commit':self.pin['commit'],'witnesses':{'':self.files['index.html']['sha256'],'categories/a/':self.files['categories/a/index.html']['sha256']}}
        self.catalogue={'commit':self.pin['commit'],'run_id':str(self.pin['run']),'artifact_id':str(self.pin['native']['id']),'artifact_name':self.pin['native']['name'],'pages_tar_sha256':self.pin['tarSha256'],'protected_files':2}
        self.wit=self.r/'witness.zip'
        with zipfile.ZipFile(self.wit,'w') as z:z.writestr('pages-release-witnesses.json',json.dumps(self.manifest));z.writestr('pages-catalogue-receipt.json',json.dumps(self.catalogue))
        self.pin['witness'].update(bytes=self.wit.stat().st_size,sha256=b.filehash(self.wit))
        self.ident={'purpose':b.PURPOSE,'benchmarkRun':'123','benchmarkAttempt':'1','historicalRun':self.pin['run'],'historicalCommit':self.pin['commit'],'historicalTree':self.pin['tree']}
    def tearDown(self):self.tmp.cleanup()
    def fail(self,fn,*a,**kw):
        with self.assertRaises((ValueError,OSError,zipfile.BadZipFile)):fn(*a,**kw)
    def test_exact_plan_and_default_off(self):
        self.assertEqual([len(b.relevant(PLAN,str(i))) for i in range(1,5)],[18,13,23,16]);self.assertEqual(len(b.relevant(PLAN,'serial')),70);self.assertEqual(len(PLAN['prepare']),3)
        self.fail(b.approval,b.load(HERE/'historical286-approval.json'))
        b.approval({'schema':1,'purpose':b.PURPOSE,'approved':True,'approvedEvidenceBytes':6*b.MAX_EVIDENCE})
        bad=self.r/'bad-workflow.yml';bad.write_text((HERE/'historical286-deploy-fixture.yml').read_text()+'\n');self.fail(b.derive_plan,bad)
    def metadata(self,p):
        return {'id':p['id'],'name':p['name'],'size_in_bytes':p['bytes'],'digest':'sha256:'+p['sha256'],'expired':False,'expires_at':p['expires'],'workflow_run':{'id':self.pin['run'],'repository_id':self.pin['repoId'],'head_repository_id':self.pin['repoId'],'head_branch':'main','head_sha':self.pin['commit']}}
    def test_metadata_exact_and_expiry(self):
        p=self.pin['native'];m=self.metadata(p);now=datetime(2026,12,27,tzinfo=timezone.utc);b.metadata_ok(m,self.pin,p,now)
        for k,v in [('id',-1),('name','wrong'),('size_in_bytes',1),('digest','sha256:wrong'),('expired',True),('expires_at','2027-01-01T00:00:00Z')]:
            bad={**m,k:v};self.fail(b.metadata_ok,bad,self.pin,p,now)
        for k,v in [('id',1),('repository_id',1),('head_repository_id',1),('head_branch','feature'),('head_sha','a'*40)]:
            bad=copy.deepcopy(m);bad['workflow_run'][k]=v;self.fail(b.metadata_ok,bad,self.pin,p,now)
        self.fail(b.metadata_ok,m,self.pin,p,datetime(2026,12,29,tzinfo=timezone.utc))
    def test_signed_url_no_non_https_or_foreign_host(self):
        self.assertEqual(b.signed_url('https://example.blob.core.windows.net/a?sig=fake'),'https://example.blob.core.windows.net/a?sig=fake')
        for u in ('http://example.blob.core.windows.net/a','https://127.0.0.1/a','https://evil.example/a','https://user:pass@example.blob.core.windows.net/a','https://example.blob.core.windows.net:444/a'):self.fail(b.signed_url,u)
    def test_pinned_zip_tar_and_witness_bytes(self):
        out=self.r/'new.tar'
        with b.verify_zip(self.native,self.pin['native'],{'artifact.tar'}) as z:b.extract_native(z,out,self.pin)
        got=b.extract_tar(out,self.r/'extracted',self.pin);self.assertEqual(got,self.files)
        with b.verify_zip(self.wit,self.pin['witness'],{'pages-release-witnesses.json','pages-catalogue-receipt.json'}) as z:self.assertEqual(b.verify_witness(z,got,self.pin),self.manifest)
        wrong=copy.deepcopy(got);wrong['index.html']['sha256']='0'*64
        with b.verify_zip(self.wit,self.pin['witness'],{'pages-release-witnesses.json','pages-catalogue-receipt.json'}) as z:self.fail(b.verify_witness,z,wrong,self.pin)
        damaged=self.r/'damaged.zip';raw=self.native.read_bytes();damaged.write_bytes(raw[:-1]+bytes([raw[-1]^1]));self.fail(b.verify_zip,damaged,self.pin['native'],{'artifact.tar'})
        self.fail(b.verify_zip,self.native,self.pin['native'],{'different.tar'})
        self.fail(b.extract_tar,out,self.r/'another',dict(self.pin,memberCount=4))
    def test_unsafe_tar_members(self):
        for tag in ('traversal','symlink','hardlink','duplicate','absolute'):
            p=self.r/(tag+'.tar')
            with tarfile.open(p,'w') as t:
                def add(name,data):
                    m=tarfile.TarInfo(name);m.size=len(data);t.addfile(m,io.BytesIO(data))
                add('index.html',b'a')
                if tag=='traversal':add('../evil',b'b')
                if tag=='absolute':add('/evil',b'b')
                if tag=='duplicate':add('./index.html',b'a')
                if tag in ('symlink','hardlink'):
                    m=tarfile.TarInfo('unsafe');m.type=tarfile.SYMTYPE if tag=='symlink' else tarfile.LNKTYPE;m.linkname='../bad';t.addfile(m)
            self.fail(b.extract_tar,p,self.r/(tag+'site'),dict(self.pin,tarSha256=b.filehash(p),memberCount=1))
        for invalid in ('../x','a//b','/x','a/../b','a\\b'):self.fail(b.name_ok,invalid)
    def results(self):
        paths=[]
        for lane in ('serial','1','2','3','4'):
            p=self.r/lane;p.mkdir(exist_ok=True);logs=p/'logs';logs.mkdir(exist_ok=True);items=[]
            for x in b.relevant(PLAN,lane):
                log=logs/(x['id']+'.log');log.write_text('synthetic');items.append({'id':x['id'],'commandSha256':b.digest(x['command'].encode()),'returncode':0,'durationNs':1,'logSha256':b.filehash(log)})
            obj={'schema':1,'identity':self.ident,'lane':lane,'nativeZipSha256':self.pin['native']['sha256'],'witnessZipSha256':self.pin['witness']['sha256'],'tarSha256':self.pin['tarSha256'],'memberSha256':b.digest(b.canonical(self.files)),'memberCount':self.pin['memberCount'],'siteUnchanged':True,'downloadNs':1,'unpackNs':1,'elapsedNs':100,'results':items}
            target=p/'result.json';target.write_text(json.dumps(obj));paths.append(target)
        return paths
    def test_complete_serial_vs_shards(self):
        report=b.compare(PLAN,self.ident,self.results(),self.pin);self.assertEqual(report['suiteCount'],70);self.assertEqual(report['serialLocalElapsedNs'],100);self.assertEqual(report['maxShardLocalElapsedNs'],100)
    def test_fail_closed_lane_mutations(self):
        for variant in ('omission','duplicate','failure','tamperedlog','wrongmember','wrongsha','wrongrun','changedsite','negative'):
            paths=self.results();r=b.load(paths[1]);x=r['results'][0]
            if variant=='omission':r['results'].pop()
            if variant=='duplicate':paths[2]=paths[1]
            if variant=='failure':x['returncode']=4
            if variant=='tamperedlog':(paths[1].parent/'logs'/(x['id']+'.log')).write_text('different')
            if variant=='wrongmember':r['memberSha256']='0'*64
            if variant=='wrongsha':r['nativeZipSha256']='0'*64
            if variant=='wrongrun':r['identity']={**self.ident,'benchmarkRun':'999'}
            if variant=='changedsite':r['siteUnchanged']=False
            if variant=='negative':r['elapsedNs']=-1
            paths[1].write_text(json.dumps(r));self.fail(b.compare,PLAN,self.ident,paths,self.pin)
    def test_workflow_no_publish_no_full_upload(self):
        import yaml
        p=HERE.parent/'.github/workflows/historical286-shadow-benchmark.yml'
        if not p.is_file():p=HERE.parent/'drafts/historical286-shadow-benchmark.yml.txt'
        y=yaml.load(p.read_text(),Loader=yaml.BaseLoader)
        self.assertEqual(y['on'],{'pull_request':{'types':['labeled']}});self.assertEqual(y['permissions'],{'contents':'read'})
        self.assertEqual(y['jobs']['historical']['permissions'],{'contents':'read','actions':'read'})
        self.assertEqual(y['jobs']['historical']['strategy']['matrix']['lane'],['serial','1','2','3','4'])
        for j in y['jobs'].values():
            self.assertEqual(j['runs-on'],'ubuntu-24.04')
            for x in j['steps']:
                if 'uses' not in x:continue
                self.assertRegex(x['uses'],r'@[0-9a-f]{40}$')
                self.assertNotIn('deploy-pages',x['uses']);self.assertNotIn('upload-pages-artifact',x['uses'])
                if x['uses'].startswith('actions/upload-artifact@'):
                    self.assertEqual(x['with']['retention-days'],'1');self.assertNotIn('native.zip',x['with']['path']);self.assertNotIn('artifact.tar',x['with']['path'])
if __name__=='__main__':unittest.main(verbosity=2)

