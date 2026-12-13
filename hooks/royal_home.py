"""Homepage-only presentation. Catalogue identities and routes come from generate.load."""
from html import escape
from urllib.parse import urlencode
from hooks.deity_art import portrait as deity_portrait

HOME_TITLE = "DIVINE HINDU COSMOS"
ART = "assets/images/royal-home/"


def gita_picker(prefix=""):
    """Reusable verse chooser, without the legacy homepage shell."""
    return f'''<section class="hdc-gita-picker" data-gita-picker aria-labelledby="hdc-gita-title">
<h3 id="hdc-gita-title">Bhagavad Gita</h3>
<p><a data-gita-link href="{prefix}reader/bhagavad-gita/">Read the Bhagavad Gita</a></p>
<button type="button" data-gita-open>Choose a verse</button>
<div data-gita-controls hidden>
<label>Chapter <select data-gita-chapter></select></label>
<label>Verse <select data-gita-verse></select></label>
<p class="hdc-verse notranslate" lang="sa" translate="no" data-gita-text></p>
<button type="button" data-gita-prev>Previous verse</button>
<button type="button" data-gita-next>Next verse</button>
<button type="button" data-gita-play>Read Sanskrit aloud</button>
<button type="button" data-gita-stop disabled>Stop</button>
</div>
<p data-gita-status role="status"></p>
</section>'''


def daily_darshan(panchang, practice_preview=False):
    """Neutral entry points around the ONE existing, location-aware summary.

    No weekday/deity assignment or unreviewed work recommendation is invented.
    Observance-linked discovery remains the existing Panchang responsibility.
    """
    return (
        '<section id="darshan" class="udhc-section hdc-daily" aria-labelledby="hdc-daily-title">'
        '<p class="udhc-kicker">Your daily devotional companion</p>'
        '<h2 id="hdc-daily-title">Daily Darshan</h2>'
        + panchang
        + '<p class="udhc-section-intro">Begin with your local Panchang, choose a prayer or reading, '
        'or return to your private practice. Your path is yours to choose.</p>'
        '<nav class="hdc-daily-paths" aria-label="Daily devotional paths">'
        '<a href="japa-counter/">Begin Daily Prayer <span>Open the private Japa counter</span></a>'
        '<a href="categories/01-deities-sub-deities-and-divine-forms/">Explore Deities <span>Browse existing divine forms and traditions</span></a>'
        '<a href="library/">Read Sacred Texts <span>Open the existing Books Library</span></a>'
        '<a href="hindu-calendar/">Discover Festivals <span>Local calendar; traditions may vary</span></a>'
        '<a href="find/">Find a Devotional Work <span>Search verified catalogue identities</span></a>'
        + ('<a href="journeys/">My Devotional Journey <span>Resume reading or practice</span></a>' if practice_preview else '')
        + ('<a class="hdc-daily-reader-tab" href="reader/">Sacred Reader <span>Read sacred texts with private reading controls</span></a>' if practice_preview else '')
        + '</nav>'
        + (gita_picker() if practice_preview else '')
        + '<p class="hdc-daily-resume" data-daily-resume hidden>'
        '<a href="japa-counter/">Continue Japa: <span data-daily-count></span> repetitions</a>'
        '</p><p class="hdc-daily-note">No daily deity or prayer is prescribed here. '
        'Open the Panchang above for existing observance-linked discovery. '
        'Reading links may open external resources; catalogue availability does not mean full text is hosted here.</p>'
        '</section>'
    )


