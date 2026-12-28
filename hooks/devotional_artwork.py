"""Gallery of portraits with explicit owner approval in DEITY_ARTWORK.md."""
import json
import re
from functools import lru_cache
from html import escape
from pathlib import Path

from hooks.deity_art import APPROVED


_LIFELIKE_VARIANTS = {
    "venkateshwara-balaji-srinivasa": "venkateshwara-balaji-srinivasa-lifelike-2026-12-21",
}
_OWNER_GENERATED = {
    "goda-devi-andal", "bhudevi-bhumi", "ekadanta-ganapati", "mahaganapati",
    "padmanabha", "lakshmi-hayagriva", "lakshmi-narasimha-vishnu-vishnu-lakshmi-and-forms",
    "varadaraja-vishnu",
    "khandoba-malhari-martanda",
    "matsya-avatara",
    "kurma-avatara",
    "vamana-avatara",
    "navadurga-shailaputri",
    "navadurga-brahmacharini",
    "navadurga-chandraghanta",
    "navadurga-kushmanda",
    "navadurga-skandamata",
    "navadurga-katyayani",
    "navadurga-kalaratri",
    "navadurga-mahagauri",
    "navadurga-siddhidatri",
    "mayureshvara-ganapati",
    "padmavati-thayar-tiruchanur",
    "ranganayaki-thayar-srirangam",
    "rukmini",
    # Individually reviewed and explicitly accepted on 26 December 2026.
    "kamalamba-tiruvarur",
    "vikhanasa",
    "narada",
    "madurai-veeran",
    "kathavarayan",
    "devasena",
    "annanmar-swamigal-ponnar-shankar",
    "saptashrungi-devi",
    "mumbadevi-mumbai-gramadevi",
    "jeen-mata-jeen-bhavani",
    "meldi-mata-meladi-mata",
    "sikotar-mata",
    "dadhimati-mata",
    "ashapura-mata",
    "rani-bhatiyani-jasol-majisa",
    "batuka-bhairava",
    "shanmukha",
    "tara-tarini-devi",
    "mogal-mata-mogal-maa",
    "dashama-dasha-mata",
    "bhramaramba",
    "jagaddhatri-devi",
    "umiya-mata-umiya-mataji",
    "anasuya-devi-dattatreya-janani",
    "valli-murugan-consort",
    # Second owner-reviewed batch accepted 26 December 2026.
    "harsiddhi-harsidhi-mata",
    "angalamman-melmalayanur-angalamman",
    "jnanaprasunamba",
    "akhilandeshwari-tiruvanaikaval",
    "garbha-rakshambika-thirukarukavur",
    "vasavi-kanyaka-parameshwari",
    "kashi-vishalakshi-devi",
    "sankata-devi-kashi",
    "arbudabhagavati-arbuda-mata-mount-abu",
    "anagha-devi",
    "indrakshi-devi",
    "shivakamasundari",
    "shulini-durga",
    "abhirami-amman",
    "apitakuchamba",
    "vimala-devi-puri",
    "bhramari-devi",
    "vaishnavi-devi",
    "sundararaja",
    "naga-devata",
    "dandayudhapani",
    "satyanarayana-vishnu",
    "indrani-devi",
    "tripureswari-matabari",
    # Third owner-reviewed batch accepted 26 December 2026.
    "baan-mata-baneshwari-mata",
    "kedarnatha",
    "vachhraj-vachhara-dada",
    "amarnatha",
    "pochamma-thalli-pochamma-gramadevi",
    "maisamma-mysamma-gramadevi",
    "momai-mata-momai-maa",
    "randal-mata-rannaa-devi",
    "ankalamma-ankamma-thalli",
    "nookalamma-nookambika-anakapalli",
    "peddamma-thalli-jubilee-hills",
    "kashi-vishwanath",
    "gomata-gau-mata",
    "parvatavardhini-ramanatheshwari",
    "kakini-devi",
    "shakini-devi",
    "viruddhachalam-periyanayaki-amman",
    "adipuri-vadivudai-amman",
    "jambunatha",
    "atmanatha",
    "yadugirinayaki-thayar-melkote",
    "dhumravarna-ganapati",
    "banashankari-shakambhari",
    "maihar-sharda-devi-madhya-pradesh",
    "govindaraja-vishnu",
    # Owner-reviewed batch 4 accepted 26 December 2026.
    "varaha-vishnu-vishnu-lakshmi-and-forms",
    "alamelu-manga-lakshmi-vishnu-lakshmi-and-forms",
    "venkateshwara-vishnu-vishnu-lakshmi-and-forms",
    "krishna-vittala-krishna-vittala",
    "chandrabhaga-river-pandharpur",
    "dharma-thakur",
    "vankal-mata-vankeshwari-mata",
    "aghoramurti",
    "samaleswari-samalei-mata",
    "panjurli-panjarli-daiva",
    "pottan-theyyam",
    "kathivanoor-veeran-manthappan",
    "muchilottu-bhagavathy",
    "sammakka-sammakka-thalli",
    "saralamma-sarakka-mata",
    "kalahastishvara",
    "kumbheshwara",
    "chandralamba-devi",
    "ashtalakshmi-eight-forms",
    "sarayu-river-devi",
    "mundeshwari-devi-kaimur",
    "baba-mastnath-asthal-bohar",
    "mahasu-devta-jaunsar-bawar",
    "vishnu-chakrapani",
    "vishnu-gadadhara",
    # Owner-reviewed batch 5 accepted 26 December 2026.
    "tapi-tapti-river",
    "pinakini-river",
    "tunga-tungabhadra-river",
    "krishna-krishnaveni-river-devi",
    "tamraparni-river-devi-tamil-nadu",
    "karatoya-river-devi-north-bengal",
    "payoshni-river-devi-vidarbha",
    "mandakini-river",
    "vishvamitri-river-devi",
    "vetravati-river-devi",
    "uttarakhand-nanda-devi-jagar",
    "naina-devi-bilaspur",
    "danteshwari-bastar",
    "bamleshwari-dongargarh",
    "yogeshwari-devi-ambajogai-kuladevi",
    "kalubai-devi-mandhardevi",
    "mohata-devi-pathardi",
    "tiruvuttarakosamangai-mangaleswari",
    "kantimati-amman-tirunelveli",
    "huligemma-devi-huligamba",
    "jayanti-shaktipeeth-nartiang",
    "katyayani",
    "parashakti",
    "devi-shakti",
    "dakshina-devi",
    # Sixth owner-reviewed batch accepted 26 December 2026.
    "akhilandeshwari-devi-devi-shakti",
    "manikeswari-manikeshvari-mata",
    "patan-devi-patneshwari",
    "mhasoba-mhaskoba-gramadevata",
    "poleramma-poleramma-thalli",
    "tirupati-gangamma-tatayyagunta-gangamma",
    "navdurga-of-madkai-shree-navdurga-saunsthan",
    "saptamatrikas-seven-mother-goddesses",
    "maharajni-rajarajeshwari",
    "machail-chandi-mata-paddar",
    "pingla-mata-jammu",
    "thillai-sivakami-amman",
    "puduvai-tripurasundari",
    "tiruveezhimizhalai-azhagiyamamullai-amman",
    "sornapuri-ambikai",
    "tirukokarnam-periyanayaki",
    "animamalar-mangai-thayar-tiruneermalai",
    "ekvira-aai-karla-kuladevi",
    "aram-valartta-nayaki",
    "neelayadakshi-shakti",
    "brihadeeswari-shakti",
    "naganatha-shiva",
    "panchanana",
    "sharika-devi",
    "muthyalamma-thalli-muthyalamma",
    # Seventh owner-reviewed batch accepted 26 December 2026.
    "bahu-river-devi",
    "balambika-shakti",
    "bhumiyal-devta",
    "badari-devi",
    "badari-devi-and-badrinath-kshetra",
    "bhadariya-rai-aayal-mata",
    "khinvaj-khiwaj-mata",
    "mundal-mata-brahmani-mundal-mata",
    "suswani-sushwani-mata",
    "nagnechi-nagnechiyan-mata",
    "domakonda-chamundeshwari",
    "sarthal-shristhala-devi",
    "devi-talab-mandir-jalandhar",
    "tripurmalini-mata-jalandhar",
    "kartavirya-arjuna",
    "dharma-devata-varaha-purana",
    "jogulamba-devi-alampur",
    "baali-bali-theyyam",
    "kunjikoran-korachan-theyyam",
    "makkam-bhagavathy-kadangot-makkam",
    "marakkalathamma-marakalathamma",
    "neeliyar-bhagavathy-neeli",
    "thottumkara-bhagavathy",
    "moovalam-kuzhichamundi-chamundi-theyyam",
    "vainya-river-devi",
    # Eighth owner-reviewed batch accepted 26 December 2026.
    "rajrappa-chhinnamastika-jharkhand",
    "mallaraya-daiva",
    "kantana-atikari-daiva",
    "aippalli-daivam",
    "madayi-karikurikkal-karikurikkal",
    "mahamari-devi",
    "dharma-devi",
    "manikya-devi",
    "lekhini-devi",
    "mahasiddhi-devi",
    "mahabuddhi-devi",
    "parabrahma",
    "thoothukudi-bhagampiriya-amman",
    "koovalur-maragathavalli",
    "muktipurastha-devi-malabar",
    "guhyeshwari-devi-kathmandu",
    "dashamahavidya-collective",
    "uchchhishta-ganapati",
    "tamraparni-river-devi",
    "vedic-devatas-collective",
    "sacred-regional-river-deities",
    "sacred-rivers-devotional-compositions",
    "river-mahatmyas-and-sacred-tirthas",
    "sacred-mountain-deities",
    "regional-kumaon-garhwal-kula-grama-deities",
}
# Keep the original provenance wording for audit; visitor-facing generic policy
# is already in Disclaimer clauses 26–27 and the public Editorial and AI Policy.
_ART_CREDIT = ("Owner-approved AI-generated devotional illustration. An artistic interpretation, not a "
               "photograph or certified reproduction of a temple idol. Check the site's terms before reuse.")

