"""Build the Darshan chooser from the exact, already-approved Gallery inventory."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from hooks.devotional_artwork import _artwork_collection, CATEGORY_1_PROFILE_PREFIX

# Explicit quick choices, not inferred religious identities or rankings.
GANAPATI = ("ganesha", "ekadanta-ganapati", "mahaganapati", "mayureshvara-ganapati",
            "dhumravarna-ganapati", "uchchhishta-ganapati")
QUICK = ("vishnu", "lakshmi", "shiva-mahesh", "parvati", "durga", "hanuman", "krishna",
         "rama", "sita", "radha", "saraswati", "brahma", "kartikeya-murugan", "kali",
         "ayyappa", "dattatreya", "annapurna", "surya", "venkateshwara-balaji-srinivasa",
         "jagannath", "vitthal-pandurang", "narasimha", "matsya-avatara", "kurma-avatara",
         "varaha", "vamana-avatara", "parashurama", "balarama-balabhadra", "dashavatara",
         "satyanarayana-vishnu", "padmanabha", "ranganatha-rangaraja", "ashtalakshmi-eight-forms",
         "lakshmi-narasimha-vishnu-vishnu-lakshmi-and-forms", "nataraja", "dakshinamurti",
         "ardhanarishvara", "bhairava", "vaishno-devi", "navadurga-shailaputri",
         "navadurga-brahmacharini", "navadurga-chandraghanta", "navadurga-kushmanda",
         "navadurga-skandamata", "navadurga-katyayani", "navadurga-kalaratri",
         "navadurga-mahagauri", "navadurga-siddhidatri")

def inventory(site):
    site = Path(site)
    rows = []
    for entry in _artwork_collection():
        slug = entry["catalogue"]
        gallery = f"tools/art-gallery/{entry['gallery']}/"
        prayers = f"{CATEGORY_1_PROFILE_PREFIX}{slug}/"
        detail = (site / gallery / "index.html").read_text(encoding="utf-8")
        if not (site / prayers / "index.html").is_file():
            raise ValueError("Missing exact devotional works route: " + prayers)
        variants = []
        def add(kind, root, label):
            src = root + "-1254.webp"
            small = root + "-640.webp"
            if src not in detail or not (site / src).is_file() or not (site / small).is_file():
                raise ValueError("Artwork version missing from approved gallery detail: " + src)
            variants.append({"kind": kind, "src": src, "small": small, "label": label})
        if entry.get("featured"):
            add("Lifelike artwork", "assets/images/deity-gallery/" + entry["featured"], entry["title"])
        add("New artwork" if entry["original"] else "Devotional artwork",
            "assets/images/deity-gallery/" + slug, entry["title"])
        if entry["original"]:
            original_slug, original_label = entry["original"]
            add("Original artwork", "assets/images/deities/" + original_slug, original_label)
        rows.append({"id": slug, "title": entry["title"], "gallery": gallery, "prayers": prayers,
                     "variants": variants})
    by_id = {row["id"]: row for row in rows}
    if len(by_id) != len(rows) or not set(GANAPATI + QUICK) <= by_id.keys():
        raise ValueError("Darshan quick-choice identities differ from the approved gallery")
    # The complete original Gallery inventory remains accessible; only display grouping changes.
    rest = sorted((row["id"] for row in rows if row["id"] not in GANAPATI + QUICK),
                  key=lambda slug: by_id[slug]["title"].casefold())
    return {"groups": [
        {"label": "Ganesha and Ganapati forms", "items": [by_id[slug] for slug in GANAPATI]},
        {"label": "Quick choices", "items": [by_id[slug] for slug in QUICK]},
        {"label": "All other deities and forms", "items": [by_id[slug] for slug in rest]},
    ]}

def write_inventory(site):
    data = json.dumps(inventory(site), ensure_ascii=False, separators=(",", ":")).encode()
    if len(data) > 200_000:
        raise ValueError("Darshan artwork catalogue exceeds its on-demand transport budget")
    (Path(site) / "assets/darshan-artworks.json").write_bytes(data)
    return data
