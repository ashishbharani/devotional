"""Synthetic local staging bundle contract; no Firebase network or account."""
import base64
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from firebase_staging_account_bundle import (
    NAMES, PINS, ORIGIN, PROJECT, CACHE, bundle, config_checked,
    git_blob, replace_page, stage, worker_rewrite, FIND_PRELOAD, find_preload,
)

ROOT=Path(__file__).resolve().parents[1]
CONFIG={
    "projectId":PROJECT,"authDomain":PROJECT+".firebaseapp.com",
    "storageBucket":PROJECT+".firebasestorage.app","messagingSenderId":"123456789",
    "appId":"1:123456789:web:abcdef0123","apiKey":"synthetic_fixture_only_123456",
}
ASSETS={n:(ROOT/"docs/javascripts"/n).read_bytes() for n in NAMES}
def shell_html(prefix="../javascripts/"):
    return '<html><head>'+''.join(f'<script src="{prefix}{n}"></script>\n' for n in NAMES)+'</head></html>'
def worker():
    # Use the actual predecessor template with bounded fixture shell values.
    text=(ROOT/"hooks/sw.template.js").read_text(encoding="utf-8")
    return (text.replace("__UDHC_VERSION__","aaaaaaaaaaaa")
        .replace("__UDHC_SHELL__",json.dumps(["","favourites/"]+["javascripts/"+n for n in NAMES],separators=(",",":")))
        .replace("__HDC_PRACTICE_GRAPH__","{}").replace("__UDHC_READER_BOOKS__","[]"))