SELECTION = (
    ("Devi", (
        ("DURGA", "Full-colour portrait of Maa Durga."),
        ("SARASWATI", "Portrait of Maa Saraswati."),
        ("LAKSHMI", "Portrait of Maa Lakshmi."),
    )),
    ("Shiva and Ganesha", (
        ("SHIVA / MAHESH", "Portrait of Lord Shiva."),
        ("GANESHA", "Portrait of Shri Ganesha."),
        ("NATARAJA", "Lord Shiva in the approved classical dance pose."),
    )),
    ("Vishnu and his avatars", (
        ("VISHNU", "Portrait of Lord Vishnu."),
        ("RAMA", "Portrait of Lord Rama."),
        ("KRISHNA", "Portrait of Lord Krishna."),
        ("NARASIMHA", "Narasimha depicted in his peaceful Yoga form."),
    )),
)


def _gallery_card_id(slug):
    return f"gallery-card-{slug}"


def _gallery_card_open(slug):
    return f'<figure id="{_gallery_card_id(slug)}" class="dhc-art-return-target" tabindex="-1">'


def _gallery_back_link(slug):
    return f"[Back to Devotional Art Gallery](../index.md#{_gallery_card_id(slug)})"


def _existing_pages():
    gallery = [
        "# Devotional Art Gallery",
        "Browse owner-approved digital devotional illustrations by subject. Each portrait has a full artwork view and credit.",
    ]
    views = []
    for group, works in SELECTION:
        gallery.extend((f"## {group}", '<div class="dhc-art-grid">'))
        for identity, description in works:
            slug, title = APPROVED[identity]
            name, caption = escape(title), escape(description)
            thumb = f"../../assets/images/deities/{slug}-640.webp"
            full = f"../../../assets/images/deities/{slug}-1254.webp"
            gallery.append(
                f'{_gallery_card_open(slug)}<img src="{thumb}" alt="Devotional illustration of {name}" '
                f'width="640" height="640" loading="lazy" decoding="async">'
                f'<figcaption><a class="abp-btn" href="{slug}/">View {name}</a><p>{caption}</p></figcaption></figure>'
            )
            views.append((f"tools/art-gallery/{slug}/index.md", title, f"""# {title}

{_gallery_back_link(slug)}

<figure class="dhc-art-view">
<img src="{full}" srcset="../../../assets/images/deities/{slug}-640.webp 640w, {full} 1254w" sizes="(max-width: 700px) calc(100vw - 48px), 1254px" width="1254" height="1254" decoding="async" alt="Devotional illustration of {name}">
<figcaption>{caption} Devotional illustration.</figcaption>
</figure>

[Read the Disclaimer &amp; Terms of Access](../../../disclaimer.md)

<section class="hdc-practice dhc-art-detail" aria-labelledby="art-detail-heading" data-art-detail hidden>
<h2 id="art-detail-heading">Artwork detail</h2>
<p id="art-detail-help">Choose a zoom level, then swipe within the artwork or focus it and use the arrow keys to pan.</p>
<label>Artwork zoom <select data-art-scale><option value="100">100%</option><option value="150">150%</option><option value="200">200%</option></select></label>
<div class="dhc-art-stage" role="region" aria-label="Pannable artwork" aria-describedby="art-detail-help" tabindex="0">
<img src="{full}" width="1254" height="1254" alt="Detail of the devotional illustration of {name}">
</div>
<p data-art-status role="status"></p>
</section>
"""))
        gallery.append("</div>")
    yield "tools/art-gallery/index.md", "Devotional Art Gallery", "\n\n".join(gallery)
    yield from views


