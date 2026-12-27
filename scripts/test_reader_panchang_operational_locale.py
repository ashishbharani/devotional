"""Source-only localization contract; no scripture or calculation changes."""
import ast
import json
from pathlib import Path
from html.parser import HTMLParser
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
dictionary = json.loads((ROOT / "docs/assets/i18n.json").read_text(encoding="utf-8"))
section = next(s for s in dictionary["sections"] if s["name"] == "Reader catalogue and Panchang startup status")
keys = section["keys"]
locales = list(dictionary["localeNames"])
assert len(keys) == len(set(keys)) == 38
assert set(locales) == set(section["values"]) and len(locales) == 10
for key_index, key in enumerate(keys):
    en = section["values"]["en"][key_index]
    params = sorted(re.findall(r"\{([A-Za-z][A-Za-z0-9]*)\}", en))
    for locale in locales:
        actual = section["values"][locale][key_index]
        assert actual.strip(), (key, locale)
        assert sorted(re.findall(r"\{([A-Za-z][A-Za-z0-9]*)\}", actual)) == params, (key, locale)
        if locale != "en":
            assert actual != en, (key, locale, "copied English is not a localized label")
all_keys = [k for s in dictionary["sections"] for k in s["keys"]]
assert len(all_keys) == len(set(all_keys)), "No existing interface key shadowed"
assert len(next(s for s in dictionary["sections"] if s["name"] == "Find dynamic status and explicit favourites recovery")["keys"]) == 28
i18n = (ROOT / "docs/javascripts/abp-i18n.js").read_text(encoding="utf-8")
fallback = i18n.split("const FALLBACK = {\n", 1)[1].split("\n  };", 1)[0]
for i,key in enumerate(keys):
    text = re.search(r"^\s*" + key + r":\s*(\"(?:\\.|[^\"\\])*\")\s*,",fallback,re.M)
    assert text and json.loads(text.group(1)) == section["values"]["en"][i], (key, "offline English fallback")
reader = (ROOT / "docs/javascripts/hdc-reader-catalogue.js").read_text(encoding="utf-8")
panchang = (ROOT / "docs/javascripts/abp-panchang.js").read_text(encoding="utf-8")
hook = (ROOT / "hooks/reader_books.py").read_text(encoding="utf-8")
for key in keys: assert any(key in text for text in (reader,panchang,hook)), f"unused operational key {key}"
tree=ast.parse(hook)
fragments=[node.value for node in ast.walk(tree) if isinstance(node,ast.Constant)
           and isinstance(node.value,str) and '<form class="hdc-library-guide hdc-reader-catalogue-filter"' in node.value]
assert len(fragments)==1
class Form(HTMLParser):
    def __init__(self,text):
        super().__init__();self.forms=[];self.selects={};self.current=None;self.feed(text)
    def handle_starttag(self,tag,pairs):
        attrs=dict(pairs)
        if tag=="form":self.forms.append(attrs)
        if tag=="select":
            key=next(k for k in attrs if k.startswith("data-reader-catalogue-"))
            self.current=key;self.selects[key]=[]
        if tag=="option" and self.current:self.selects[self.current].append(attrs["value"])
    def handle_endtag(self,tag):
        if tag=="select":self.current=None
markup=Form(fragments[0])
assert markup.forms[0]["role"]=="search" and "hidden" in markup.forms[0]
assert markup.selects=={"data-reader-catalogue-language":[""],
  "data-reader-catalogue-translation":["","some"],
  "data-reader-catalogue-recording":["","partial","separate","unavailable"]}
for path in ("hdc-reader-catalogue.js","abp-panchang.js","abp-i18n.js"):
    subprocess.run(["node","--check",str(ROOT/"docs/javascripts"/path)],check=True)
# Names use the browser's locale data rather than rewriting source codes.
# English authored labels retain the existing wording and order.
script = """
const names=['sa','awa','ta','mr','as','ml','en','hi','gu','bn','pa','te','kn'];
const locales=['en','hi','mr','gu','bn','pa','te','kn','ml','ta'];
for (const locale of locales) {
  const local=new Intl.DisplayNames([locale],{type:'language',fallback:'none'});
  for (const code of names) if (!local.of(code)) throw Error(locale+' '+code);
}
console.log('PASS 130 actual Node ICU language labels (10 locales × 13 canonical codes)');
"""
subprocess.run(["node","--input-type=module","-e",script],check=True)
# Critical binding isolation: boot label child won't re-translate the outer
# live region after the calculation app owns the status. Reader title/ID
# assembly and read-only storage path remain unchanged.
assert 'status.replaceChildren(message)' in panchang and 'message.dataset.panchangBootMessage = ""' in panchang
assert 'bootText(message, key, fallback)' in panchang and 'setMessageText(status' not in panchang
assert 'bootText(retry, "panchangBootRetry"' in panchang
assert 'notice.focus({ preventScroll: true })' in panchang
assert 'localStorage.getItem("hdc-reader-v1")' in reader and not re.search(r'localStorage\.(setItem|removeItem|clear)\(',reader)
assert 'exact.hash = entry.id' in reader
assert 'new Option(reviewed ? "At least one in " + label : label, code)' in reader
assert 'signal:catalogueController.signal' in reader
assert 'data-i18n-aria="readerCatalogueSearchAria"' in hook
assert 'data-i18n-placeholder="readerCataloguePlaceholder"' in hook
print("PASS 38 operational keys ×10 = 380 values, exact placeholders, offline fallbacks, static UI/aria hooks, safe boot status and stable reading state; linguistic review not independently certified.")

shortcuts = next(s for s in dictionary["sections"] if s["name"] == "Reader chapter shortcuts")
assert shortcuts["keys"] == ["readerShortcuts", "readerShortcutFirst", "readerShortcutListen", "readerShortcutSources"]
assert set(shortcuts["values"]) == set(locales)
for locale, labels in shortcuts["values"].items():
    assert len(labels) == 4 and len(set(labels)) == 4
    for i, label in enumerate(labels):
        assert label.strip() and "{" not in label and ("<" not in label)
        if locale != "en":
            assert label != shortcuts["values"]["en"][i]
for i,key in enumerate(shortcuts["keys"]):
    found = re.search(r"^\s*" + key + r":\s*(\"(?:\\.|[^\"\\])*\")\s*,",fallback,re.M)
    assert found and json.loads(found.group(1)) == shortcuts["values"]["en"][i]
css = (ROOT / "docs/stylesheets/practice.css").read_text(encoding="utf-8")
assert css.count('nav[data-reader-shortcuts]') == 4
assert 'nav[aria-label="Reading shortcuts"]' not in css
assert 'min-block-size:44px;min-inline-size:44px' in css
assert 'nav[data-reader-shortcuts] a:focus-visible' in css
# Run the existing exact all-chapter authored targets contract, now requiring stable selectors and keyed text.
subprocess.run([sys.executable,str(ROOT/"scripts/test_reader_shortcut_targets.py")],check=True)
print("PASS four Reader shortcut keys ×10 = 40 interface values; exact fallback, stable markup and CSS, all chapter targets. Linguistic review not independently certified.")