def hero(practice_preview=False):
    return (
        '<section class="udhc-hero hdc-threshold" aria-labelledby="udhc-title" data-hdc-threshold>'
        '<div class="udhc-hero-art" aria-hidden="true">'
        f'<picture><source media="(max-width: 650px)" sizes="100vw" '
        f'srcset="{ART}temple-ghat-hero-640.webp 640w, {ART}temple-ghat-hero-960.webp 960w">'
        f'<img src="{ART}temple-ghat-hero.webp" width="1536" height="1024" fetchpriority="high" alt=""></picture>'
        '</div><span class="hdc-threshold__light" aria-hidden="true"></span>'
        '<span class="hdc-threshold__frame" aria-hidden="true"></span><div class="udhc-hero-copy">'
        '<p class="udhc-plaque" lang="sa">श्री गणेश</p>'
        '<p class="udhc-kicker">A digital sanctuary of sacred knowledge</p>'
        f'<h1 id="udhc-title" tabindex="-1">{HOME_TITLE}</h1>'
        '<p class="udhc-intro">Sacred texts, devotional works and your local Hindu calendar.</p>'
        '<form class="udhc-search" data-universal-search-form action="find/" method="get" role="search" aria-label="Search the collection">'
        '<label for="udhc-query">Search devotional works</label><div>'
        '<input id="udhc-query" type="search" name="w" placeholder="Try Hanuman Chalisa" required>'
        '<button type="submit">Search <span aria-hidden="true">→</span></button></div></form>'
        + ('<p class="hdc-home-resume" data-daily-reader data-reader-home="reader/" hidden><a class="udhc-button udhc-button--outline" href="reader/">Continue reading</a></p>' if practice_preview else '')
        + '<nav class="udhc-actions hdc-threshold__paths" aria-label="Choose a devotional path">'
        '<a class="udhc-button" href="library/">Read sacred texts</a>'
        '<a class="udhc-button udhc-button--outline" href="panchang/">Today’s Panchang</a>'
        '<a class="udhc-button udhc-button--outline" href="master-index/">Browse by category</a>'
        '</nav>'
        '<div class="hdc-threshold__utility"><a class="udhc-about-link hdc-home-assist" href="ask-library/">Ask the Library</a>'
        '<button hidden type="button" class="hdc-threshold__reading" data-hdc-reading-quick>'
        '<span aria-hidden="true" class="hdc-threshold__reading-glyph">Aa</span> Easy reading</button>'
        '<span class="abp-sr" data-hdc-reading-status role="status"></span>'
        '<button hidden type="button" class="hdc-threshold__motion" data-hdc-motion data-motion-state="idle">'
        '<span aria-hidden="true" class="hdc-threshold__play"></span><span data-hdc-motion-label>Replay scene</span></button></div>'
        '</div><div class="udhc-guardians" aria-label="Devotional illustrations">'
        f'<figure>{deity_portrait("GANESHA", css="udhc-guardian-portrait")}<figcaption lang="sa">॥ श्री गणेशाय नमः ॥</figcaption></figure>'
        f'<figure>{deity_portrait("SHIVA / MAHESH", css="udhc-guardian-portrait")}<figcaption>ॐ नमः शिवाय</figcaption></figure>'
        '</div></section><div class="udhc-gold-rule" aria-hidden="true">❖</div>'
        '<div class="udhc-sacred-strip"><span aria-hidden="true">✦</span> '
        '<span lang="sa">ॐ सर्वे भवन्तु सुखिनः</span> · THE LIGHT OF DEVOTION · THE WISDOM OF BHARAT '
        '<span aria-hidden="true">✦</span></div>'
    )


def home_destinations():
    return (
        '<details class="udhc-home-links"><summary>More homepage links</summary>'
        '<nav class="udhc-quick-nav" aria-label="Homepage destinations">'
        + ''.join(f'<a href="{url}">{name}</a>' for name, url in [
            ("Home", "./"), ("Library", "library/"), ("Categories", "master-index/"),
            ("Books", "library/"), ("Search", "find/"), ("About", "foreword/"), ("Help", "legend/")])
        + '</nav></details>'
    )