def _artwork_collection():
    values = json.loads(Path(__file__).with_name("deity_gallery_collection.json").read_text(encoding="utf-8"))
    gallery_slugs = set()
    catalogue_slugs = set()
    for entry in values:
        gallery, catalogue = entry["gallery"], entry["catalogue"]
        if any(not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) for slug in (gallery, catalogue)):
            raise ValueError("Invalid gallery slug")
        if "ganesha" in (gallery, catalogue) and (gallery, catalogue, entry["original"]) != (
            "ganesha", "ganesha", list(APPROVED["GANESHA"])
        ):
            raise ValueError("The new Ganesha rendition must keep its exact original gallery mapping")
        if gallery in gallery_slugs or catalogue in catalogue_slugs:
            raise ValueError("Duplicate gallery or Category 1 destination")
        gallery_slugs.add(gallery)
        catalogue_slugs.add(catalogue)
        if "featured" in entry and (not entry["original"] or gallery != catalogue
                                    or entry["featured"] != _LIFELIKE_VARIANTS.get(catalogue)):
            raise ValueError("Unknown featured artwork variant")
        if "owner_generated" in entry and (entry["owner_generated"] is not True
                                           or catalogue not in _OWNER_GENERATED or entry["original"]):
            raise ValueError("Unknown owner-generated artwork")
        if entry["original"] and tuple(entry["original"]) not in APPROVED.values():
            raise ValueError("Unknown original artwork")
    return values


