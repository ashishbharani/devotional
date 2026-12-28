import copy,json,os,unittest
from pathlib import Path
from unittest.mock import patch
import pr_qualification as p

class PRQualification(unittest.TestCase):
    def setUp(self):
        self.env={**p.PROFILE,"GITHUB_SHA":"a"*40,"PR_SOURCE_HEAD":"b"*40,"GITHUB_RUN_ID":"123","GITHUB_RUN_ATTEMPT":"2"}
        self.ctx=p.context(self.env)
        self.ident={"artifact_id":"42","artifact_digest":"c"*64,"manifest_sha":"d"*64,"archive_sha":"e"*64}
        self.meta={"id":42,"name":p.name(self.ctx),"expired":False,"digest":"sha256:"+"c"*64,
                   "workflow_run":{"id":123,"head_sha":"b"*40}}
        self.receipts={l:p.qr.canonical(p.receipt(l,self.ctx,self.ident)) for l in p.RANGES}
    def test_original_commands_and_partition(self):
        p.verify_inventory(Path(".github/workflows/check.yml"))
        self.assertEqual([len(p.ids(l)) for l in p.RANGES],[5,16,36,34])
        self.assertEqual(sum((p.ids(l) for l in p.RANGES),[]),list(range(1,92)))
        self.assertEqual(len(set(p.COMMANDS)),91)
        with patch.object(p,"RANGES",{**p.RANGES,"b":(21,57)}):
            with self.assertRaises(ValueError):p.verify_inventory(Path(".github/workflows/check.yml"))
        with patch.object(p,"COMMANDS",p.COMMANDS[:-1]):
            with self.assertRaises(ValueError):p.verify_inventory(Path(".github/workflows/check.yml"))
    def test_profile_and_identifiers_fail_closed(self):
        for key,value in [("GITHUB_SHA","abc"),("PR_SOURCE_HEAD","wrong"),("GITHUB_RUN_ID","0"),
                          ("GITHUB_RUN_ATTEMPT","bad"),("HDC_READER_ADDITIONS","0"),("SITE_URL","https://example.com")]:
            with self.subTest(key=key),self.assertRaises(ValueError):p.context({**self.env,key:value})
    def test_pr_merge_checkout_distinguished_from_source_head(self):
        self.assertNotEqual(self.ctx["checkout"],self.ctx["source_head"])
        p.bind_metadata(self.ctx,self.ident,self.meta)
        for key,value in [("id",43),("name","wrong"),("expired",True),("digest","sha256:"+"f"*64),("workflow_run",{"id":124,"head_sha":"b"*40}),("workflow_run",{"id":123,"head_sha":"a"*40})]:
            with self.subTest(key=key,value=value),self.assertRaises(ValueError):p.bind_metadata(self.ctx,self.ident,{**self.meta,key:value})
    def test_every_lane_and_artifact_bound(self):
        p.validate_receipts(self.receipts,self.ctx,self.ident)
        for lane in p.RANGES:
            for field,value in [("ids",[]),("lane","wrong"),("context",{**self.ctx,"attempt":"1"}),
                                ("context",{**self.ctx,"profile":{}}),("artifact",{**self.ident,"artifact_id":"43"}),
                                ("artifact",{**self.ident,"archive_sha":"f"*64})]:
                wrong=json.loads(self.receipts[lane]);wrong[field]=value
                with self.subTest(lane=lane,field=field,value=value),self.assertRaises(ValueError):
                    p.validate_receipts({**self.receipts,lane:p.qr.canonical(wrong)},self.ctx,self.ident)
        with self.assertRaises(ValueError):p.validate_receipts({k:v for k,v in self.receipts.items() if k!="b"},self.ctx,self.ident)
        with self.assertRaises(ValueError):p.validate_receipts({**self.receipts,"a":self.receipts["b"]},self.ctx,self.ident)
    def test_manifest_requires_prepare_and_exact_context(self):
        site_ctx={"commit":self.ctx["checkout"],"run":"123","attempt":"2"}
        m={"context":self.ctx,"prepared":p.ids("prepare"),"site":{"version":1,"context":site_ctx,
            "artifact":p.qr.artifact_name(site_ctx),"files":{"index.html":{"size":1,"sha256":"f"*64}},"dirs":[]}}
        p.validate_manifest(m,self.ctx)
        for kind in ("prepare","profile","old-run","site-id","path"):
            bad=copy.deepcopy(m)
            if kind=="prepare":bad["prepared"]=[1,2,3,4]
            if kind=="profile":bad["context"]["profile"]["HDC_ROUND1_PREVIEW"]="0"
            if kind=="old-run":bad["context"]["run"]="122"
            if kind=="site-id":bad["site"]["context"]["commit"]="b"*40
            if kind=="path":bad["site"]["files"]["../escape"]=bad["site"]["files"].pop("index.html")
            with self.subTest(kind=kind),self.assertRaises(ValueError):p.validate_manifest(bad,self.ctx)

if __name__=="__main__":unittest.main()