class TestStaging(unittest.TestCase):
    def test_exact_hash_and_binding(self):
        path,data=bundle(ASSETS,CONFIG)
        self.assertEqual(path,"javascripts/firebase-account-"+hashlib.sha256(data).hexdigest()+".js")
        self.assertEqual(bundle(ASSETS,dict(reversed(list(CONFIG.items())))),(path,data))
        self.assertIn(b'location.origin === "http://localhost:18763"',data)
        self.assertNotIn(b"window.abpFirebaseConfig",data)
        self.assertIn(b"if (window.abpFirebase || window.abpFavourites) return",data)
        guest_path,guest=bundle(ASSETS,CONFIG,guest=True)
        self.assertNotEqual(path,guest_path)
        self.assertIn(b"const config = {};",guest)
        self.assertNotIn(CONFIG["apiKey"].encode(),guest)
        self.assertEqual(git_blob(ASSETS[NAMES[0]]),PINS[NAMES[0]])

    def test_wrong_project_analytics_or_source_rejected(self):
        for c in [dict(CONFIG,projectId="udhc-devotional"),dict(CONFIG,authDomain="evil.invalid"),
                  dict(CONFIG,measurementId="G-TEST"),dict(CONFIG,appId="broken"),
                  dict(CONFIG,apiKey="short")]:
            with self.subTest(c=sorted(c)):
                with self.assertRaises(ValueError): config_checked(c)
        bad=dict(ASSETS); bad[NAMES[1]]+=b"\n"
        with self.assertRaises(ValueError): bundle(bad,CONFIG)

    def test_exact_adjacent_sequence_and_negative_html(self):
        path,data=bundle(ASSETS,CONFIG)
        sri="sha256-"+base64.b64encode(hashlib.sha256(data).digest()).decode()
        guest_path,guest=bundle(ASSETS,CONFIG,guest=True)
        guest_sri="sha256-"+base64.b64encode(hashlib.sha256(guest).digest()).decode()
        entries=[(path,sri),(guest_path,guest_sri)]
        old=shell_html();new,changed=replace_page(old,entries)
        self.assertTrue(changed)
        self.assertEqual(new.count("<script"),2)
        self.assertLess(new.index(path),new.index(guest_path))
        self.assertIn('src="../'+path+'" integrity="'+sri+'" crossorigin="anonymous"',new)
        self.assertEqual(replace_page("<html>literal home</html>",entries),("<html>literal home</html>",False))
        for bad in [old.replace(NAMES[0],NAMES[1]),old.replace(NAMES[2],"other.js"),
                    old.replace('</script>\n','</script><p>interrupt</p>\n',1),
                    old.replace('</head>','<script src="../javascripts/'+NAMES[3]+'"></script></head>'),
                    old.replace('src="../javascripts/'+NAMES[3],'src="../../javascripts/'+NAMES[3])]:
            with self.assertRaises(ValueError): replace_page(bad,entries)

    def test_exact_released_find_preload(self):
        path,data=bundle(ASSETS,CONFIG)
        guest_path,guest=bundle(ASSETS,CONFIG,guest=True)
        entries=[(path,"sha256-"+base64.b64encode(hashlib.sha256(data).digest()).decode()),
                 (guest_path,"sha256-"+base64.b64encode(hashlib.sha256(guest).digest()).decode())]
        old=shell_html().replace("<head>","<head>"+FIND_PRELOAD)
        new,changed=replace_page(old,entries,"find/index.html")
        self.assertTrue(changed)
        self.assertEqual(new.count(find_preload(entries)),1)
        self.assertNotIn(FIND_PRELOAD,new)
        self.assertEqual(new.count("<script"),2)
        for bad in [old.replace(FIND_PRELOAD,""),old.replace(FIND_PRELOAD,FIND_PRELOAD*2),
                    old.replace(FIND_PRELOAD,FIND_PRELOAD.replace('media="(scripting: enabled)"','')),
                    old.replace(FIND_PRELOAD,FIND_PRELOAD+'<script src="../javascripts/abp-firebase-config.js"></script>')]:
            with self.assertRaises(ValueError): replace_page(bad,entries,"find/index.html")
        with self.assertRaises(ValueError): replace_page(old,entries,"favourites/index.html")
    def test_actual_worker_shape_and_no_alias(self):
        path,data=bundle(ASSETS,CONFIG); sri="sha256-"+base64.b64encode(hashlib.sha256(data).digest()).decode()
        guest_path,guest=bundle(ASSETS,CONFIG,guest=True)
        entries=[(path,sri),(guest_path,"sha256-"+base64.b64encode(hashlib.sha256(guest).digest()).decode())]
        old=worker();new=worker_rewrite(old,entries,"bbbbbbbbbbbb")
        self.assertIn('const VERSION = "bbbbbbbbbbbb";',new)
        self.assertIn(path,new);self.assertIn(sri,new);self.assertIn(CACHE,new)
        self.assertIn('if (!(await verify(response))) return Response.error()',new)
        self.assertIn('await accountRetained.put(accountURL,accountResponse.clone())',new)
        for name in NAMES: self.assertIn("javascripts/"+name,new)
        with self.assertRaises(ValueError): worker_rewrite(new,entries,"cccccccccccc")

    def test_disposable_stage_and_legacy_retention(self):
        with tempfile.TemporaryDirectory() as d:
            site=Path(d)/"firebase-private-staging-site"
            js=site/"javascripts";js.mkdir(parents=True)
            for n,data in ASSETS.items(): (js/n).write_bytes(data)
            (site/"sw.js").write_text(worker(),encoding="utf-8")
            for path in ["favourites/index.html","reader/gita/chapter-1/index.html"]:
                page=site/path;page.parent.mkdir(parents=True)
                html=shell_html()
                if path.startswith("reader/"):
                    html=html.replace("</head>",'<meta name="hdc-reader-release" content="aaaaaaaaaaaa"></head>')
                page.write_text(html,encoding="utf-8")
            home=site/"index.html"; home.write_text("<html>literal home</html>",encoding="utf-8")
            with self.assertRaises(ValueError):stage(site,CONFIG,"https://ashishbharani.github.io")
            receipt=stage(site,CONFIG,ORIGIN)
            self.assertEqual(receipt["account_routes"],2)
            self.assertEqual(home.read_text(),"<html>literal home</html>")
            for n in NAMES: self.assertEqual((js/n).read_bytes(),ASSETS[n])
            self.assertIn(receipt["worker_version"],(site/"reader/gita/chapter-1/index.html").read_text())
            self.assertEqual(len(receipt["bundles"]),2)
            for entry in receipt["bundles"]: self.assertTrue((site/entry["path"]).is_file())
            with self.assertRaises(ValueError):stage(site,CONFIG,ORIGIN)

if __name__=="__main__":unittest.main()