CATEGORY_1_PROFILE_PREFIX = "categories/01-deities-sub-deities-and-divine-forms/"


@lru_cache(maxsize=1)
def _category_profiles():
    return {f'{CATEGORY_1_PROFILE_PREFIX}{row["catalogue"]}/': row
            for row in _artwork_collection()}


def category_profile(group_url):
    """Return only the already-reviewed match for an exact Category 1 route."""
    return _category_profiles().get(group_url)


_LEGACY_GALLERY_SLUGS = {APPROVED[name][0] for _, works in SELECTION for name, _ in works}


def category_profile_asset(entry):
    """Use a separately approved featured variant without replacing existing files."""
    return entry.get("featured", entry["catalogue"])


def category_profile_thumbnail(entry):
    """Use the existing lightweight gallery thumbnail where one was shipped."""
    return 640 if entry["gallery"] in _LEGACY_GALLERY_SLUGS and "featured" not in entry else 256


_ADDITIONAL_ARTWORK_JUMP = (
    '<p class="dhc-art-jump"><a class="abp-btn" href="#additional-gallery-artwork">'
    'Jump to the additional artwork</a></p>'
)


def _additional_figure(entry, *, has_original):
    root = f'../../../assets/images/deity-gallery/{entry["catalogue"]}'
    title = escape(entry["title"], quote=True)
    kind = "Additional artwork" if has_original else "Devotional artwork"
    jump_target = ' id="additional-gallery-artwork" tabindex="-1"' if has_original else ""
    return f"""<figure{jump_target} class="dhc-art-view" data-gallery-edition="additional">
  <img src="{root}-640.webp" srcset="{root}-640.webp 640w, {root}-1254.webp 1254w" sizes="(max-width: 700px) 92vw, 640px" width="640" height="640" loading="lazy" decoding="async" alt="Devotional illustration of {title}">
  <figcaption>{kind} of {title}. Devotional illustration. <a href="{root}-1254.webp">Open full-size artwork of {title}</a></figcaption>
</figure>"""


