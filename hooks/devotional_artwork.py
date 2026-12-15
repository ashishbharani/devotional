"""Gallery of portraits with explicit owner approval in DEITY_ARTWORK.md."""
from html import escape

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


def pages():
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