def discovery(d):
    paths = [
        ("☼", "Today’s Panchang", "Tithi, Nakshatra and local sunrise, with your shared selected city.", "panchang/", "maroon"),
        ("ॐ", "Devotional Works", "Mantras, stotras, aartis, bhajans and many more forms of devotion.", "master-index/", "saffron"),
        ("▣", "Scriptures & Books", "Sacred texts, epics, philosophical teachings and traditional literature.", "library/", "peacock"),
        ("✥", "A–Z Directory", "Browse the collection’s existing alphabetical directory.", "a-z/", "gold"),
    ]
    out = ['<section class="udhc-section" aria-labelledby="udhc-journey"><p class="udhc-kicker">✦ Your journey begins here ✦</p>'
           '<h2 id="udhc-journey">Discover the Paths of Devotion</h2><p class="udhc-section-intro">'
           'Whether you seek a daily Panchang, a sacred text, a familiar prayer or a new tradition to explore, begin here.</p><div class="udhc-divider" aria-hidden="true">❖</div><div class="udhc-paths">']
    for symbol, name, description, url, color in paths:
        out.append(f'<a class="udhc-path udhc-{color}" href="{url}"><span class="udhc-symbol" aria-hidden="true">{symbol}</span>'
                   f'<h3>{escape(name)}</h3><p>{escape(description)}</p><span class="udhc-card-action">Explore →</span></a>')
    out.append('</div></section><section class="udhc-section" aria-labelledby="udhc-categories">'
               '<p class="udhc-kicker">❖ Diverse voices of bhakti ❖</p><h2 id="udhc-categories">EXPLORE BY CATEGORY</h2>'
               '<p class="udhc-section-intro">These discovery paths search existing works; the complete canonical category structure remains below.</p><div class="udhc-category-grid">')
    for symbol, name, term in [
        ("ॐ", "Mantras & Mahamantras", "mantra"), ("❁", "Stotras & Ashtakams", "stotra"),
        ("✥", "Sahasranamas & Namavalis", "sahasranama"), ("▣", "Gita, Puranas & Scriptures", None),
        ("♨", "Puja, Homa & Rituals", "puja"), ("♫", "Bhajans, Kirtans & Aartis", "bhajan"),
        ("❖", "Kavachas & Sacred Prayers", "kavach"), ("◈", "Vrat Katha & Parayan", "vrat"),
        ("▤", "Hindu Books Library", None),
    ]:
        url = "vrat-katha-parayan/" if name == "Vrat Katha & Parayan" else ("find/?" + urlencode({"w": term}) if term else "library/")
        out.append(f'<a class="udhc-category" href="{url}"><span aria-hidden="true">{symbol}</span><h3>{escape(name)}</h3><span aria-hidden="true">→</span></a>')
    out.append(f'</div><p><a class="udhc-button" href="master-index/">Browse all {len(d["categories"])} canonical categories →</a></p></section>')
    out.append('<section class="udhc-section udhc-traditions" aria-labelledby="udhc-deities"><p class="udhc-kicker">✦ The many expressions of the divine ✦</p>'
               '<h2 id="udhc-deities">POPULAR DEVOTIONAL SECTIONS</h2><p class="udhc-section-intro">A home for individual deities, divine forms, river deities, regional traditions and living devotional communities.</p><div class="udhc-deities">')
    groups = {g["name"]: g for c in d["categories"] if c["num"] == 1 for g in c["merged"]}
    for key, name, art in [
        ("GANESHA", "Shri Ganesha", "ganesha"), ("SHIVA / MAHESH", "Lord Shiva", "shiva"),
        ("VISHNU", "Lord Vishnu", "vishnu"), ("DURGA", "Maa Durga", "durga"),
        ("RAMA", "Lord Rama", None), ("KRISHNA", "Lord Krishna", "krishna"),
        ("LAKSHMI", "Maa Lakshmi", None), ("HANUMAN", "Lord Hanuman", None),
        ("SARASWATI", "Maa Saraswati", "saraswati"), ("NAVAGRAHA", "Navagraha", "navagraha"),
    ]:
        if key not in groups:
            continue
        portrait = deity_portrait(key) or (f'<img src="{ART}{art}.webp" width="240" height="240" loading="lazy" alt="Illustration of {escape(name)}">' if art else f'<span class="udhc-seal" aria-hidden="true">{"श्री राम" if key == "RAMA" else "श्री" if key == "LAKSHMI" else "जय हनुमान"}</span>')
        out.append(f'<a href="{escape(groups[key]["url"])}">{portrait}<span>{escape(name)}</span></a>')
    all_deities = next(c["url"] for c in d["categories"] if c["num"] == 1)
    out.append(f'</div><a class="udhc-button" href="{all_deities}">All Deities & Divine Forms →</a></section>')
    out.append('<section class="udhc-section" aria-labelledby="udhc-live"><p class="udhc-kicker">❖ Your living devotional library ❖</p>'
               '<h2 id="udhc-live">Read, discover and practise</h2><p class="udhc-section-intro">Open the live Panchang, scriptures library and complete category index below. Their existing controls, calculations and reading links are preserved.</p></section>')
    return ''.join(out)


def closing(contributions_enabled=False):
    return ('<section class="udhc-section udhc-about" aria-labelledby="udhc-about"><h2 id="udhc-about">About This Collection</h2>'
            '<p>A multilingual devotional reference collected and compiled by Ashish Bharani, supporting exploration, learning and preservation of Hindu devotional literature and traditions.</p>'
            '<a href="foreword/">Read the Foreword →</a> · <a href="about/">About the Compiler →</a>'
            + (' · <a href="contribution/">Contribute →</a>' if contributions_enabled else '') +
            '</section><section class="udhc-quote" aria-label="Prayer for well-being"><span aria-hidden="true">ॐ</span>'
            '<p lang="sa">लोकाः समस्ताः सुखिनो भवन्तु ॥</p><p>May all beings everywhere be happy.</p></section>')