def _featured_figure(entry):
    root = f'../../../assets/images/deity-gallery/{entry["featured"]}'
    title = escape(entry["title"], quote=True)
    return f"""<figure class="dhc-art-view" data-gallery-edition="featured">
  <img src="{root}-640.webp" srcset="{root}-640.webp 640w, {root}-1254.webp 1254w" sizes="(max-width: 700px) 92vw, 640px" width="640" height="640" loading="lazy" decoding="async" alt="Lifelike devotional illustration of {title}">
  <figcaption>Lifelike artwork of {title}. Devotional illustration. The raised blessing palm is an artistic variant. <a href="{root}-1254.webp">Open full-size lifelike artwork of {title}</a></figcaption>
</figure>"""


def _original_artwork_source(entry):
    slug, label = entry["original"]
    return f"../../../assets/images/deities/{slug}-1254.webp", escape(label, quote=True)


def _paired_artwork_detail(entry):
    original, original_label = _original_artwork_source(entry)
    added = f'../../../assets/images/deity-gallery/{entry["catalogue"]}-1254.webp'
    added_label = escape(entry["title"], quote=True)
    variant_option = ""
    choose_help = "Choose the original or additional artwork"
    if "featured" in entry:
        choose_help = "Choose the original, new, or lifelike artwork"
        featured = f'../../../assets/images/deity-gallery/{entry["featured"]}-1254.webp'
        variant_option = (f'\n  <option value="featured" data-art-src="{featured}" '
                          f'data-art-alt="Detail of the lifelike devotional illustration of {added_label}">Lifelike artwork</option>')
    return f"""<section class="hdc-practice dhc-art-detail" aria-labelledby="art-detail-heading" data-art-detail hidden>
<h2 id="art-detail-heading">Artwork detail</h2>
<p id="art-detail-help">{choose_help}, then a zoom level. Swipe within the artwork or focus it and use the arrow keys to pan.</p>
<label>Artwork to inspect <select data-art-edition>
  <option value="original" data-art-src="{original}" data-art-alt="Detail of the original devotional illustration of {original_label}">Original artwork</option>
  <option value="additional" data-art-src="{added}" data-art-alt="Detail of the additional devotional illustration of {added_label}">New artwork</option>{variant_option}
</select></label>
<label>Artwork zoom <select data-art-scale><option value="100">100%</option><option value="150">150%</option><option value="200">200%</option></select></label>
<div class="dhc-art-stage" style="aspect-ratio:1" role="region" aria-label="Pannable artwork" aria-describedby="art-detail-help" tabindex="0">
<img data-art-image width="1254" height="1254" decoding="async" loading="lazy" alt="Detail of the original devotional illustration of {original_label}">
</div>
<p data-art-status role="status"></p>
</section>"""


def _single_artwork_detail(entry):
    source = f'../../../assets/images/deity-gallery/{entry["catalogue"]}-1254.webp'
    label = escape(entry["title"], quote=True)
    # Identical native zoom/pan controls; a single option lazily hydrates the
    # full-size source and avoids duplicate image transport before interaction.
    return f"""<section class="hdc-practice dhc-art-detail" aria-labelledby="art-detail-heading" data-art-detail hidden>
<h2 id="art-detail-heading">Artwork detail</h2>
<p id="art-detail-help">Choose a zoom level, then swipe within the artwork or focus it and use the arrow keys to pan.</p>
<label>Artwork to inspect <select data-art-edition>
  <option value="additional" data-art-src="{source}" data-art-alt="Detail of the devotional illustration of {label}">Devotional artwork</option>
</select></label>
<label>Artwork zoom <select data-art-scale><option value="100">100%</option><option value="150">150%</option><option value="200">200%</option></select></label>
<div class="dhc-art-stage" style="aspect-ratio:1" role="region" aria-label="Pannable artwork" aria-describedby="art-detail-help" tabindex="0">
<img data-art-image width="1254" height="1254" decoding="async" loading="lazy" alt="Detail of the devotional illustration of {label}">
</div>
<p data-art-status role="status"></p>
</section>"""


def _subject_link(entry):
    title = escape(entry["title"], quote=True)
    route = entry["catalogue"]
    return f'<p><a href="../../../categories/01-deities-sub-deities-and-divine-forms/{route}/">Explore devotional works for {title}</a></p>'


