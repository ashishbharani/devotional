"""Small, source-linked opening glossary for the original Gita reading."""
from html import escape

LEXICON = "https://www.sanskrit-lexicon.uni-koeln.de/"
VERSE_SOURCE = "https://gretil.sub.uni-goettingen.de/gretil/1_sanskr/2_epic/mbh/ext/bhg4c02u.htm"
TERMS = {
    "gita-2-47": [
        ("कर्मणि", "karmaṇi · karman", "In action or in doing the work. Karmaṇi is an inflected form of karman."),
        ("अधिकार", "adhikāra", "A claim, scope, or entitlement. Here the word distinguishes the work one can undertake from its results."),
        ("फलेषु", "phaleṣu · phala", "In the fruits or results. Phaleṣu refers to the outcomes of action here, not literal fruit."),
        ("अकर्मणि", "akarmaṇi · akarman", "In inaction or not acting. This is the closing contrast with action in this verse."),
    ],
    "gita-2-48": [
        ("सङ्ग", "saṅga", "Attachment or clinging. The passage speaks of letting go of attachment while acting."),
        ("समत्वम्", "samatvam · samatva", "Evenness or equanimity. Here it refers to steadiness amid success and failure."),
    ],
    "gita-2-50": [
        ("कौशलम्", "kauśalam · kauśala", "Skill or dexterity. Here it occurs in the expression about skill in action."),
    ],
}


def panel(book, passage):
    terms = TERMS.get(passage["id"], ()) if book["id"] == "bhagavad-gita" else ()
    if not terms:
        return ""
    def row(term, key, explanation):
        return (f'<dt><span lang="sa-Deva">{escape(term)}</span> '
                f'<span lang="sa-Latn">({escape(key)})</span></dt><dd>{escape(explanation)}</dd>')
    return (
        '<details class="hdc-practice-details" data-reader-glossary><summary>Explain words in this verse</summary>'
        '<p>Short vocabulary notes, not a translation or commentary. Some terms are shown in their dictionary form.</p><dl>'
        + "".join(row(*record) for record in terms)
        + f'</dl><p>Sources: <a href="{LEXICON}">Cologne Sanskrit Lexicon</a> (Monier-Williams, 1899) and '
          f'<a href="{VERSE_SOURCE}">GRETIL’s Sanskrit chapter 2 text</a>.</p></details>'
    )
