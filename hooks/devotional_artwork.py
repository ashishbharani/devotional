"""Gallery of portraits with explicit owner approval in DEITY_ARTWORK.md."""
import json
import re
from html import escape
from pathlib import Path

from hooks.deity_art import APPROVED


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
                f'<figure><img src="{thumb}" alt="Devotional illustration of {name}" '
                f'width="640" height="640" loading="lazy" decoding="async">'
                f'<figcaption><a class="abp-btn" href="{slug}/">View {name}</a><p>{caption}</p></figcaption></figure>'
            )
            views.append((f"tools/art-gallery/{slug}/index.md", title, f"""# {title}

[Back to Devotional Art Gallery](../index.md)

<figure class="dhc-art-view">
<img src="{full}" width="1254" height="1254" decoding="async" alt="Devotional illustration of {name}">
<figcaption>{caption} Digital illustration created with an image generation tool. Ashish Bharani approved this version for display on Divine Hindu Cosmos. Check the site's terms before reuse.</figcaption>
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
        if any(not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug)
               or slug == "ganesha" for slug in (gallery, catalogue)):
            raise ValueError("Invalid or protected gallery slug")
        if gallery in gallery_slugs or catalogue in catalogue_slugs:
            raise ValueError("Duplicate gallery or Category 1 destination")
        gallery_slugs.add(gallery)
        catalogue_slugs.add(catalogue)
        if entry["original"] and tuple(entry["original"]) not in APPROVED.values():
            raise ValueError("Unknown original artwork")
    return values


def _additional_figure(entry, *, has_original):
    root = f'../../../assets/images/deity-gallery/{entry["catalogue"]}'
    title = escape(entry["title"], quote=True)
    kind = "Additional artwork" if has_original else "Devotional artwork"
    return f"""<figure class="dhc-art-view" data-gallery-edition="additional">
  <img src="{root}-640.webp" srcset="{root}-640.webp 640w, {root}-1254.webp 1254w" sizes="(max-width: 700px) 92vw, 640px" width="640" height="640" loading="lazy" decoding="async" alt="Devotional illustration of {title}">
  <figcaption>{kind} of {title}. Selected for display on Divine Hindu Cosmos. <a href="{root}-1254.webp">Open full-size artwork of {title}</a></figcaption>
</figure>"""


def _subject_link(entry):
    title = escape(entry["title"], quote=True)
    route = entry["catalogue"]
    return f'<p><a href="../../../categories/01-deities-sub-deities-and-divine-forms/{route}/">Explore devotional works for {title}</a></p>'


def _new_subject(entry):
    title = escape(entry["title"], quote=True)
    original = entry["original"]
    sections = [f"# {title}", "[Back to Devotional Art Gallery](../index.md)"]
    if original:
        slug, label = original
        label = escape(label, quote=True)
        sections.append(f'''<figure class="dhc-art-view" data-gallery-edition="original">
  <img src="../../../assets/images/deities/{slug}-640.webp" srcset="../../../assets/images/deities/{slug}-640.webp 640w, ../../../assets/images/deities/{slug}-1254.webp 1254w" sizes="(max-width: 700px) 92vw, 640px" width="640" height="640" loading="lazy" decoding="async" alt="Devotional illustration of {label}">
  <figcaption>Original gallery artwork. <a href="../../../assets/images/deities/{slug}-1254.webp">Open full-size original artwork of {label}</a></figcaption>
</figure>''')
    sections.extend((_additional_figure(entry, has_original=bool(original)), _subject_link(entry),
                     "[Read the Disclaimer &amp; Terms of Access](../../../disclaimer.md)"))
    return f'tools/art-gallery/{entry["gallery"]}/index.md', entry["title"], "\n\n".join(sections)


def pages():
    original_pages = iter(_existing_pages())
    path, title, index = next(original_pages)
    collection = _artwork_collection()
    by_gallery = {entry["gallery"]: entry for entry in collection}
    existing = list(original_pages)
    existing_slugs = {path.split("/")[-2] for path, _, _ in existing}
    extra = [entry for entry in collection if entry["gallery"] not in existing_slugs]
    additional_index = ["## More Category 1 artwork", '<div class="dhc-art-grid" markdown="0">']
    for entry in extra:
        title_attr = escape(entry["title"], quote=True)
        additional_index.append(
            f'<figure><img src="../../assets/images/deity-gallery/{entry["catalogue"]}-256.webp" '
            f'alt="Devotional illustration of {title_attr}" width="256" height="256" '
            f'loading="lazy" decoding="async"><figcaption><a class="abp-btn" '
            f'href="{entry["gallery"]}/">View {title_attr}</a></figcaption></figure>'
        )
    additional_index.append("</div>")
    yield path, title, index + "\n\n" + "\n\n".join(additional_index)
    for path, title, body in existing:
        entry = by_gallery.get(path.split("/")[-2])
        if entry:
            boundary = "</figure>"
            body = body.replace(boundary, boundary + "\n\n" + _additional_figure(entry, has_original=True)
                                + "\n\n" + _subject_link(entry), 1)
        yield path, title, body
    yield from map(_new_subject, extra)