def _new_subject(entry):
    title = escape(entry["title"], quote=True)
    original = entry["original"]
    sections = [f"# {title}", _gallery_back_link(entry["gallery"])]
    if original:
        slug, label = original
        label = escape(label, quote=True)
        sections.append(_ADDITIONAL_ARTWORK_JUMP)
        sections.append(f'''<figure class="dhc-art-view" data-gallery-edition="original">
  <img src="../../../assets/images/deities/{slug}-640.webp" srcset="../../../assets/images/deities/{slug}-640.webp 640w, ../../../assets/images/deities/{slug}-1254.webp 1254w" sizes="(max-width: 700px) 92vw, 640px" width="640" height="640" loading="lazy" decoding="async" alt="Devotional illustration of {label}">
  <figcaption>Original gallery artwork. Devotional illustration. <a href="../../../assets/images/deities/{slug}-1254.webp">Open full-size original artwork of {label}</a></figcaption>
</figure>''')
    sections.append(_additional_figure(entry, has_original=bool(original)))
    if "featured" in entry:
        sections.append(_featured_figure(entry))
    sections.extend((_subject_link(entry), "[Read the Disclaimer &amp; Terms of Access](../../../disclaimer.md)"))
    sections.append(_paired_artwork_detail(entry) if original else _single_artwork_detail(entry))
    return f'tools/art-gallery/{entry["gallery"]}/index.md', entry["title"], "\n\n".join(sections)


def deity_browse_controls(mode, *, total=None, illustrated=None):
    """One explicit guest-only browser for the two deity directories."""
    gallery = mode == "gallery"
    if not gallery and not (isinstance(total, int) and isinstance(illustrated, int) and 0 <= illustrated <= total):
        raise ValueError("Category browser requires exact authored counts")
    disabled = '' if gallery else ' disabled'
    initial_count = '' if gallery else f'{total} of {total} deities · {illustrated} illustrated'
    versions = (
        '<option value="all">All deities</option><option value="multiple">Multiple versions</option>'
        '<option value="single">One version</option>'
        + ('' if gallery else '<option value="missing">No artwork yet</option>')
    )
    return (
        f'<div class="hdc-practice dhc-art-filter dhc-deity-controls" data-deity-browser="{mode}"'
        + (' data-gallery-filter hidden' if gallery else ' data-deity-pending') + '>'
        + ('' if gallery else '<details class="dhc-deity-filter-disclosure"><summary>Search and filters</summary><div class="dhc-deity-filter-fields">')
        + '<label class="dhc-deity-search">Find a deity <input type="search" data-gallery-search autocomplete="off" '
        f'placeholder="e.g. Vishnu, Durga, Ganesha"{disabled}></label>'
        f'<label>{"Artwork versions" if gallery else "Artwork availability"} <select data-gallery-versions{disabled}>{versions}</select></label>'
        f'<label>Deities per page <select data-browse-size{disabled}><option value="10">10</option><option value="15" selected>15</option>'
        '<option value="25">25</option><option value="30">30</option><option value="50">50</option></select></label>'
        f'<label>View <select data-browse-view{disabled}><option value="thumbnails">Thumbnails</option><option value="list">List</option></select></label>'
        f'<button type="button" data-gallery-reset{disabled}>Clear filters</button>'
        + ('' if gallery else '</div><p class="dhc-deity-help">Choose a deity image or name to expand its works and forms.</p><p class="dhc-deity-help" data-deity-fallback>Search, filters and page controls require JavaScript. All deity cards remain available below.</p></details>')
        + f'<p data-gallery-count role="status">{initial_count}</p>'
        + deity_browse_pager(mode, top=True, pending_total=None if gallery else total) + '</div>'
    )


def deity_browse_pager(mode, *, top=False, pending_total=None):
    position = "above" if top else "below"
    disabled = ' disabled' if pending_total is not None else ''
    status = f'All {pending_total} deities' if pending_total is not None else ''
    return (f'<nav class="dhc-deity-pagination" data-browse-pagination="{mode}" aria-label="Deity pages {position} results"'
            + ('' if top else ' hidden') + '>'
            f'<button type="button" data-browse-prev{disabled}>Previous</button>'
            '<span data-browse-page' + (' role="status" tabindex="-1"' if top else '') + f'>{status}</span>'
            f'<button type="button" data-browse-next{disabled}>Next</button></nav>')


