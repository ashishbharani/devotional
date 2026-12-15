"""Strict script projection for the hosted GRETIL IAST witnesses.

The mapping uses ordinary Sanskrit akshara spelling. Compare the Devanagari
inventory in the ALA-LC Sanskrit table (loc.gov/catdir/cpso/romanization/
sanskrit.pdf). Its romanization differs: the GRETIL vowels here use ṛ/ṝ/ḷ
and GRETIL ṃ represents anusvāra. Source separators and digits are retained.
"""
from functools import cache
import hashlib
import unicodedata

VOWELS = dict(zip(
    ("a", "ā", "i", "ī", "u", "ū", "ṛ", "ṝ", "ḷ", "ḹ", "e", "ai", "o", "au"),
    zip("अआइईउऊऋॠऌॡएऐओऔ", ("", *"ािीुूृॄॢॣेैोौ")),
))
CONSONANTS = dict(zip(
    ("k", "kh", "g", "gh", "ṅ", "c", "ch", "j", "jh", "ñ",
     "ṭ", "ṭh", "ḍ", "ḍh", "ṇ", "t", "th", "d", "dh", "n",
     "p", "ph", "b", "bh", "m", "y", "r", "l", "v", "ś", "ṣ", "s", "h"),
    "कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह",
))
MARKS = {"ṃ": "ं", "ḥ": "ः", "'": "ऽ"}
LITERAL = frozenset(" \n0123456789!(),-./:;?|")
EDITORIAL = "TaittU_2,5.1"
VIRAMA = "्"
INDEPENDENT = {letter: roman for roman, (letter, _) in VOWELS.items()}
SIGN = {sign: roman for roman, (_, sign) in VOWELS.items() if sign}
BASE = {letter: roman for roman, letter in CONSONANTS.items()}
ROMAN_MARK = {letter: roman for roman, letter in MARKS.items()}

# Two source readings are held as exact IAST. The digest makes the decision
# specific to the audited passage, rather than applying it to future editions.
HELD = {
    "hatha-yoga-2-68": ("ebba2d20bbc0d09cf013d7700e579ad5026b911564fcc754341e2e2c914821fb", "The source has a combining grave accent on an anomalous vowel sequence."),
    "yamuna-stotraratna-10": ("e4f854acb162168b8b91d58b7290a0701ca2380ccd2a89fc14b6ccfc37096c17", "The source contains the unverified sequence âü in sarvajantâüḥ."),
}


def reverse(text):
    """Decode the generated character repertoire for a source round-trip."""
    index = 0
    out = []
    while index < len(text):
        if text.startswith(EDITORIAL, index):
            out.append(EDITORIAL)
            index += len(EDITORIAL)
            continue
        token = text[index]
        index += 1
        if token in BASE:
            out.append(BASE[token])
            following = text[index:index + 1]
            if following == VIRAMA:
                index += 1
            elif following in SIGN:
                out.append(SIGN[following])
                index += 1
            else:
                out.append("a")
        elif token in INDEPENDENT:
            out.append(INDEPENDENT[token])
        elif token in ROMAN_MARK:
            out.append(ROMAN_MARK[token])
        elif token in LITERAL:
            out.append(token)
        else:
            raise ValueError(f"Unsupported generated character {token!r} at {index}")
    return "".join(out)


@cache
def devanagari(text):
    """Project IAST into Devanagari and check the round-trip."""
    source = unicodedata.normalize("NFC", text)
    out = []
    index = 0
    pending = False
    while index < len(source):
        pair = source[index:index + 2]
        if source.startswith(EDITORIAL, index):
            token = EDITORIAL
        elif pair in CONSONANTS or pair in VOWELS:
            token = pair
        else:
            token = source[index]
        if token in VOWELS:
            letter, sign = VOWELS[token]
            out.append(sign if pending else letter)
        else:
            if pending:
                out.append(VIRAMA)
            if token in CONSONANTS:
                out.append(CONSONANTS[token])
            elif token in MARKS:
                out.append(MARKS[token])
            elif token in LITERAL or token == EDITORIAL:
                out.append(token)
            else:
                raise ValueError(f"Unsupported IAST character {token!r} at {index + 1}")
        pending = token in CONSONANTS
        index += len(token)
    if pending:
        out.append(VIRAMA)
    rendered = "".join(out)
    if reverse(rendered) != source:
        raise ValueError("IAST and Devanagari did not round-trip")
    return rendered


def project(text, reference):
    """Return a Devanagari view or a documented IAST hold."""
    if reference in HELD:
        digest, reason = HELD[reference]
        if hashlib.sha256(text.encode("utf-8")).hexdigest() != digest:
            raise ValueError(f"Source for held IAST passage changed: {reference}")
        return None, reason
    try:
        return devanagari(text), ""
    except ValueError as exc:
        raise ValueError(f"{reference}: {exc}") from exc