def defer_deity_thumbnail(markup):
    """An exact lazy thumbnail for the selected page, with a native no-JS fallback."""
    # The older portrait helper can supply 1254px srcset candidates. A
    # directory thumbnail must never request a full-size detail rendition.
    markup = re.sub(r'\s(?:srcset|sizes)="[^"]*"', '', markup)
    deferred = markup.replace(' src="', ' data-deity-src="', 1).replace('<img ', '<img hidden ', 1)
    return deferred + '<noscript>' + markup + '</noscript>'


def _unified_gallery(collection):
    """One inventory, with original legacy labels and exact return routes."""
    legacy_descriptions = {APPROVED[identity][0]: description
                           for _, works in SELECTION for identity, description in works}
    variants = lambda entry: 1 + bool(entry["original"]) + bool(entry.get("featured"))
    total = sum(map(variants, collection))
    gallery = [
        "# Devotional Art Gallery",
        f"Explore {len(collection)} illustrated deities and divine forms · {total} artwork versions. "
        "Open a portrait for its full-size artworks, credits and devotional works.",
        deity_browse_controls("gallery"),
        '<div id="devi" aria-hidden="true"></div><div id="shiva-and-ganesha" aria-hidden="true"></div>'
        '<div id="vishnu-and-his-avatars" aria-hidden="true"></div>'
        '<div id="more-category-1-artwork" aria-hidden="true"></div>',
        '<div class="dhc-art-grid dhc-art-unified" data-deity-grid="gallery" markdown="0">',
    ]
    for entry in sorted(collection, key=lambda row: row["title"].casefold()):
        slug, catalogue = entry["gallery"], entry["catalogue"]
        title = entry["title"]
        # Keep legacy accessible names intact; canonical title, slug and
        # alternate labels remain searchable. Legacy matches lack a 256px asset.
        legacy = slug in legacy_descriptions
        label = entry["original"][1] if legacy else title
        size = category_profile_thumbnail(entry)
        thumbnail = f"../../assets/images/deity-gallery/{category_profile_asset(entry)}-{size}.webp"
        caption = legacy_descriptions.get(slug, "")
        count = variants(entry)
        search = escape(" ".join((title, label, catalogue.replace("-", " "),
                                  slug.replace("-", " "), (entry["original"] or ["", ""])[1], caption)), quote=True)
        label_attr = escape(label, quote=True)
        card = _gallery_card_open(slug).replace(
            ' tabindex="-1"', f' data-gallery-name="{search}" data-gallery-variants="{count}" tabindex="-1"')
        portrait = defer_deity_thumbnail(
            f'<img src="{thumbnail}" alt="Devotional illustration of {label_attr}" '
            f'width="{size}" height="{size}" loading="lazy" decoding="async">'
        )
        gallery.append(
            f'{card}<a class="dhc-deity-tile-link" href="{slug}/" aria-label="View {label_attr}">'
            + portrait + f'<span class="dhc-deity-name">{label_attr}</span></a>'
            f'<figcaption><p>{count} <span class="abp-sr">artwork </span>version{"s" if count != 1 else ""}</p></figcaption></figure>'
        )
    gallery.extend(("</div>", deity_browse_pager("gallery")))
    return "\n\n".join(gallery)


def pages():
    original_pages = iter(_existing_pages())
    path, title, _ = next(original_pages)
    collection = _artwork_collection()
    by_gallery = {entry["gallery"]: entry for entry in collection}
    existing = list(original_pages)
    existing_slugs = {path.split("/")[-2] for path, _, _ in existing}
    extra = [entry for entry in collection if entry["gallery"] not in existing_slugs]
    yield path, title, _unified_gallery(collection)
    for path, title, body in existing:
        entry = by_gallery.get(path.split("/")[-2])
        if entry:
            original = '<figure class="dhc-art-view">'
            body = body.replace(original, _ADDITIONAL_ARTWORK_JUMP + "\n\n" + original, 1)
            href, label = _original_artwork_source(entry)
            fallback = f' <a href="{href}">Open full-size original artwork of {label}</a>'
            body = body.replace("</figcaption>", fallback + "</figcaption>", 1)
            detail = '<section class="hdc-practice dhc-art-detail"'
            body = body.split(detail, 1)[0] + _paired_artwork_detail(entry) + "\n"
            boundary = "</figure>"
            body = body.replace(boundary, boundary + "\n\n" + _additional_figure(entry, has_original=True)
                                + "\n\n" + _subject_link(entry), 1)
        yield path, title, body
    yield from map(_new_subject, extra)
