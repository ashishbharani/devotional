"""Opt-in, source-pinned Reader translation assets; never alter sacred originals.

Only dedicated, reviewed passage packs are published. Their presence does not
certify completeness or establish that reviewer credentials were independently
verified; release still requires human evidence and owner approval.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from datetime import date
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "reader-translations"
CODES = ("en", "hi", "mr", "gu", "bn", "pa", "te", "kn", "ml", "ta")


def digest(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def strict_json(text):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("Duplicate reviewed Reader JSON key: " + key)
            result[key] = value
        return result
    return json.loads(text, object_pairs_hook=unique)


GITA_COHORT = ROOT / "data" / "reader-translations-round1" / "bhagavad-gita" / "cohorts" / "chapter-2-en.json"
GITA_COHORT_SHA256 = "693be2c0365d69bd916376ed140c20f302f09a6e62a4f9e849e553aa52a77a40"
GITA_COHORT_ID = "besant-1922-chapter-2"
GITA_CH3_COHORT = GITA_COHORT.with_name("chapter-3-en.json")
GITA_CH3_SHA256 = "6f2679fcd2353c2f717cd7f7ce16d78386f885aafdc106cb5db8ad01b62b97d0"
GITA_CH3_ID = "besant-1922-chapter-3"
GITA_CH3_HELD = {19, 20, 39}
GITA_CH4_COHORT = GITA_COHORT.with_name("chapter-4-en.json")
GITA_CH4_SHA256 = "d5a4e3a00a24f5605446d4527eecf8197f516e61a9dcaf233afb7e41decf2937"
GITA_CH4_ID = "besant-1922-chapter-4"
GITA_CH4_HELD = {19, 22, 29, 39}
GITA_CH4_NOTES = {1, 3, 6, 7, 8, 10, 13, 16, 18, 21, 23, 24, 25, 28, 31, 32, 34, 35, 38, 41, 42}
KENA_PARALLEL_SHA256 = "29573f3b376bf40e0fb5324cfe322c8cabcb3fe1a7afeadd5f3863bb7b14b12c"
KENA_HELD = ['kena-2-1', 'kena-3-1', 'kena-3-2', 'kena-4-2', 'kena-4-4', 'kena-4-5', 'kena-4-9']
KENA_NOTES = ['kena-1-1', 'kena-1-2', 'kena-1-6', 'kena-1-7', 'kena-1-8', 'kena-2-2', 'kena-2-4', 'kena-2-5', 'kena-3-11', 'kena-3-12', 'kena-3-3', 'kena-3-4', 'kena-3-7', 'kena-3-8', 'kena-4-6', 'kena-4-7', 'kena-4-8']
GITA_CH3_NOTES = {2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 23, 24, 25, 26, 27, 28, 30, 33, 35, 37, 38, 40, 42, 43}
GITA_HELD = {3, 26, 33, 41, 64}
GITA_VARIANTS = {1, 4, 5, 6, 7, 8, 9, 21, 29, 31, 34, 39, 44, 46, 62, 63, 71}


# Separate, owner-reviewed later chapter cohorts; exact coverage and bytes pinned.
GITA_CH1_HELD = {1, 2, 34, 6, 41, 10, 42, 43, 44, 20, 26}
GITA_LATER_COHORTS = {
    GITA_COHORT.with_name("chapter-1-en.json"): (1, 47, GITA_CH1_HELD, 1, 17, {3, 4, 5, 7, 8, 9, 11, 12, 14, 15, 16, 17, 18, 21, 24, 25, 27, 28, 31, 35, 36, 40, 45, 46, 47}, "28c7492cff1a8130bbc7a61813c4c7d0387c747a6c8e95eb59745f9b068874c3", "83a2c0a0b444bd01b4b6b0096a98530a1bb1d5fdd94aa10b60a08bfd88ddb8f5"),
    GITA_COHORT.with_name("chapter-5-en.json"): (5, 29, {8, 18}, 76, 86, {1, 3, 4, 5, 9, 10, 11, 13, 19, 20, 23, 24, 25, 26, 28, 29}, "5bf818a8af281d9885ba47c279db97ccf3f7cccfb3d27a185d7779e328218317", "6f49770e9b0373409c7dd43b259aa15ea62e1baa78a7c70ba686626fe606d27c"),
    GITA_COHORT.with_name("chapter-6-en.json"): (6, 47, {33, 35, 6, 7, 8, 11, 12, 13, 43, 19, 25}, 87, 102, {1, 2, 4, 5, 9, 14, 15, 17, 18, 21, 23, 24, 26, 27, 28, 30, 32, 34, 37, 40, 44, 47}, "b5c5fced306b2d628febabb2f29ae03ecb1454172b4c25399719025c45014a3e", "0ef9dc74fcf91aa7f3cbd98331f10e7002f502f2e4a12ae54998fb7b6ce32f0e"),
    GITA_COHORT.with_name("chapter-7-en.json"): (7, 30, {5, 8, 25, 11, 29, 14}, 103, 113, {1, 3, 4, 7, 9, 10, 12, 13, 15, 16, 17, 19, 20, 21, 24, 27, 30}, "352257c4eb6ae4533a67d0abd5b780e2cb4ac4caf21131fdd62d3078a51da700", "333b127fb37af87d95c3adfc191b1e17e5f9cf69310f828c6497516d6655de64"),
    GITA_COHORT.with_name("chapter-8-en.json"): (8, 28, {2, 18, 4, 7, 28}, 114, 125, {1, 3, 5, 8, 9, 10, 11, 12, 13, 14, 15, 17, 19, 21, 22, 23, 24, 25, 26, 27}, "a94c791c3808a59934d6e6393e1dcdb67b4e8f165b446879015ab94c29ecd850", "78b155a7cb47014c235b70edcb723d83684dd19cfc7a7af55b297c6eefeb8336"),
    GITA_COHORT.with_name("chapter-9-en.json"): (9, 34, {32, 33, 34, 3, 16, 21, 23, 24}, 126, 137, {2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 22, 25, 30, 31}, "bff52619cf15693fc4f25e8fee815599ef6cf4cdb82f53ed105c0536f968f851", "eafa813dc0fa815fdd0e1ada84bec36f6a2f9484c042685b5a91df3670471fa9"),
    GITA_COHORT.with_name("chapter-10-en.json"): (10, 42, {35, 36, 23, 25, 26}, 138, 151, {1, 2, 4, 5, 6, 7, 9, 10, 11, 12, 14, 17, 18, 19, 20, 22, 27, 29, 30, 31, 32, 33, 34, 37, 40, 42}, "89dc51bdf5659ea60dfad92bf5404b129b53eb07d1095ce3f1e7ef6ff7335e4a", "411d26fa8042baf54ba6861c8a5bf5790a9b49c9065bc51bfcdd41ff956666c2"),
    GITA_COHORT.with_name("chapter-11-en.json"): (11, 55, {32, 38, 42, 45, 46, 16, 18, 23, 25, 30}, 153, 177, {1, 3, 5, 6, 8, 9, 10, 11, 15, 17, 19, 20, 22, 24, 26, 27, 28, 31, 33, 34, 35, 36, 37, 39, 41, 43, 44, 47, 48, 50, 51, 52, 55}, "795705992edde20d30f38474e4e446771555450d0fb9c2071e4ddf54de527036", "3c2d6168892aec94a77a77bafcfaaad0728396320931b7ddeed65d0b3da20b49"),
    GITA_COHORT.with_name("chapter-12-en.json"): (12, 20, {4, 8, 14, 15, 17, 20}, 178, 185, {1, 2, 3, 6, 7, 9, 10, 11, 12, 13, 16, 18, 19}, "976efd92865b3aee602ecac885c67c4baa5bf6aeb694a5c7e932cf6844cbe817", "be9bcc3240afbe55152494cae2f2894cbc6d7c3c4492bccdf7e5f17f38a2607c"),
    GITA_COHORT.with_name("chapter-13-en.json"): (13, 35, {29, 22}, 186, 198, {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24, 25, 26, 27, 30, 31, 32, 33, 34, 35}, "f3290411edb36fe6d4b292d12711c5c741d93c26f0d9c5d74edfbca4cdd06380", "c21ca0c2a088c08022cb024149af0a24cae342d434f1d768fecd3081349cd8c9"),
    GITA_COHORT.with_name("chapter-14-en.json"): (14, 27, {1, 18, 4, 7, 8, 13, 15}, 199, 208, {2, 3, 5, 6, 9, 10, 11, 12, 14, 16, 17, 19, 20, 21, 22, 23, 24, 25, 26, 27}, "3ae9925863c0efe3998c693ddd9e102ccce1d9313e2cf0dbf476cb69586fede6", "a6267717933bc73280ce5f81d84394030009cfd5d7525db0933c9d8793ca5261"),
    GITA_COHORT.with_name("chapter-15-en.json"): (15, 20, {9, 4, 5, 15}, 209, 217, {1, 2, 3, 6, 7, 8, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20}, "64ee4a24c82756d454cf691be1bdb9a2af9442a786c4ea5121a01f2302ba89e4", "de621b8eb66307efdf259eefec2e63dbbc48b1080fe30c062151f687f9cee631"),
    GITA_COHORT.with_name("chapter-16-en.json"): (16, 24, {2, 6, 7, 8, 9, 18, 19, 20}, 218, 226, {1, 3, 4, 5, 10, 11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24}, "78842e01051cd9d5af03c14c8aa5f7320df1e2e882d3f8b71b7de2e2d72d1e35", "13843f187e8b4f151375f49472e78afd1ab38e702254f06b65667caea67448fb"),
    GITA_COHORT.with_name("chapter-17-en.json"): (17, 28, {4, 20, 22, 23, 25, 10, 14}, 227, 236, {1, 2, 3, 5, 6, 7, 8, 9, 11, 12, 13, 15, 16, 17, 18, 19, 21, 24, 26, 27, 28}, "3f9c675182509f919aee041d9286cb9bdfe6b6ffc93f16606ab5369d89219ff7", "19a860cd6c3af41083479f0eae190ee277a6c576e5bd463229c2da6c32654f44"),
    GITA_COHORT.with_name("chapter-18-en.json"): (18, 78, {64, 68, 37, 69, 8, 40, 10, 42, 14, 78, 49, 51, 53, 61, 31}, 238, 264, {1, 2, 3, 4, 6, 7, 9, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 32, 33, 34, 35, 36, 41, 43, 44, 45, 46, 47, 48, 50, 52, 54, 55, 57, 58, 59, 60, 62, 65, 66, 67, 71, 73, 74}, "963b4c1e1d18b432bcfe9e6bad399286dd16f2827b45ed2d89b8a58a953de32b", "4384922ec16384a9ed219e1445a54b87d745aa6276155fbe45367e165eb69397"),
}

SHVET_PACK = ROOT / "data" / "reader-translations-round1" / "shvetashvatara-upanishad" / "en.json"
SHVET_PACK_SHA256 = "61d95faa8ca9cb85d719de22ca4747d84e444391b3338658f2c91df740742bd5"
SHVET_HELD = {2, 9, 14, 16}
SHVET_CH23 = ROOT / "data/reader-translations-round1/shvetashvatara-upanishad/cohorts/chapters-2-3-en.json"
SHVET_CH23_SHA256 = "3548449b3c9a8e33598b06b53c6bad731dbefb6cfa21bea5e5d265d13189c54b"
SHVET_CH23_ID = "muller-1884-chapters-2-3"
SHVET_CH2_HELD = {1, 2, 5, 6, 7, 10, 11, 12, 13}
SHVET_CH3_HELD = {4, 5, 6, 9, 10, 13, 15, 16}
SHVET_CH4 = ROOT / "data/reader-translations-round1/shvetashvatara-upanishad/cohorts/chapter-4-en.json"
SHVET_CH4_SHA256 = "e44d1dbd8b52a5c3b5d699031b3a1bc68e96e745f705bcf12f6d3e84b1e08992"
SHVET_CH4_ID = "muller-1884-chapter-4"
SHVET_CH4_HELD = {1, 5, 9, 12, 13, 17, 18, 21, 22}
SHVET_CH5 = SHVET_CH4.with_name("chapter-5-en.json")
SHVET_CH5_SHA256 = "523ad2c48eb102027dcb0ec11360c26cdd4f2cfe0d135fd2c645575179361d70"
SHVET_CH5_ID = "muller-1884-chapter-5"
SHVET_CH5_HELD = {2, 3, 4, 5, 6, 8, 11, 12}
SHVET_CH6 = SHVET_CH5.with_name("chapter-6-en.json")
SHVET_CH6_SHA256 = "8de7ccaea5c7ade98dd67b5dc03390bb2b62b59e2e2153003f398e974b7c58ac"
SHVET_CH6_ID = "muller-1884-chapter-6"
SHVET_CH6_HELD = {2, 3, 4, 8, 10, 15, 18}

MUNDAKA_PACK = ROOT / "data/reader-translations-round1/mundaka-upanishad/en.json"
MUNDAKA_PACK_SHA256 = "5a265118a53df83de96500dd1fd08a35ea71c0117da21bd7430f37d1e5c89a5c"
MUNDAKA_SOURCE_SHA256 = "eb6d0f0b552ba74ad59d2565a8eb41df89d610b3824cea23743e91e6bda6989c"
MUNDAKA_HISTORICAL_PDF_SHA256 = "b96554e30544f78284c602578a13380a28f04e69fbb608094504f71fcd379363"
MUNDAKA_CONCORDANCE_SHA256 = "b7650f3de1c6a2a26984d1d882fca55ea2e7a2521fa14c68dd2249bfed84e2b1"
MUNDAKA_HELD = ['mundaka-1-1-2', 'mundaka-1-1-8', 'mundaka-1-1-9', 'mundaka-1-2-2', 'mundaka-1-2-4', 'mundaka-1-2-9', 'mundaka-2-1-3', 'mundaka-2-1-4', 'mundaka-2-1-6', 'mundaka-2-1-7', 'mundaka-2-2-4', 'mundaka-2-2-9', 'mundaka-3-1-3', 'mundaka-3-1-4', 'mundaka-3-1-5', 'mundaka-3-1-7', 'mundaka-3-1-8', 'mundaka-3-2-1', 'mundaka-3-2-3', 'mundaka-3-2-4']
MUNDAKA_ANCILLARY_HELD = ['mundaka-1-1-opening', 'mundaka-1-1-closing', 'mundaka-1-2-opening', 'mundaka-1-2-closing', 'mundaka-2-1-opening', 'mundaka-2-1-closing', 'mundaka-2-2-opening', 'mundaka-2-2-closing', 'mundaka-3-1-opening', 'mundaka-3-1-closing', 'mundaka-3-2-opening', 'mundaka-3-2-closing']


def validate_mundaka_historical(document, path, passages):
    """The owner approved only the pinned 44 historical correspondences."""
    if path != MUNDAKA_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != MUNDAKA_PACK_SHA256:
        raise ValueError("Unapproved Muṇḍaka historical translation pack")
    original = ROOT / "data/reader-additions/mundaka-upanishad.json"
    if hashlib.sha256(original.read_bytes()).hexdigest() != MUNDAKA_SOURCE_SHA256:
        raise ValueError("Changed Muṇḍaka original source")
    edition = document.get("edition", {})
    units = document["translations"]
    if (len(passages) != 64 or len(units) != 44 or set(units) != set(passages) - set(MUNDAKA_HELD)
            or set(units) & set(MUNDAKA_ANCILLARY_HELD)
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != "Max Müller" or edition.get("year") != 1884
            or edition.get("sourcePDFSha256") != MUNDAKA_HISTORICAL_PDF_SHA256
            or edition.get("concordanceSha256") != MUNDAKA_CONCORDANCE_SHA256):
        raise ValueError("Changed Muṇḍaka approved mapping scope or provenance")
    for pid, unit in units.items():
        pages = unit.get("printedPages")
        if (unit.get("historicalPassageId") != pid.replace("mundaka-", "mundaka-upanishad-muller-1884-", 1)
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or not isinstance(pages, list) or not pages or not all(type(p) is int and 27 <= p <= 42 for p in pages)
                or pages != list(range(pages[0], pages[-1] + 1))
                or unit.get("sourceLeaves") != [p + 58 for p in pages]
                or not unit.get("editionNote") or not isinstance(unit.get("historicalTypography"), list)):
            raise ValueError("Changed Muṇḍaka historical passage or locator: " + pid)


KATHA_PACK = ROOT / "data/reader-translations-round1/katha-upanishad/en.json"
KATHA_PACK_SHA256 = "12d59f415c57eecfa5ac35ed024e9940d709dae3f1c0daf7cee63cf8ca992787"
KATHA_SOURCE_SHA256 = "1c282ed05b9a2cd5a1e8ede300fa74fc537a2f59fcc3db842265011278a29384"
KATHA_HISTORICAL_PDF_SHA256 = "b96554e30544f78284c602578a13380a28f04e69fbb608094504f71fcd379363"
KATHA_CONCORDANCE_SHA256 = "9f23e89f98a425e3a3fd903f98dd5ab6fbda0e1c8fa35799a850d747d7ab7dd4"
KATHA_HELD = ['katha-1-5', 'katha-1-8', 'katha-1-14', 'katha-1-15', 'katha-1-16', 'katha-1-17', 'katha-1-18', 'katha-1-19', 'katha-1-24', 'katha-1-27', 'katha-1-28', 'katha-2-3', 'katha-2-4', 'katha-2-8', 'katha-2-9', 'katha-2-10', 'katha-2-13', 'katha-2-14', 'katha-2-20', 'katha-2-23', 'katha-2-25', 'katha-3-1', 'katha-3-2', 'katha-3-11', 'katha-3-13', 'katha-3-14', 'katha-3-17', 'katha-4-3', 'katha-4-6', 'katha-4-7', 'katha-4-12', 'katha-5-7', 'katha-5-8', 'katha-5-13', 'katha-5-14', 'katha-6-2', 'katha-6-4', 'katha-6-9', 'katha-6-13', 'katha-6-14']
KATHA_ANCILLARY_HELD = ['katha-1-closing', 'katha-2-closing', 'katha-3-closing', 'katha-4-closing', 'katha-5-closing', 'katha-6-closing', 'katha-6-19']


def validate_katha_historical(document, path, passages, book):
    """The owner approved only these pinned 79 historical correspondences."""
    if path != KATHA_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != KATHA_PACK_SHA256:
        raise ValueError("Unapproved Kaṭha historical translation pack")
    original = ROOT / "data/reader-additions/katha-upanishad.json"
    if hashlib.sha256(original.read_bytes()).hexdigest() != KATHA_SOURCE_SHA256:
        raise ValueError("Changed Kaṭha original source")
    edition = document.get("edition", {})
    units = document["translations"]
    if (len(passages) != 119 or len(units) != 79 or set(units) != set(passages) - set(KATHA_HELD)
            or set(units) & set(KATHA_ANCILLARY_HELD)
            or len(book["chapters"]) != 6 or not all(ch.get("closingNote") for ch in book["chapters"])
            or book.get("license") != "CC BY-NC-SA 4.0; Vienna University Student Team and GRETIL"
            or edition.get("sanskritEdition") != book["license"]
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != "Max Müller" or edition.get("year") != 1884
            or edition.get("sourcePDFSha256") != KATHA_HISTORICAL_PDF_SHA256
            or edition.get("concordanceSha256") != KATHA_CONCORDANCE_SHA256):
        raise ValueError("Changed Kaṭha approved mapping scope or provenance")
    for pid, unit in units.items():
        pages = unit.get("printedPages")
        if (unit.get("historicalPassageId") != pid.replace("katha-", "katha-upanishad-muller-1884-", 1)
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or not isinstance(pages, list) or not pages or not all(type(p) is int and 1 <= p <= 24 for p in pages)
                or pages != list(range(pages[0], pages[-1] + 1))
                or unit.get("sourceLeaves") != [p + 58 for p in pages]
                or not unit.get("editionNote") or not isinstance(unit.get("historicalTypography"), list)
                or not isinstance(unit.get("sourceFootnoteMarkers"), list)):
            raise ValueError("Changed Kaṭha historical passage or locator: " + pid)


PRASHNA_PACK = ROOT / "data/reader-translations-round1/prashna-upanishad/en.json"
PRASHNA_PACK_SHA256 = "c6e02a8c13b9d781068b540f902c7cedeff6d764dd831564eb4dcaf666c9ce5e"
PRASHNA_SOURCE_SHA256 = "30b46468323c9c1d7564d07ef5dc026f9251302bb8172107bd184a3582f0a182"
PRASHNA_HISTORICAL_PDF_SHA256 = "b96554e30544f78284c602578a13380a28f04e69fbb608094504f71fcd379363"
PRASHNA_CONCORDANCE_SHA256 = "89e71253ece14bb62925c2c4f881ce9349e0ca79192e500489473a5bcaef76fe"
PRASHNA_HELD = ['prashna-1-1', 'prashna-1-5', 'prashna-1-6', 'prashna-1-7', 'prashna-1-8', 'prashna-1-10', 'prashna-1-11', 'prashna-1-12', 'prashna-1-13', 'prashna-2-1', 'prashna-2-2', 'prashna-2-3', 'prashna-2-4', 'prashna-2-6', 'prashna-2-9', 'prashna-2-11', 'prashna-3-10', 'prashna-4-1', 'prashna-4-3', 'prashna-4-4', 'prashna-4-5', 'prashna-4-8', 'prashna-4-9', 'prashna-4-10', 'prashna-5-1', 'prashna-5-4', 'prashna-5-5', 'prashna-5-6', 'prashna-6-1', 'prashna-6-4', 'prashna-6-5', 'prashna-6-8']
PRASHNA_ANCILLARY_HELD = ['prashna-1-opening', 'prashna-historical-invocation', 'prashna-historical-closing']


def validate_prashna_historical(document, path, passages, book):
    """The owner approved only these pinned 35 historical correspondences."""
    if path != PRASHNA_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != PRASHNA_PACK_SHA256:
        raise ValueError("Unapproved Praśna historical translation pack")
    original = ROOT / "data/reader-additions/prashna-upanishad.json"
    if hashlib.sha256(original.read_bytes()).hexdigest() != PRASHNA_SOURCE_SHA256:
        raise ValueError("Changed Praśna original source")
    edition = document.get("edition", {})
    units = document["translations"]
    if (len(passages) != 67 or len(units) != 35 or set(units) != set(passages) - set(PRASHNA_HELD)
            or set(units) & set(PRASHNA_ANCILLARY_HELD)
            or [len(ch["passages"]) for ch in book["chapters"]] != [16, 13, 12, 11, 7, 8]
            or not book["chapters"][0].get("openingNote")
            or book.get("license") != "CC BY-NC-SA 4.0"
            or edition.get("sanskritEdition") != book["license"]
            or edition.get("sanskritSourceURL") != "https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_praznopaniSad-comm.xml"
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != "Max Müller" or edition.get("year") != 1884
            or edition.get("sourcePDFSha256") != PRASHNA_HISTORICAL_PDF_SHA256
            or edition.get("concordanceSha256") != PRASHNA_CONCORDANCE_SHA256):
        raise ValueError("Changed Praśna approved mapping scope or provenance")
    for pid, unit in units.items():
        pages = unit.get("printedPages")
        if (unit.get("historicalPassageId") != pid.replace("prashna-", "prashna-upanishad-muller-1884-", 1)
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or not isinstance(pages, list) or not pages or not all(type(p) is int and 271 <= p <= 284 for p in pages)
                or pages != list(range(pages[0], pages[-1] + 1))
                or unit.get("sourceLeaves") != [p + 58 for p in pages]
                or not unit.get("editionNote") or not isinstance(unit.get("historicalTypography"), list)
                or not isinstance(unit.get("sourceFootnoteMarkers"), list)):
            raise ValueError("Changed Praśna historical passage or locator: " + pid)


TAITTIRIYA_PACK = ROOT / "data/reader-translations-round1/taittiriya-upanishad/en.json"
TAITTIRIYA_PACK_SHA256 = "75d983120b923e4de05c25502c4c2c5c2389a76d94a6358a50596c4af764e702"
TAITTIRIYA_SOURCE_SHA256 = "5e7dff78f53106da90d7d76bf3a6cacca574c1353e4f661bdc1a9d8715dd851e"
TAITTIRIYA_HISTORICAL_PDF_SHA256 = "b96554e30544f78284c602578a13380a28f04e69fbb608094504f71fcd379363"
TAITTIRIYA_CONCORDANCE_SHA256 = "e5efa121a1ae24ad466876d5b023d803e661047eb95de85ba74a1155338d32df"
TAITTIRIYA_HELD = ['taittiriya-1-1-1', 'taittiriya-1-3-4', 'taittiriya-1-4-1', 'taittiriya-1-4-2', 'taittiriya-1-6-2', 'taittiriya-1-8-1', 'taittiriya-1-9-1', 'taittiriya-1-10-1', 'taittiriya-1-11-4', 'taittiriya-2-1-1', 'taittiriya-2-4-1', 'taittiriya-2-7-1', 'taittiriya-2-9-1', 'taittiriya-3-10-4', 'taittiriya-3-10-6']
TAITTIRIYA_ANCILLARY_HELD = ['taittiriya-2-opening', 'taittiriya-2-historical-closing', 'taittiriya-3-opening', 'taittiriya-3-historical-closing']


def validate_taittiriya_historical(document, path, passages, book):
    """The owner approved only these pinned 36 historical correspondences."""
    if path != TAITTIRIYA_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != TAITTIRIYA_PACK_SHA256:
        raise ValueError("Unapproved Taittirīya historical translation pack")
    original = ROOT / "data/reader-additions/taittiriya-upanishad.json"
    if hashlib.sha256(original.read_bytes()).hexdigest() != TAITTIRIYA_SOURCE_SHA256:
        raise ValueError("Changed Taittirīya original source")
    edition = document.get("edition", {})
    units = document["translations"]
    if (len(passages) != 51 or len(units) != 36 or set(units) != set(passages) - set(TAITTIRIYA_HELD)
            or set(units) & set(TAITTIRIYA_ANCILLARY_HELD)
            or [len(ch["passages"]) for ch in book["chapters"]] != [23, 13, 15]
            or any(not ch.get("openingNote") for ch in book["chapters"][1:])
            or book.get("license") != "CC BY-NC-SA 4.0"
            or edition.get("sanskritEdition") != book["license"]
            or edition.get("sanskritSourceURL") != "https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_taittirIyopaniSad-zaMkarabhASya.xml"
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != "Max Müller" or edition.get("year") != 1884
            or edition.get("sourcePDFSha256") != TAITTIRIYA_HISTORICAL_PDF_SHA256
            or edition.get("concordanceSha256") != TAITTIRIYA_CONCORDANCE_SHA256):
        raise ValueError("Changed Taittirīya approved mapping scope or provenance")
    for pid, unit in units.items():
        pages = unit.get("printedPages")
        if (unit.get("historicalPassageId") != pid.replace("taittiriya-", "taittiriya-upanishad-muller-1884-", 1)
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or not isinstance(pages, list) or not pages or not all(type(p) is int and 45 <= p <= 69 for p in pages)
                or pages != list(range(pages[0], pages[-1] + 1))
                or unit.get("sourceLeaves") != [p + 58 for p in pages]
                or not unit.get("historicalPrintedSegments")
                or not unit.get("editionNote") or not isinstance(unit.get("historicalTypography"), list)
                or not isinstance(unit.get("sourceFootnoteMarkers"), list)):
            raise ValueError("Changed Taittirīya historical passage or locator: " + pid)


AITAREYA_PACK = ROOT / "data/reader-translations-round1/aitareya-upanishad/en.json"
AITAREYA_PACK_SHA256 = "873d7ce6aff6b51dbebd4746ba6561f8b1f96f84b563cffd59b9ae02999edea2"
AITAREYA_SOURCE_SHA256 = "1fa78558b82daaaca36e91a7a58bd221267f0a551dddfa77b19b6e454108a438"
AITAREYA_HISTORICAL_PDF_SHA256 = "d974a0d787de9c7193fd7ec81282c2e7442ae7c2703e7131687c3b255c72b9b9"
AITAREYA_CONCORDANCE_SHA256 = "7876e35200bc507e4d0dfb3635da5d260febc048b946bbb9a20a329cc03f4d07"
AITAREYA_HELD = ['aitareya-1-2', 'aitareya-2-3', 'aitareya-3-3', 'aitareya-3-12', 'aitareya-3-13', 'aitareya-4-3', 'aitareya-4-4', 'aitareya-4-5', 'aitareya-5-1', 'aitareya-5-2', 'aitareya-5-3', 'aitareya-5-4']
AITAREYA_ANCILLARY_HELD = ['aitareya-1-opening', 'aitareya-2-opening', 'aitareya-3-opening', 'aitareya-4-opening', 'aitareya-5-opening', 'aitareya-historical-introduction', 'aitareya-historical-opening', 'aitareya-historical-p243-directive', 'aitareya-historical-p245-directive', 'aitareya-historical-separate-prayer']


def validate_aitareya_historical(document, path, passages, book):
    """The owner approved only these pinned 21 historical correspondences."""
    if path != AITAREYA_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != AITAREYA_PACK_SHA256:
        raise ValueError("Unapproved Aitareya historical translation pack")
    original = ROOT / "data/reader-additions/aitareya-upanishad.json"
    if hashlib.sha256(original.read_bytes()).hexdigest() != AITAREYA_SOURCE_SHA256:
        raise ValueError("Changed Aitareya original source")
    edition = document.get("edition", {})
    units = document["translations"]
    if (len(passages) != 33 or len(units) != 21 or set(units) != set(passages) - set(AITAREYA_HELD)
            or set(units) & set(AITAREYA_ANCILLARY_HELD)
            or [len(ch["passages"]) for ch in book["chapters"]] != [4, 5, 14, 6, 4]
            or any(not ch.get("openingNote") for ch in book["chapters"])
            or book.get("license") != "CC BY-SA 4.0; Sanskrit Wikisource contributors"
            or edition.get("sanskritEdition") != book["license"]
            or edition.get("sanskritSourceURL") != "https://sa.wikisource.org/wiki/Special:PermanentLink/230282"
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != "Max Müller" or edition.get("year") != 1879
            or edition.get("sourcePDFSha256") != AITAREYA_HISTORICAL_PDF_SHA256
            or edition.get("concordanceSha256") != AITAREYA_CONCORDANCE_SHA256):
        raise ValueError("Changed Aitareya approved mapping scope or provenance")
    for pid, unit in units.items():
        pages = unit.get("printedPages")
        if (unit.get("historicalPassageId") != pid.replace("aitareya-", "aitareya-upanishad-muller-1879-", 1)
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or not isinstance(pages, list) or not pages or not all(type(p) is int and 237 <= p <= 246 for p in pages)
                or pages != list(range(pages[0], pages[-1] + 1))
                or unit.get("sourceLeaves") != [p + 114 for p in pages]
                or not unit.get("historicalPrintedSegments")
                or not unit.get("editionNote") or not isinstance(unit.get("historicalTypography"), list)
                or not isinstance(unit.get("sourceFootnoteMarkers"), list)):
            raise ValueError("Changed Aitareya historical passage or locator: " + pid)


def validate_shvet_historical(document, books, path):
    expected_pin = {SHVET_PACK: SHVET_PACK_SHA256, SHVET_CH23: SHVET_CH23_SHA256, SHVET_CH4: SHVET_CH4_SHA256, SHVET_CH5: SHVET_CH5_SHA256, SHVET_CH6: SHVET_CH6_SHA256}.get(path)
    if not expected_pin or hashlib.sha256(path.read_bytes()).hexdigest() != expected_pin:
        raise ValueError("Unapproved Śvetāśvatara translation pack")
    corpus = ROOT / "data" / "reader-additions"
    sources = {
        "shvetashvatara-upanishad.json": "3edb71dc0f8d58f5cb7979b1dc786a07f53944d931088fdcbf0be672b2847bd2",
        "shvetashvatara-upanishad-muller-1884.json": "04bc775ce656223d265c0bf439b6c572a2c932f1e58741f55cc913bfbbc44e3d",
        "shvetashvatara-upanishad-muller-1884-print-witness.json": "2b84d1c2ee539a67872779521319755083bc80c9dd06cb8995171d55dc47842b",
        "shvetashvatara-upanishad-print-witness.json": "db9fe8e9b324ade1f89951bf08d7b77bacee9a90ba114bc2682cd9d3e94bff71",
    }
    for filename, expected in sources.items():
        if hashlib.sha256((corpus / filename).read_bytes()).hexdigest() != expected:
            raise ValueError("Changed Śvetāśvatara source witness: " + filename)
    numbered = {f"shvetashvatara-upanishad-1917-1-{n}" for n in range(1,17) if n not in SHVET_HELD}
    if path == SHVET_CH23:
        numbered = {f"shvetashvatara-upanishad-1917-2-{n}" for n in range(1,18) if n not in SHVET_CH2_HELD}
        numbered |= {f"shvetashvatara-upanishad-1917-3-{n}" for n in range(1,22) if n not in SHVET_CH3_HELD}
        if document.get("reviewId") != SHVET_CH23_ID:
            raise ValueError("Unapproved Śvetāśvatara Chapter 2–3 review identity")
    if path == SHVET_CH4:
        numbered = {f"shvetashvatara-upanishad-1917-4-{n}" for n in range(1,23) if n not in SHVET_CH4_HELD}
        if document.get("reviewId") != SHVET_CH4_ID:
            raise ValueError("Unapproved Śvetāśvatara Chapter 4 review identity")
    if path == SHVET_CH5:
        numbered = {f"shvetashvatara-upanishad-1917-5-{n}" for n in range(1,15) if n not in SHVET_CH5_HELD}
        if document.get("reviewId") != SHVET_CH5_ID:
            raise ValueError("Unapproved Śvetāśvatara Chapter 5 review identity")
    if path == SHVET_CH6:
        numbered = {f"shvetashvatara-upanishad-1917-6-{n}" for n in range(1,24) if n not in SHVET_CH6_HELD}
        if document.get("reviewId") != SHVET_CH6_ID:
            raise ValueError("Unapproved Śvetāśvatara Chapter 6 review identity")
    units = document["translations"]
    if set(units) != numbered or document["edition"]["sourceBookSha256"] != sources["shvetashvatara-upanishad-muller-1884.json"]:
        raise ValueError("Invalid Śvetāśvatara approved mapping set")
    historical = books["shvetashvatara-upanishad-muller-1884"]
    english = {p["id"]: p["text"] for c in historical["chapters"] for p in c["passages"]}
    witness = strict_json((corpus / "shvetashvatara-upanishad-muller-1884-print-witness.json").read_text())
    records = {r["id"]:r for r in witness["records"]}
    sanskrit_witness = strict_json((corpus / "shvetashvatara-upanishad-print-witness.json").read_text())
    original_records = {r["id"]:r for r in sanskrit_witness["units"]}
    for pid, unit in units.items():
        chapter, verse = pid.rsplit("-", 2)[-2:]
        eid = f"shvetashvatara-upanishad-muller-1884-{chapter}-{verse}"
        rec = records[eid]
        if (unit["historicalPassageId"] != eid or unit["text"] != english[eid]
                or digest(unit["text"]) != rec["textSha256"] or unit["historicalTextSha256"] != rec["textSha256"]
                or unit["printedPages"] != rec["printedPages"] or unit["sourceLeaves"] != rec["pdfPages"]
                or unit.get("sanskritPrintedPages") != original_records[f"{chapter}.{verse}"]["printedPages"]
                or (path == SHVET_CH23 and unit.get("reviewId") != SHVET_CH23_ID)
                or (path == SHVET_CH4 and unit.get("reviewId") != SHVET_CH4_ID)
                or (path == SHVET_CH5 and unit.get("reviewId") != SHVET_CH5_ID)
                or (path == SHVET_CH6 and unit.get("reviewId") != SHVET_CH6_ID)
                or not unit.get("editionNote")):
            raise ValueError("Invalid Śvetāśvatara historical unit: " + pid)



YOGA_PACK = ROOT / "data/reader-translations-round1/patanjali-yoga-sutras/en.json"
YOGA_PACK_SHA256 = "9370828b70c920b809fb9b2003e873cd75f14d4e05bd79cd02b1f564f6618572"
YOGA_SOURCE_SHA256 = "9170c0ce692fce093bff8b1b50dba8f4426c18959e2df4d08cbb7ce1ea15f164"
YOGA_PDF_SHA256 = "c7318dfe8e750eee5f7d4d9f8b60cd90692c68b37a25c07a846a1a02d0d88236"
YOGA_CONCORDANCE_SHA256 = ['cbb94ca15d20dfceed2e2f61f3b07a8a7155c6f56f78623f0ae1d8b138bc498f', '0481e7ff38340766f206067ebf0552e3fa07a1321248c538dba6e57b41e0ccc4', 'c4f34bca5da9778d7a2373eaab7615ebc05f6c8544757e7a8a0f4074a559c7a7', '0d01d441b40f79390c3bc7357ad0685a4a4b0c3e888e39953e2122918afcbacc']
YOGA_HELD = frozenset(['yoga-1-9', 'yoga-1-10', 'yoga-1-11', 'yoga-1-19', 'yoga-1-29', 'yoga-1-30', 'yoga-1-33', 'yoga-1-34', 'yoga-1-44', 'yoga-2-25', 'yoga-2-29', 'yoga-2-30', 'yoga-2-39', 'yoga-2-47', 'yoga-3-25', 'yoga-3-31', 'yoga-3-33', 'yoga-3-42', 'yoga-3-43', 'yoga-3-48', 'yoga-4-6', 'yoga-4-11', 'yoga-4-12', 'yoga-4-18', 'yoga-4-22', 'yoga-4-24', 'yoga-4-25', 'yoga-4-29', 'yoga-4-31', 'yoga-4-34'])


def validate_yoga_historical(document, path, passages, book):
    """Exact owner-approved Woods correspondences, not a new Sanskrit edition."""
    if path != YOGA_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != YOGA_PACK_SHA256:
        raise ValueError("Unapproved Yoga historical translation pack")
    if hashlib.sha256((ROOT / "data/reader-additions/patanjali-yoga-sutras.json").read_bytes()).hexdigest() != YOGA_SOURCE_SHA256:
        raise ValueError("Changed Yoga original source")
    edition, units = document.get("edition", {}), document["translations"]
    if (len(passages) != 195 or set(units) != set(passages) - YOGA_HELD
            or len(units) != 165 or [len(ch["passages"]) for ch in book["chapters"]] != [51,55,55,34]
            or book.get("license") != "CC BY-NC-SA 4.0; Philipp A. Maas and GRETIL"
            or edition.get("sanskritEdition") != book["license"]
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != "James Haughton Woods" or edition.get("year") != 1914
            or edition.get("sourcePDFSha256") != YOGA_PDF_SHA256
            or edition.get("concordanceSha256") != YOGA_CONCORDANCE_SHA256):
        raise ValueError("Changed Yoga approved mapping scope or provenance")
    for pid, unit in units.items():
        if (unit.get("historicalPassageId") != "patanjali-yoga-sutras-woods-1914-" + pid.removeprefix("yoga-")
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or not unit.get("editionNote")
                or not unit.get("historicalPrintedSegments")
                or not unit.get("printedPages")
                or not unit.get("sourceLeaves")
                or any(not isinstance(leaf, int) or not 34 <= leaf <= 45 for leaf in unit["sourceLeaves"])):
            raise ValueError("Changed Yoga passage or locator: " + pid)


DEVI_PACK = ROOT / "data/reader-translations-round1/devi-mahatmya/en.json"
DEVI_PACK_SHA256 = "6097855290f6040320a670f5a4a63978d7ac9d95de52b437758df4ea1e5c2cad"
DEVI_SOURCE_SHA256 = "702a8ee3640ff9b1324443ea07b0543e4f34b7549e1f7dcb005e23f2cd965fb5"
DEVI_DOSSIER_SHA256S = ['63d489552732b909b582094c58d64e2c2820d69583ea85a0487dfa38d98849f6', '2e3696bdb5244adc437bc305484ca71c1f41e0baacd97ec77c7051ce56345e56', 'd312ce2e7b51ece96407aa8eddcd215a6ba483b7616ea0cf723687e0c535efd5', 'cbb862b18c4c80a695ed23a6bb0d2c55f08ecf97eefc47877afded1035b8d5b8', '3b06073aa357a47e52eb08d7be9bb08c0e820676417848409b31bb69f6dd873c', '63e285a3786bc2a7fcf74c46a13477c63606477a8f02e67edcabc2b46181c994', '1501479356832caa7e68a71740352f625b0405c2d53ee5e53527a601da80db1e', '204dbb6499a550a998e182d5a87404c529e3e91c9de1f265e3732f4120e3c079', '5068af4a04264f72071eef3debdddaef9ada63ae1997d4e33899dce89725442a', 'a0dcb424140171d663c62600931dbb83fbfe29fcf34577170b443b7440b085b9', '4541777a388ce338d35f0de623c50aa8c63b87e229a90b24326fd8776ff7ffc6', '7f203991db10546bab4d5236f2b186f055c91f45e81656454ac9a3e2440cfef4', '9f27956de2ab4bbd6f2544fe0c45000020c9b29d2e60ffa9121a449641e949d5', '960ad0294a8fd8a9f6079eda9cb093350bfc882b99db8e8606da11ca47a9c2ed', 'c239d81357faab1626cea261fad65b1b8a9a29a7becb263467d0b39b1da41132', '6621bde0a48a252b8f29e25e032a28c17a7c226d8508f385aa895e75a5d571fe', '80bf05a6e59afe68da64b05543d5746d3d485532bc09f43533bc41d2c70d63af', '6fc7bc827538905560b03be2f97eb0df95e8c3519272328e500bab6c16f62e8b', 'e07eafc8610542bfbe6b4e67b384ca93ec765a93037ce993a8b3755402547387']
DEVI_SELECTED = (frozenset(f"devi-mahatmya-1-{n}" for n in (3,6,7,8,14,18,20,21,25,26,31,32,33,34,35,38,41,42,44,45,46,47,56,57,59,60,64,65,72,73,78))
                 | frozenset(f"devi-mahatmya-2-{n}" for n in (3,5,6,7,8,18,22,28,29,30,31,34,35,36,39,46,47,48,49,50,51,52,54,55,66,67,68))
                 | frozenset(f"devi-mahatmya-3-{n}" for n in (1,2,5,6,9,12,15,17,18,21,24,25,28,33,34,35,36,37,39,43,44))
                 | frozenset(f"devi-mahatmya-4-{n}" for n in (3,5,6,11,12,13,15,17,19,23,24,25,26,27,28,29,30,32,33,34,35,36))
                 | frozenset(f"devi-mahatmya-5-{n}" for n in (5,6,12,13,14,16,17,18,19,20,22,23,24,25,26,28,29,30,32,34,35,36,37,40,42,43,46,47,48,49,52,53,54,55,56,58,59,62,67,68,69,70,72,73,74,75,76,77,78,79))
                 | frozenset(f"devi-mahatmya-6-{n}" for n in (1,3,4,8,9,13,15))
                 | frozenset(f"devi-mahatmya-7-{n}" for n in (1,2,3,4,8,9,10,17,18,19,21,22,24,26))
                 | frozenset(f"devi-mahatmya-8-{n}" for n in (7,8,13,14,16,17,20,21,25,26,27,29,31,32,33,34,35,39,44,45,46,47,49,50,51,58,60,61))
                 | frozenset(f"devi-mahatmya-9-{n}" for n in (4,5,7,8,11,12,14,15,16,17,18,19,21,22,23,25,26,27,29,30,31,32,33,34))
                 | frozenset(f"devi-mahatmya-10-{n}" for n in (3,7,8,9,10,11,12,13,15,16,21,22,23))
                 | frozenset(f"devi-mahatmya-11-{n}" for n in (3,7,8,9,12,13,14,15,16,17,18,19,21,24,27,29,30,33,34,35,36,37,38,39,42,43,44,51))
                 | frozenset(f"devi-mahatmya-12-{n}" for n in (1,5,7,8,9,10,14,29,30,31,33,34,36))
                 | frozenset(f"devi-mahatmya-13-{n}" for n in (1,3,7,9,10,11,15,16,17)))
DEVI_SCOPE = (frozenset(f"devi-mahatmya-1-{n}" for n in range(1,79))
              | frozenset(f"devi-mahatmya-2-{n}" for n in range(1,71))
              | frozenset(f"devi-mahatmya-3-{n}" for n in range(1,45))
              | frozenset(f"devi-mahatmya-4-{n}" for n in range(1,39))
              | frozenset(f"devi-mahatmya-5-{n}" for n in range(1,80))
              | frozenset(f"devi-mahatmya-6-{n}" for n in range(1,21))
              | frozenset(f"devi-mahatmya-7-{n}" for n in range(1,27))
              | frozenset(f"devi-mahatmya-8-{n}" for n in range(1,62))
              | frozenset(f"devi-mahatmya-9-{n}" for n in range(1,40))
              | frozenset(f"devi-mahatmya-10-{n}" for n in range(1,28))
              | frozenset(f"devi-mahatmya-11-{n}" for n in range(1,52))
              | frozenset(f"devi-mahatmya-12-{n}" for n in range(1,39))
              | frozenset(f"devi-mahatmya-13-{n}" for n in range(1,18)))
DEVI_HELD = DEVI_SCOPE - DEVI_SELECTED


def validate_devi_historical(document, path, passages, book):
    """Exact owner-approved Pargiter excerpts; never publish held or unreviewed passages."""
    if path != DEVI_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != DEVI_PACK_SHA256:
        raise ValueError("Unapproved Devī Māhātmya historical translation pack")
    if hashlib.sha256((ROOT / "data/reader-additions/devi-mahatmya.json").read_bytes()).hexdigest() != DEVI_SOURCE_SHA256:
        raise ValueError("Changed Devī Māhātmya original source")
    edition, units = document.get("edition", {}), document["translations"]
    held = document.get("heldPassages", {})
    if (len(passages) != 588 or not DEVI_SCOPE <= passages.keys()
            or len(units) != 287 or set(units) != DEVI_SELECTED
            or set(held) != DEVI_HELD or len(held) != 301
            or any(not isinstance(reason, str) or not reason.strip() for reason in held.values())
            or [len(ch["passages"]) for ch in book["chapters"]] != [78,70,44,38,79,20,26,61,39,27,51,38,17]
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != "F. Eden Pargiter" or edition.get("year") != 1904
            or edition.get("sanskritEdition") != book["license"]
            or edition.get("ownerApprovedDossierSha256s") != DEVI_DOSSIER_SHA256S
            or edition.get("sourcePrintPages") != list(range(465,524))
            or edition.get("reviewedChapterCoverage") != {"1":{"selected":31,"held":47},"2":{"selected":27,"held":43},"3":{"selected":21,"held":23},"4":{"selected":22,"held":16},"5":{"selected":50,"held":29},"6":{"selected":7,"held":13},"7":{"selected":14,"held":12},"8":{"selected":28,"held":33},"9":{"selected":24,"held":15},"10":{"selected":13,"held":14},"11":{"selected":28,"held":23},"12":{"selected":13,"held":25},"13":{"selected":9,"held":8}}
            or "sourcePDFSha256" in edition
            or [edition.get(k) for k in ("numberedPassages","reviewedScopePassages","reviewedPassages","heldNumberedPassages","outsideScopePassages")] != [588,588,287,301,0]):
        raise ValueError("Changed Devī Māhātmya approved scope or provenance")
    for pid, unit in units.items():
        pages = unit.get("printedPages")
        if (unit.get("historicalPassageId") != "devi-mahatmya-pargiter-1904-" + pid.removeprefix("devi-mahatmya-")
                or unit.get("sourceSha256") != digest(passages[pid])
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or not isinstance(pages, list) or len(pages) not in (1,2)
                or any(type(page) is not int or not 466 <= page <= 523 for page in pages)
                or (len(pages)==2 and pages[1] != pages[0]+1)
                or not all((466 <= page <= 472) if pid.startswith("devi-mahatmya-1-") else (473 <= page <= 478) if pid.startswith("devi-mahatmya-2-") else (478 <= page <= 481) if pid.startswith("devi-mahatmya-3-") else (482 <= page <= 488) if pid.startswith("devi-mahatmya-4-") else (488 <= page <= 497) if pid.startswith("devi-mahatmya-5-") else (497 <= page <= 498) if pid.startswith("devi-mahatmya-6-") else (499 <= page <= 500) if pid.startswith("devi-mahatmya-7-") else (501 <= page <= 506) if pid.startswith("devi-mahatmya-8-") else (506 <= page <= 509) if pid.startswith("devi-mahatmya-9-") else (509 <= page <= 511) if pid.startswith("devi-mahatmya-10-") else (512 <= page <= 518) if pid.startswith("devi-mahatmya-11-") else (519 <= page <= 522) if pid.startswith("devi-mahatmya-12-") else (522 <= page <= 523) for page in pages)
                or not unit.get("editionNote")):
            raise ValueError("Changed Devī Māhātmya historical passage or locator: " + pid)


NP_HISTORICAL = {'narayana-upanishad': {'path': 'data/reader-translations-round1/narayana-upanishad/en.json', 'packSha256': 'bd0362e64f6f6a07eb1a3bc99a038d45414bbdb860cf5a707235d7b3ab4ab386', 'sourcePath': 'data/reader-additions/narayana-upanishad.json', 'sourceSha256': 'b4bfecfb79bd0e6347998a3c0ed700206535af0bd1629605f0712d2ea6c72b8b', 'ids': ('narayana-upanishad-1948-1',), 'held': ('narayana-upanishad-1948-opening-verse', 'narayana-upanishad-1948-opening-peace', 'narayana-upanishad-1948-2', 'narayana-upanishad-1948-3', 'narayana-upanishad-1948-4', 'narayana-upanishad-1948-5', 'narayana-upanishad-1948-closing-peace', 'narayana-upanishad-1948-colophon'), 'pages': {'narayana-upanishad-1948-1': [128]}, 'translator': 'K. Nārāyaṇasvāmi Aiyar', 'year': 1914, 'license': 'CC0 1.0 Universal'}, 'paduka-panchaka': {'path': 'data/reader-translations-round1/paduka-panchaka/en.json', 'packSha256': 'a9e890747defb77ab15e773a90910b767ae76159181dcb5f2d2f94941e8e5dcc', 'sourcePath': 'data/reader-additions/paduka-panchaka.json', 'sourceSha256': '77dec187054a8d40ab7cc56f9d30d093a70461e8962dcd72cb92c3a2ae62a73f', 'ids': ('paduka-panchaka-1924-1', 'paduka-panchaka-1924-2', 'paduka-panchaka-1924-3', 'paduka-panchaka-1924-5', 'paduka-panchaka-1924-6'), 'held': ('paduka-panchaka-1924-4', 'paduka-panchaka-1924-7'), 'pages': {'paduka-panchaka-1924-1': [166], 'paduka-panchaka-1924-2': [169], 'paduka-panchaka-1924-3': [172], 'paduka-panchaka-1924-5': [178], 'paduka-panchaka-1924-6': [179]}, 'translator': 'Arthur Avalon (Sir John Woodroffe)', 'year': 1924, 'license': 'Public domain (historical Sanskrit text)'}}
NP_REVIEW_SHA256 = "66b3201186a3bf57f8dccde4703754d31c331945d3619468343d76e64aeb477d"


def validate_np_historical(document, path, passages, book):
    """Owner-approved exact historical correspondences; originals and holds remain intact."""
    spec = NP_HISTORICAL[book["id"]]
    if path != ROOT / spec["path"] or hashlib.sha256(path.read_bytes()).hexdigest() != spec["packSha256"]:
        raise ValueError("Unapproved historical Nārāyaṇa/Pādukā pack")
    if hashlib.sha256((ROOT / spec["sourcePath"]).read_bytes()).hexdigest() != spec["sourceSha256"]:
        raise ValueError("Changed canonical original")
    edition, units, held = document.get("edition", {}), document["translations"], document.get("heldPassages", {})
    if (set(units) != set(spec["ids"]) or set(held) != set(spec["held"])
            or set(passages) != set(units) | set(held) or set(units) & set(held)
            or book.get("license") != spec["license"]
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != spec["translator"] or edition.get("year") != spec["year"]
            or edition.get("ownerApprovedDossierSha256") != NP_REVIEW_SHA256
            or edition.get("reviewedPassages") != len(units)
            or edition.get("heldPassages") != len(held)
            or edition.get("totalCanonicalUnits") != len(passages)):
        raise ValueError("Changed approved historical scope or provenance")
    for pid, unit in units.items():
        if (unit.get("sourceSha256") != digest(passages[pid])
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or unit.get("printedPages") != spec["pages"][pid]
                or not unit.get("editionNote") or not unit.get("historicalPassageId")
                or urlsplit(unit.get("sourceURL","")).scheme != "https"):
            raise ValueError("Changed approved historical passage or locator: " + pid)


BRAHMA_PACK = ROOT / "data/reader-translations-round1/brahma-sutra/en.json"
BRAHMA_PACK_SHA256 = "634a9e2f1912308156d0992b76d0f7243888e7419e9849fa74be2935f45bc9fe"
BRAHMA_SOURCE_SHA256 = "4920a1d7b23442d252c1d8e7aff7adb91b65458dbf714a65e42c56e8369ac8fb"
BRAHMA_PDF_SHA256 = "591e88df878c6e3f2b8cfb50d459159de868252e503ea9d3b053f603c6f95462"
BRAHMA_PARTI_SOURCE_URL = "https://archive.org/download/india.history.resource.90109/90109.pdf"
BRAHMA_PARTI_UNITS_SHA256 = "6334562e70cca1f5928c3ba73fc7948649652f6b4a163d9d9a16b15c822f48d6"
BRAHMA_PARTI_HELD_SHA256 = "b58dc3f41cfc277c4cc8a7a59153ff266f8566fd9ef724b2b539394a6f406eff"
BRAHMA_PARTII_REVIEW_ID = "thibaut-1896-part-ii-2-3"
BRAHMA_PARTII_FOURTH_REVIEW_ID = "thibaut-1896-part-ii-2-4"
BRAHMA_PARTII_THIRD_ADHYAYA_REVIEW_ID = "thibaut-1896-part-ii-3-1"
BRAHMA_PARTII_REST_REVIEW_ID = "thibaut-1896-part-ii-3-1-rest"
BRAHMA_PARTII_REST_COHORT_SHA256 = "1e2a518749a741017090f5d053b78ee1423e04e1ad3a15406c0749ce59bda13b"
BRAHMA_PARTII_REST_UNITS_SHA256 = "fd37f1de11487329f120b9cec9bf8398d583f5f8f25055c39529cf7317e733cb"
BRAHMA_PARTII_REST_HELD_SHA256 = "07a490233f2a6016eb430fee28c0e16d26757cf3c2b112f0911e51eb2c6e0c8b"
BRAHMA_PARTII_SECOND_PADA_REVIEW_ID = "thibaut-1896-part-ii-3-2-first"
BRAHMA_PARTII_SECOND_PADA_COHORT_SHA256 = "321cca841f33125891d891aa957577ab08f4bf8a009f6fe09aa49fb084daf24f"
BRAHMA_PARTII_SECOND_PADA_UNITS_SHA256 = "549759c433d991b2e1777bdbcc28c805d1e83d766a1cc6909e1b1fd29053c6c6"
BRAHMA_PARTII_SECOND_PADA_HELD_SHA256 = "9c88be594b237bbee01f0366632ed4580b97ef3882bbe97fd02e52644591ad46"
BRAHMA_PARTII_SECOND_PADA_REST_REVIEW_ID = "thibaut-1896-part-ii-3-2-rest"
BRAHMA_PARTII_SECOND_PADA_REST_COHORT_SHA256 = "631ce6d364d88a9cc612d40de46c1609ee8a07cbae5e2b755e7907c11f2b3bb8"
BRAHMA_PARTII_SECOND_PADA_REST_UNITS_SHA256 = "375670e1d813a178d5280e5e9634c76a31066aa784d46f1d79962af2bb0d4bed"
BRAHMA_PARTII_SECOND_PADA_REST_HELD_SHA256 = "3066d2fd7fa3b2540706b8320c475dec334f2fc25a735752e4a3cd168242827e"
BRAHMA_PARTII_SOURCE_URL = "https://archive.org/download/in.ernet.dli.2015.22559/2015.22559.The-Vedanta-sutras--Part-2.pdf"
BRAHMA_PARTII_PDF_SHA256 = "31b1cb13bac9de89f18845a574428c1a8847c4fccf27c6a0b483ef56b93223b5"
BRAHMA_PARTII_COHORT_SHA256 = "d6dd23a999c240459af3c0283b7f05def5ae101e302f397b159a89cb1ff7dc66"
BRAHMA_PARTII_FOURTH_COHORT_SHA256 = "73e71f8c3157f92058d768af6630f0e534d99b27fb976d1ac25fea3c16eeb0ec"
BRAHMA_PARTII_THIRD_ADHYAYA_COHORT_SHA256 = "4c368923839ceadd856aae86959da503b3e78a887f1fb14aeaab30d707de884a"
BRAHMA_PARTII_THIRD_ADHYAYA_UNITS_SHA256 = "d08f834581fe65249d8e8acbd07d0fb4d95b17b4879f869abb7742413cf3f1d0"
BRAHMA_PARTII_THIRD_ADHYAYA_HELD_SHA256 = "da3d2a8b76af967f2967d1e1710031b66c544f88a3b17759910351f1c932bfa9"
BRAHMA_PARTII_UNITS_SHA256 = "e607435a56f9a387f487374d76b710f8ec595ec7bbfa5e70849e10bd3db67515"
BRAHMA_PARTII_HELD_SHA256 = "2c67eeaa56c7a80ec3722c138c9747539eb8aaca98038d4a14f8ab8a80f4c93b"
BRAHMA_BASE_SCOPE = frozenset(f"brahma-sutra-1-2-{n}" for n in range(1, 17))
# Explicit canonical -> (historical print number, printed page) mapping; canonical IDs never shift.
BRAHMA_PRINT = {
    f"brahma-sutra-1-2-{n}": (f"1-2-{n}", p)
    for n, p in ((2, 109), (4, 112), (5, 112), (6, 112), (10, 117), (12, 121))
}
BRAHMA_PRINT.update({
    "brahma-sutra-1-1-1": ("1-1-1", 9),
    "brahma-sutra-1-2-17": ("1-2-16", 128),
    "brahma-sutra-1-2-24": ("1-2-23", 140),
    "brahma-sutra-1-2-30": ("1-2-29", 150),
    "brahma-sutra-1-2-31": ("1-2-30", 151),
    "brahma-sutra-1-1-2": ("1-1-2", 15),
    "brahma-sutra-1-1-3": ("1-1-3", 19),
    "brahma-sutra-1-1-4": ("1-1-4", 22),
    "brahma-sutra-1-1-5": ("1-1-5", 47),
    "brahma-sutra-1-1-6": ("1-1-6", 53),
    "brahma-sutra-1-1-7": ("1-1-7", 55),
    "brahma-sutra-1-1-8": ("1-1-8", 57),
    "brahma-sutra-1-1-10": ("1-1-9", 59),
    "brahma-sutra-1-1-11": ("1-1-10", 60),
    "brahma-sutra-1-1-12": ("1-1-11", 61),
    "brahma-sutra-1-1-13": ("1-1-12", 64),
    "brahma-sutra-1-1-14": ("1-1-13", 66),
    "brahma-sutra-1-1-15": ("1-1-14", 67),
    "brahma-sutra-1-1-16": ("1-1-15", 67),
    "brahma-sutra-1-1-17": ("1-1-16", 69),
    "brahma-sutra-1-1-18": ("1-1-17", 69),
    "brahma-sutra-1-1-19": ("1-1-18", 70),
    "brahma-sutra-1-1-20": ("1-1-19", 71),
    "brahma-sutra-1-1-21": ("1-1-20", 77),
    "brahma-sutra-1-1-22": ("1-1-21", 81),
    "brahma-sutra-1-1-23": ("1-1-22", 81),
    "brahma-sutra-1-1-24": ("1-1-23", 84),
    "brahma-sutra-1-1-25": ("1-1-24", 87),
    "brahma-sutra-1-1-26": ("1-1-25", 93),
    "brahma-sutra-1-1-27": ("1-1-26", 95),
    "brahma-sutra-1-1-28": ("1-1-27", 96),
    "brahma-sutra-1-1-29": ("1-1-28", 97),
    "brahma-sutra-1-1-30": ("1-1-29", 99),
    "brahma-sutra-1-1-31": ("1-1-30", 101),
    "brahma-sutra-1-1-32": ("1-1-31", 102),
    "brahma-sutra-1-3-1": ("1-3-1", 154),
    "brahma-sutra-1-3-2": ("1-3-2", 157),
    "brahma-sutra-1-3-4": ("1-3-5", 159),
    "brahma-sutra-1-3-5": ("1-3-6", 159),
    "brahma-sutra-1-3-8": ("1-3-9", 168),
    "brahma-sutra-1-3-9": ("1-3-10", 169),
    "brahma-sutra-1-3-13": ("1-3-14", 174),
    "brahma-sutra-1-3-16": ("1-3-17", 182),
    "brahma-sutra-1-3-17": ("1-3-18", 182),
    "brahma-sutra-1-3-19": ("1-3-20", 191),
    "brahma-sutra-1-3-28": ("1-3-29", 211),
    "brahma-sutra-1-3-29": ("1-3-30", 211),
    "brahma-sutra-1-3-41": ("1-3-40", 231),
    "brahma-sutra-1-3-42": ("1-3-41", 232),
    "brahma-sutra-1-3-43": ("1-3-42", 233),
    "brahma-sutra-1-3-44": ("1-3-43", 236),
    "brahma-sutra-1-4-2": ("1-4-2", 241),
    "brahma-sutra-1-4-4": ("1-4-4", 245),
    "brahma-sutra-1-4-6": ("1-4-6", 247),
    "brahma-sutra-1-4-7": ("1-4-7", 252),
    "brahma-sutra-1-4-8": ("1-4-8", 252),
    "brahma-sutra-1-4-9": ("1-4-9", 254),
    "brahma-sutra-1-4-12": ("1-4-12", 260),
    "brahma-sutra-1-4-13": ("1-4-13", 262),
    "brahma-sutra-1-4-17": ("1-4-17", 271),
    "brahma-sutra-1-4-18": ("1-4-18", 272),
    "brahma-sutra-1-4-20": ("1-4-20", 276),
    "brahma-sutra-1-4-23": ("1-4-23", 283),
    "brahma-sutra-1-4-24": ("1-4-24", 286),
    "brahma-sutra-1-4-28": ("1-4-27", 288),
    "brahma-sutra-1-4-29": ("1-4-28", 288),
    "brahma-sutra-2-1-1": ("2-1-1", 290),
    "brahma-sutra-2-1-3": ("2-1-3", 296),
    "brahma-sutra-2-1-5": ("2-1-5", 303),
    "brahma-sutra-2-1-6": ("2-1-6", 305),
    "brahma-sutra-2-1-7": ("2-1-7", 309),
    "brahma-sutra-2-1-8": ("2-1-8", 309),
    "brahma-sutra-2-1-9": ("2-1-9", 310),
    "brahma-sutra-2-1-10": ("2-1-10", 313),
    "brahma-sutra-2-1-13": ("2-1-12", 317),
    "brahma-sutra-2-1-16": ("2-1-15", 330),
    "brahma-sutra-2-1-17": ("2-1-16", 332),
    "brahma-sutra-2-1-19": ("2-1-19", 342),
    "brahma-sutra-2-1-20": ("2-1-20", 342),
    "brahma-sutra-2-1-23": ("2-1-23", 345),
    "brahma-sutra-2-1-24": ("2-1-24", 346),
    "brahma-sutra-2-1-25": ("2-1-25", 347),
    "brahma-sutra-2-1-26": ("2-1-26", 349),
    "brahma-sutra-2-1-27": ("2-1-27", 350),
    "brahma-sutra-2-1-29": ("2-1-29", 353),
    "brahma-sutra-2-1-30": ("2-1-30", 354),
    "brahma-sutra-2-1-31": ("2-1-31", 355),
    "brahma-sutra-2-1-33": ("2-1-33", 356),
    "brahma-sutra-2-1-36": ("2-1-37", 361),
    "brahma-sutra-2-2-6": ("2-2-8", 374),
    "brahma-sutra-2-2-7": ("2-2-9", 375),
    "brahma-sutra-2-2-9": ("2-2-10", 376),
    "brahma-sutra-2-2-12": ("2-2-13", 389),
    "brahma-sutra-2-2-13": ("2-2-14", 390),
    "brahma-sutra-2-2-14": ("2-2-15", 391),
    "brahma-sutra-2-2-15": ("2-2-16", 393),
    "brahma-sutra-2-2-16": ("2-2-17", 394),
    "brahma-sutra-2-2-19": ("2-2-20", 407),
    "brahma-sutra-2-2-20": ("2-2-21", 409),
    "brahma-sutra-2-2-21": ("2-2-22", 410),
    "brahma-sutra-2-2-22": ("2-2-23", 411),
    "brahma-sutra-2-2-24": ("2-2-25", 413),
    "brahma-sutra-2-2-25": ("2-2-26", 415),
    "brahma-sutra-2-2-26": ("2-2-27", 417),
    "brahma-sutra-2-2-27": ("2-2-28", 418),
    "brahma-sutra-2-2-28": ("2-2-29", 424),
    "brahma-sutra-2-2-30": ("2-2-32", 427),
    "brahma-sutra-2-2-33": ("2-2-35", 432),
    "brahma-sutra-2-2-34": ("2-2-36", 433),
    "brahma-sutra-2-2-38": ("2-2-41", 438),
    "brahma-sutra-2-2-40": ("2-2-43", 441),
    "brahma-sutra-2-2-42": ("2-2-45", 442),
})
# Independently reviewed historical text digests for this exact second-pada batch.
BRAHMA_SECOND_PADA_TEXT_SHA256 = {
    "brahma-sutra-2-2-6": "d8f21c52c2fa6296ac324c8ffae9649b85398b61fb8abfa40eb1284eb3979e62",
    "brahma-sutra-2-2-7": "51a3efab38a0ae749010b74be73e2c983a5147c77178cf451a9cb6cfc15df19c",
    "brahma-sutra-2-2-9": "521aad19b2cdb7273810a254e627d8928fe430ff8c53788b775ba462954f7e61",
    "brahma-sutra-2-2-12": "1bdd855b2eeab35754705b7d5012e132d0d2a6591f25221577836cba5fdc8272",
    "brahma-sutra-2-2-13": "ab5a0ca5ca5d9ea9a156297510221b2a82147d81cf68280e5555698a92972222",
    "brahma-sutra-2-2-14": "5de924993d12a50723566553b2e771bf9cb234e4134ac66fcccdfb773c2b499a",
    "brahma-sutra-2-2-15": "6d16f84f08ad9ed9894ebe3a7410fc10dff48fd833fe4b9a200a0e6a13216c09",
    "brahma-sutra-2-2-16": "21dea43826bbba81d124718a3110dcdcde3ea04fb3730990bb24a8dff4cce8b6",
    "brahma-sutra-2-2-19": "a474b328495f00cd291ceeb64a192991fedc812409ecb0ee81414cf83d93d755",
    "brahma-sutra-2-2-20": "749eb3ffc5365cfff3b7b6b54171d13fb7757dda7f554f2e6c97e4ba45f9bc11",
    "brahma-sutra-2-2-21": "a0217a3c02458a844c90cdf8a9aa725891dae11b4370f1bbb6c691115ccf0edb",
    "brahma-sutra-2-2-22": "8aa10c0d2f99495c5c38b921b5638931dafca1fdecf456c952825b55250372cc",
    "brahma-sutra-2-2-24": "2b448fe6c660b14caab59319c4168cb901b772f6c63c8f1f17e207d5dcce9c16",
    "brahma-sutra-2-2-25": "3dd1b4ef9d4c71ebdc03d837670a04c77ab80d8ef84ee6531e84994bce271d57",
    "brahma-sutra-2-2-26": "7f088c3222fcd26121c4eea6a7469115c64d42aa45f64c1f4a605936823ba91e",
    "brahma-sutra-2-2-27": "e0ccbc9b5e2a37f5e238bfad5f2feea1fa261b20a3c85796bcca93d58371e16d",
    "brahma-sutra-2-2-28": "3d9fb7c4e4db1ebb3a90447b7c7d9f5919219d6fdf88515283f864a2b8df6b50",
    "brahma-sutra-2-2-30": "fd7ffd496286708032ca67930018f7817e04e5fc9c00b2d57ce3ac69a86597f1",
    "brahma-sutra-2-2-33": "e9c9847e6bc59d499be4f90bbb2f8569098365cb0549088cbcb7831cc3bd4f5b",
    "brahma-sutra-2-2-34": "b09cd0b08a2e6da4a0a560d041090deb7e40144ccad9850d58f1c58269897e58",
    "brahma-sutra-2-2-38": "060d870cd367b4cd059fb412348bcefbed1ede913ecda30edf4d12c1d99981cb",
    "brahma-sutra-2-2-40": "fbb6e0e9bca976279e37ae8a2396829765e1857f145a9b734be21d5d594bb360",
    "brahma-sutra-2-2-42": "418b3c64d32c142f14956f240a7b3ed16a78c380215d2ed521c25f52c2195f6c",
}
# Part II is a separate physical volume with its own historical numbering and leaf offset.
BRAHMA_PARTII_PRINT = {
    "brahma-sutra-2-3-4": ("2-3-5", 7),
    "brahma-sutra-2-3-7": ("2-3-7", 13),
    "brahma-sutra-2-3-8": ("2-3-8", 18),
    "brahma-sutra-2-3-9": ("2-3-9", 19),
    "brahma-sutra-2-3-10": ("2-3-10", 20),
    "brahma-sutra-2-3-15": ("2-3-14", 25),
    "brahma-sutra-2-3-18": ("2-3-17", 29),
    "brahma-sutra-2-3-19": ("2-3-18", 33),
    "brahma-sutra-2-3-24": ("2-3-23", 38),
    "brahma-sutra-2-3-25": ("2-3-24", 38),
    "brahma-sutra-2-3-26": ("2-3-25", 39),
    "brahma-sutra-2-3-31": ("2-3-31", 47),
    "brahma-sutra-2-3-32": ("2-3-32", 48),
    "brahma-sutra-2-3-33": ("2-3-33", 49),
    "brahma-sutra-2-3-35": ("2-3-36", 50),
    "brahma-sutra-2-3-36": ("2-3-37", 51),
    "brahma-sutra-2-3-37": ("2-3-38", 51),
    "brahma-sutra-2-3-38": ("2-3-39", 52),
    "brahma-sutra-2-3-39": ("2-3-40", 52),
    "brahma-sutra-2-3-43": ("2-3-44", 62),
    "brahma-sutra-2-3-44": ("2-3-45", 63),
    "brahma-sutra-2-3-46": ("2-3-47", 65),
    "brahma-sutra-2-3-47": ("2-3-48", 66),
    "brahma-sutra-2-3-48": ("2-3-49", 68),
    "brahma-sutra-2-3-50": ("2-3-51", 70),
    "brahma-sutra-2-3-51": ("2-3-52", 71),
    "brahma-sutra-2-4-1": ("2-4-1", 74),
    "brahma-sutra-2-4-3": ("2-4-4", 78),
    "brahma-sutra-2-4-5": ("2-4-6", 80),
    "brahma-sutra-2-4-6": ("2-4-7", 84),
    "brahma-sutra-2-4-7": ("2-4-8", 84),
    "brahma-sutra-2-4-8": ("2-4-9", 85),
    "brahma-sutra-2-4-10": ("2-4-11", 88),
    "brahma-sutra-2-4-11": ("2-4-12", 89),
    "brahma-sutra-2-4-12": ("2-4-13", 90),
    "brahma-sutra-2-4-14": ("2-4-16", 93),
    "brahma-sutra-2-4-15": ("2-4-17", 93),
    "brahma-sutra-2-4-17": ("2-4-20", 96),
    "brahma-sutra-2-4-18": ("2-4-21", 99),
    "brahma-sutra-3-1-1": ("3-1-1", 101),
    "brahma-sutra-3-1-2": ("3-1-2", 104),
    "brahma-sutra-3-1-3": ("3-1-3", 105),
    "brahma-sutra-3-1-4": ("3-1-4", 105),
    "brahma-sutra-3-1-6": ("3-1-6", 108),
    "brahma-sutra-3-1-10": ("3-1-10", 120),
    "brahma-sutra-3-1-11": ("3-1-11", 121),
    "brahma-sutra-3-1-14": ("3-1-14", 123),
    "brahma-sutra-3-1-15": ("3-1-15", 123),
    "brahma-sutra-3-1-16": ("3-1-16", 123),
    "brahma-sutra-3-1-17": ("3-1-17", 123),
    "brahma-sutra-3-1-18": ("3-1-18", 125),
    "brahma-sutra-3-1-22": ("3-1-22", 126),
    "brahma-sutra-3-1-23": ("3-1-23", 128),
    "brahma-sutra-3-1-26": ("3-1-26", 131),
    "brahma-sutra-3-1-27": ("3-1-27", 132),
    "brahma-sutra-3-2-3": ("3-2-3", 134),
    "brahma-sutra-3-2-8": ("3-2-8", 146),
    "brahma-sutra-3-2-9": ("3-2-9", 147),
    "brahma-sutra-3-2-11": ("3-2-11", 152),
    "brahma-sutra-3-2-12": ("3-2-12", 153),
    "brahma-sutra-3-2-13": ("3-2-13", 154),
    "brahma-sutra-3-2-14": ("3-2-14", 155),
    "brahma-sutra-3-2-16": ("3-2-16", 156),
    "brahma-sutra-3-2-17": ("3-2-17", 157),
    "brahma-sutra-3-2-18": ("3-2-18", 157),
    "brahma-sutra-3-2-21": ("3-2-22", 166),
    "brahma-sutra-3-2-22": ("3-2-23", 171),
    "brahma-sutra-3-2-23": ("3-2-24", 171),
    "brahma-sutra-3-2-25": ("3-2-26", 173),
    "brahma-sutra-3-2-29": ("3-2-30", 174),
    "brahma-sutra-3-2-31": ("3-2-32", 176),
    "brahma-sutra-3-2-32": ("3-2-33", 177),
    "brahma-sutra-3-2-33": ("3-2-34", 178),
    "brahma-sutra-3-2-34": ("3-2-35", 179),
    "brahma-sutra-3-2-35": ("3-2-36", 179),
    "brahma-sutra-3-2-36": ("3-2-37", 180),
    "brahma-sutra-3-2-37": ("3-2-38", 180),
    "brahma-sutra-3-2-38": ("3-2-39", 181),
    "brahma-sutra-3-2-40": ("3-2-41", 182),
}
BRAHMA_PARTII_TEXT_SHA256 = {
    "brahma-sutra-2-3-4": "78f924a1bb30197a80c335f9a0b6c4427bf5c1e048b628d5852db1e6d679d9ac",
    "brahma-sutra-2-3-7": "445513761c17e069c3eaec4568819f08d3128761f611e6962595b9c68226cc39",
    "brahma-sutra-2-3-8": "a04981f891a1d31f596096dff0f4246e5f1e20a1d514d2481d99ca246ca5c977",
    "brahma-sutra-2-3-9": "68e5d35a48b911add82ce58250a0db42a5706f578523fc92e6ac903193dd6eef",
    "brahma-sutra-2-3-10": "c6f139dc655b9c6826829e6b4075347eb213737242489ceb3eba1db0666f6208",
    "brahma-sutra-2-3-15": "c27b7397bf55e266be5e3e4272e1252e3e421561e23ecad966a11cec6bc443a8",
    "brahma-sutra-2-3-18": "34708bc9d3d223ee9e971e635f9cc579a9d34310572f3f9df1be1a320b002138",
    "brahma-sutra-2-3-19": "72387fce80fcc9104597eed6ebf41d078f564140eb9f13e676fd35acd72c6bd3",
    "brahma-sutra-2-3-24": "3ec6b3c0cded70df1d182605fbbb678e26563630a094581ee6212cba94349451",
    "brahma-sutra-2-3-25": "c2648a34c2871d55ace8d249dbe6d7de62dfae1f4a2cf5386d1bca5b37434256",
    "brahma-sutra-2-3-26": "3e9b89389bfb7089b1eca1b0ae656bd454a5e3252ac51d2c1cb9ecf765c22cac",
    "brahma-sutra-2-3-31": "94c2a17446409afe6a9eafbb849a097ac67be386a97b6c4f03a06532d0f43918",
    "brahma-sutra-2-3-32": "46ad8348cdf5b591267f0031ce64ffc110a563464e5de306405647e6dfaf3093",
    "brahma-sutra-2-3-33": "6aa00a5e3c4c413655c032e2d3327c3eef351158f392cb8673741e8f0b7bd90a",
    "brahma-sutra-2-3-35": "10dba8a011b2b230892b0e41ab885a14e83c7873e76a6e448485a91f86081910",
    "brahma-sutra-2-3-36": "988b528badc761068dd8d15fd5bfeb57b0e1a71aaa158a2b197eb1ae8b75a244",
    "brahma-sutra-2-3-37": "7a9db385aa0f794b2a25744db123bc0fec012afe13f666217ab0848f14fc5372",
    "brahma-sutra-2-3-38": "c12ed2f093ca1501165fbb3765f921f78c41ab944d96cc342166a1f34a4be54e",
    "brahma-sutra-2-3-39": "cac7831cfc1a4b4b8b60d06efe0d775f7425deeedd0a850f8898cc712d71429b",
    "brahma-sutra-2-3-43": "d3c290107974e3b8b39d1c514d51bf9d49e37facc861ead24176185c23d2dac6",
    "brahma-sutra-2-3-44": "9f4e781ec4553c39f6496529bcb023a501a6a7a8f7d2e356362b9e45cb8afcb5",
    "brahma-sutra-2-3-46": "93f9ef3e52a50c0690c11be736404f810ae18ccdd78c57038b0f90371837a8a7",
    "brahma-sutra-2-3-47": "9ebf3193c9f49ea7a43ed502fcad21150d8589af6f6f31bb3158f62e0747c81b",
    "brahma-sutra-2-3-48": "471ed8fe064f266051140820e8476ecb3266c97ee7529e132a3b62bbc494bbf9",
    "brahma-sutra-2-3-50": "7d83ba90a4ce9bed60f45212ef313bda4b4bd36af9495d2b2931b630956893eb",
    "brahma-sutra-2-3-51": "36c62a2746c05c8377f6902965212c9745bd9b8cb63d118a301e5ad081d934d2",
    "brahma-sutra-2-4-1": "1d5f8d08e03e95dfb22d01d7e5de348c891d79ee8bbeb908beb8fe3b2999ff84",
    "brahma-sutra-2-4-3": "6da9259f5bba661f18232137ca432b437bab07dbb6c55272f78a9377d9acf478",
    "brahma-sutra-2-4-5": "3167c90b3c4000f575d2c779419c3bebe5f599042d9b595d155646be174c7b88",
    "brahma-sutra-2-4-6": "07378ab65b695581530bbdcd8462b08cee54bd3c6535d40646681c5201e2ce86",
    "brahma-sutra-2-4-7": "4c2c0db39e1d260e7290b5e239fd966ec3a4e5a6e5c4a32c5242f980e335ba26",
    "brahma-sutra-2-4-8": "fc7cd25af2296d7543a5facde25544adb8c08e6a94c3aa52890b0b934d29de5a",
    "brahma-sutra-2-4-10": "d0411d358c4531afd328293d164becf7c9b0c66beda771fb4ad23c2396505e61",
    "brahma-sutra-2-4-11": "0f9e5fa8f3589c9433a228b770196605afc938628d6ae6657c974813d1d1dc89",
    "brahma-sutra-2-4-12": "b494eefcca4c88b072f6a8810515d59cd07fb53e8255b070479286c2d00643a4",
    "brahma-sutra-2-4-14": "d483ccae5c7a72736b615a3e08e355c8fb37848b246c7f7a9941298655a8ab61",
    "brahma-sutra-2-4-15": "1e02ddb89865ecdc6de7ea9802390f0bd57c2fb8cc41aa697c8f81c6df388e01",
    "brahma-sutra-2-4-17": "e2c39678e9076928da9771d57b503030dc696b3b037aff3cff048c04186d8712",
    "brahma-sutra-2-4-18": "a98cbd38537ae4b4b56213392f66ba7246a2560ddd23f860c3042c3e9bb29def",
    "brahma-sutra-3-1-1": "b629ee2e0ebfe8443efc24d41f6df3f13298098901f4eaf453f3ff0078bcfb49",
    "brahma-sutra-3-1-2": "1b60b40e4e27126d307cc39deef6654934cb3ed638af9bcfe32a5133c334dd31",
    "brahma-sutra-3-1-3": "d2972cd3a4528b7a77c0b6544e581b97a1fdec02b6e294d7e59cace6ff14d0a0",
    "brahma-sutra-3-1-4": "668589caaaedd87ac773cd571a648419a8f7feabd9c2366d671a7e98052b40e9",
    "brahma-sutra-3-1-6": "5fa931fbbf791a24cb46ce0b7dbe077cd4355e491f943252c43056c9acfdc8f8",
    "brahma-sutra-3-1-10": "48201adea0fb889c2bebbb200db13347d584cd7209f888cb029746caea6d1042",
    "brahma-sutra-3-1-11": "c3099cbedfebc3f8f8b8a3ce64dac36b10134da207d502f43df57089214ad8de",
    "brahma-sutra-3-1-14": "b65e55aad06c32de8bc124497a6c84c2c3fac6cdecdfbdb784ea207b68a063e6",
    "brahma-sutra-3-1-15": "ea8aa4a77e867a71f5adaab4d844d17d675c31f7cfc8e29d93ad173f5c900341",
    "brahma-sutra-3-1-16": "3ddd5e927011741e4bb4a0a27ae52485c268b600c8561abb54782b1b78e7f7b6",
    "brahma-sutra-3-1-17": "82e15f1a0be8050fbc29ba0659634003e0b1dabf4dec60486a6afc2af286e3c6",
    "brahma-sutra-3-1-18": "ec906c3f5d6347c359e1d96af4e06670dfe0b0f8e9bfc4e4284f88f928e05391",
    "brahma-sutra-3-1-22": "84f8a5e08c8a007cacee94743cfb332204dfac28bf5d627065b84e2291b4ab44",
    "brahma-sutra-3-1-23": "9916ef338848ca3ae61700ba253f6d1cb69b20e4ee3776f00d73a23feadda057",
    "brahma-sutra-3-1-26": "99003321c44bec0bc5134821fb2db112b028295247ba5685468585bd7799bbe7",
    "brahma-sutra-3-1-27": "640fb1ac062bd8e09d5ba9b08a75ee0707c35deb2427ecaf9d48c97e1893bbe2",
    "brahma-sutra-3-2-3": "26da5a4fede1dab8d991d56c281c98be9fa8eb28d5941eff647b454e06e44c51",
    "brahma-sutra-3-2-8": "af5e53868aec7071f08648bba3dde97e652d68d8133dbeb6bbfe8099b3a473a0",
    "brahma-sutra-3-2-9": "0e457c6091f8f23ac56e32e45aac38e893d779c854014d23862b670392e38902",
    "brahma-sutra-3-2-11": "06e0c5abd83524138c4ef9a4b1363796ccd25e0154659a9771d5f036f29b428e",
    "brahma-sutra-3-2-12": "cff0d05bae2a7764288a022809c00fa2a284fd4cd4ce9256b25a34e44dd42475",
    "brahma-sutra-3-2-13": "5f0458de27137d999c5262127b2fcbaf92f376841bae8fa833e855314eb343cc",
    "brahma-sutra-3-2-14": "aaf9ae9b935443fd9ca5a12ba9483eabf7a45fbd719de69539a8fef7344e2c09",
    "brahma-sutra-3-2-16": "d4c51ad77e1c299a2c449d5cdb85cf49a03f0cb692a6e1fef983c98848710b8f",
    "brahma-sutra-3-2-17": "d8ab9d94ebb2c30939a528933f31e6065208e4dff52bbbb48179ed189a6694a2",
    "brahma-sutra-3-2-18": "1579acaba8000bb1cb5443e0636a99be840d9854fce2c1a9076f059991b1499d",
    "brahma-sutra-3-2-21": "7d38699393630cbd08528b5f23a248f4acd409609be0003cf1a9cd112152491f",
    "brahma-sutra-3-2-22": "111ce604adfb4dded49e89d407e937d0a2da6032a3105c8134fc82bbcc2dce87",
    "brahma-sutra-3-2-23": "943a7c07868488944a84e38ab8018e1d5e1e73dc307099d07452f0ce8ea362e3",
    "brahma-sutra-3-2-25": "08145234e91f878cdb486ff386ff97a87d40dc81575a688bd2f14721ad1511ee",
    "brahma-sutra-3-2-29": "f574b3d689343b1edd50d0607538fe61addb5e3e50d348a293bbdd29899f99c7",
    "brahma-sutra-3-2-31": "9416c0b4bd465a2257dfba12266fb3721df5d2ef0ba8b4da2589e1d004d8f8f9",
    "brahma-sutra-3-2-32": "0929469e31da106db47769cb1930e03d78fca9c231fb910e4ccd9260ca16ed16",
    "brahma-sutra-3-2-33": "be0bcf02052d3b8719f41adb9ab3577a6ea6d5c7af7b7846072420222cacc621",
    "brahma-sutra-3-2-34": "d5ba8e6d949ba29cedf726ad095c4e31ea4d099058f26732f6e93f52baa1edd4",
    "brahma-sutra-3-2-35": "4e59691391a283a7823338c239a7478a8da2a45236100af8f5d767b604b915eb",
    "brahma-sutra-3-2-36": "72723e70a17380b7736fa11d63cd44d29b8a11b11c90201809b122dd759bbdc9",
    "brahma-sutra-3-2-37": "9caa0243936686027a346678ab19a467b0069eb8068fa9ebcf67892057753023",
    "brahma-sutra-3-2-38": "d97e019335aa3d0e78d6a87e0cdf641ad493363d1d583466947ece9490d52324",
    "brahma-sutra-3-2-40": "6ce643b921a6b02481d777fb5c9343191263a47799bf0b0a68b2643628f01874",
}
BRAHMA_PARTII_REVIEW_FOR = {pid: (BRAHMA_PARTII_SECOND_PADA_REST_REVIEW_ID if pid.startswith("brahma-sutra-3-2-") and int(pid.rsplit("-",1)[1]) >= 21
                                  else BRAHMA_PARTII_SECOND_PADA_REVIEW_ID if pid.startswith("brahma-sutra-3-2-")
                                  else BRAHMA_PARTII_REST_REVIEW_ID if pid.startswith("brahma-sutra-3-1-") and int(pid.rsplit("-",1)[1]) >= 16
                                  else BRAHMA_PARTII_THIRD_ADHYAYA_REVIEW_ID if pid.startswith("brahma-sutra-3-1-")
                                  else BRAHMA_PARTII_FOURTH_REVIEW_ID if pid.startswith("brahma-sutra-2-4-")
                                  else BRAHMA_PARTII_REVIEW_ID) for pid in BRAHMA_PARTII_PRINT}
# The full Part I heading crosses the printed page boundary in these six cases.
BRAHMA_EXTRA_PAGE = {"brahma-sutra-1-1-14": 67, "brahma-sutra-1-1-16": 68, "brahma-sutra-1-4-4": 246, "brahma-sutra-1-4-8": 253, "brahma-sutra-1-4-18": 273, "brahma-sutra-2-1-8": 310}
BRAHMA_PARTI_SCOPE = BRAHMA_BASE_SCOPE | BRAHMA_PRINT.keys() | {"brahma-sutra-1-1-9"} | frozenset(f"brahma-sutra-1-3-{n}" for n in range(1, 45)) | frozenset(f"brahma-sutra-1-4-{n}" for n in range(1, 30)) | frozenset(f"brahma-sutra-2-1-{n}" for n in range(1, 37)) | frozenset(f"brahma-sutra-2-2-{n}" for n in range(1, 43))
BRAHMA_PARTI_HELD = BRAHMA_PARTI_SCOPE - BRAHMA_PRINT.keys()
BRAHMA_PARTII_PRIOR_SCOPE = frozenset(f"brahma-sutra-2-3-{n}" for n in range(1, 53)) | frozenset(f"brahma-sutra-2-4-{n}" for n in range(1, 20))
BRAHMA_PARTII_THIRD_ADHYAYA_SCOPE = frozenset(f"brahma-sutra-3-1-{n}" for n in range(1, 16))
BRAHMA_PARTII_REST_SCOPE = frozenset(f"brahma-sutra-3-1-{n}" for n in range(16, 28))
BRAHMA_PARTII_SECOND_PADA_SCOPE = frozenset(f"brahma-sutra-3-2-{n}" for n in range(1, 21))
BRAHMA_PARTII_SECOND_PADA_REST_SCOPE = frozenset(f"brahma-sutra-3-2-{n}" for n in range(21, 41))
BRAHMA_PARTII_EXTRA_PAGE = {"brahma-sutra-3-1-22": 127, "brahma-sutra-3-2-12": 154, "brahma-sutra-3-2-21": 167}
BRAHMA_PARTII_SCOPE = BRAHMA_PARTII_PRIOR_SCOPE | BRAHMA_PARTII_THIRD_ADHYAYA_SCOPE | BRAHMA_PARTII_REST_SCOPE | BRAHMA_PARTII_SECOND_PADA_SCOPE | BRAHMA_PARTII_SECOND_PADA_REST_SCOPE
BRAHMA_SCOPE = BRAHMA_PARTI_SCOPE | BRAHMA_PARTII_SCOPE
BRAHMA_HELD = BRAHMA_SCOPE - (BRAHMA_PRINT.keys() | BRAHMA_PARTII_PRINT.keys())


def _brahma_value_sha256(value):
    """Stable value pin; old approved records remain unchanged even if the outer pack is repinned."""
    return digest(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")))


def validate_brahma_historical(document, path, passages, book):
    """197 exact owner-approved historical headings, with distinct Part I/II provenance."""
    if path != BRAHMA_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != BRAHMA_PACK_SHA256:
        raise ValueError("Unapproved historical Brahma Sutra pack")
    if hashlib.sha256((ROOT / "data/reader-additions/brahma-sutra.json").read_bytes()).hexdigest() != BRAHMA_SOURCE_SHA256:
        raise ValueError("Changed Brahma Sutra canonical original")
    edition, units, held = document.get("edition", {}), document["translations"], document.get("heldPassages", {})
    review = document.get("review")
    cohorts = document.get("reviewCohorts")
    if (not isinstance(edition, dict) or not isinstance(review, dict)
            or not isinstance(cohorts, dict) or set(cohorts) != {BRAHMA_PARTII_REVIEW_ID, BRAHMA_PARTII_FOURTH_REVIEW_ID, BRAHMA_PARTII_THIRD_ADHYAYA_REVIEW_ID, BRAHMA_PARTII_REST_REVIEW_ID, BRAHMA_PARTII_SECOND_PADA_REVIEW_ID, BRAHMA_PARTII_SECOND_PADA_REST_REVIEW_ID}
            or not isinstance(units, dict) or not isinstance(held, dict)
            or any(not isinstance(unit, dict) for unit in units.values())):
        raise ValueError("Changed approved Brahma Sutra volume records")
    for review_id, cohort_sha in ((BRAHMA_PARTII_REVIEW_ID, BRAHMA_PARTII_COHORT_SHA256),
                                  (BRAHMA_PARTII_FOURTH_REVIEW_ID, BRAHMA_PARTII_FOURTH_COHORT_SHA256),
                                  (BRAHMA_PARTII_THIRD_ADHYAYA_REVIEW_ID, BRAHMA_PARTII_THIRD_ADHYAYA_COHORT_SHA256),
                                  (BRAHMA_PARTII_REST_REVIEW_ID, BRAHMA_PARTII_REST_COHORT_SHA256),
                                  (BRAHMA_PARTII_SECOND_PADA_REVIEW_ID, BRAHMA_PARTII_SECOND_PADA_COHORT_SHA256),
                                  (BRAHMA_PARTII_SECOND_PADA_REST_REVIEW_ID, BRAHMA_PARTII_SECOND_PADA_REST_COHORT_SHA256)):
        cohort = cohorts[review_id]
        if (not isinstance(cohort, dict) or set(cohort) != {"review", "edition"}
                or not isinstance(cohort["edition"], dict) or not isinstance(cohort["review"], dict)):
            raise ValueError("Invalid historical Part II cohort")
        part2_edition, part2_review = cohort["edition"], cohort["review"]
        if (part2_edition.get("kind") != "historical-english-translation"
                or part2_edition.get("translator") != "George Thibaut"
                or part2_edition.get("year") != 1896 or part2_edition.get("volume") != "Part II"
                or part2_edition.get("sourceURL") != BRAHMA_PARTII_SOURCE_URL
                or part2_edition.get("sourcePDFSha256") != BRAHMA_PARTII_PDF_SHA256
                or part2_review.get("evidence") != BRAHMA_PARTII_SOURCE_URL
                or _brahma_value_sha256(cohort) != cohort_sha):
            raise ValueError("Changed approved historical Part II edition or review witness")
    if (len(passages) != 545 or not BRAHMA_SCOPE <= passages.keys()
            or set(units) != BRAHMA_PRINT.keys() | BRAHMA_PARTII_PRINT.keys()
            or BRAHMA_PRINT.keys() & BRAHMA_PARTII_PRINT.keys()
            or set(held) != BRAHMA_HELD or set(units) & set(held)
            or len(set(passages) - BRAHMA_SCOPE) != 204
            or len({unit.get("historicalPassageId") for unit in units.values()}) != 197
            or book.get("license") != "CC BY-NC-SA 4.0; Sansknet Project and Göttingen Register of Electronic Texts in Indian Languages (GRETIL), SUB Göttingen"
            or edition.get("kind") != "historical-english-translation"
            or edition.get("translator") != "George Thibaut" or edition.get("year") != 1890
            or edition.get("sourceURL") != BRAHMA_PARTI_SOURCE_URL
            or review.get("evidence") != BRAHMA_PARTI_SOURCE_URL
            or edition.get("sourcePDFSha256") != BRAHMA_PDF_SHA256
            or [edition.get(k) for k in ("numberedPassages", "reviewedScopePassages", "reviewedPassages",
                                         "heldNumberedPassages", "outsideScopePassages")] != [545, 341, 197, 144, 204]):
        raise ValueError("Changed approved Brahma Sutra scope or provenance")
    if (_brahma_value_sha256({pid: units[pid] for pid in BRAHMA_PRINT}) != BRAHMA_PARTI_UNITS_SHA256
            or _brahma_value_sha256({pid: held[pid] for pid in BRAHMA_PARTI_HELD}) != BRAHMA_PARTI_HELD_SHA256):
        raise ValueError("Changed previously approved Part I unit or hold values")
    if (_brahma_value_sha256({pid: units[pid] for pid in BRAHMA_PARTII_PRINT.keys() & BRAHMA_PARTII_PRIOR_SCOPE}) != BRAHMA_PARTII_UNITS_SHA256
            or _brahma_value_sha256({pid: held[pid] for pid in BRAHMA_PARTII_PRIOR_SCOPE - BRAHMA_PARTII_PRINT.keys()}) != BRAHMA_PARTII_HELD_SHA256):
        raise ValueError("Changed previously approved Part II unit or hold values")
    if (_brahma_value_sha256({pid: units[pid] for pid in BRAHMA_PARTII_PRINT.keys() & BRAHMA_PARTII_THIRD_ADHYAYA_SCOPE}) != BRAHMA_PARTII_THIRD_ADHYAYA_UNITS_SHA256
            or _brahma_value_sha256({pid: held[pid] for pid in BRAHMA_PARTII_THIRD_ADHYAYA_SCOPE - BRAHMA_PARTII_PRINT.keys()}) != BRAHMA_PARTII_THIRD_ADHYAYA_HELD_SHA256):
        raise ValueError("Changed approved Adhyaya 3 Pada 1 unit or hold values")
    if (_brahma_value_sha256({pid: units[pid] for pid in BRAHMA_PARTII_PRINT.keys() & BRAHMA_PARTII_REST_SCOPE}) != BRAHMA_PARTII_REST_UNITS_SHA256
            or _brahma_value_sha256({pid: held[pid] for pid in BRAHMA_PARTII_REST_SCOPE - BRAHMA_PARTII_PRINT.keys()}) != BRAHMA_PARTII_REST_HELD_SHA256):
        raise ValueError("Changed approved Adhyaya 3 Pada 1 remaining unit or hold values")
    if (_brahma_value_sha256({pid: units[pid] for pid in BRAHMA_PARTII_PRINT.keys() & BRAHMA_PARTII_SECOND_PADA_SCOPE}) != BRAHMA_PARTII_SECOND_PADA_UNITS_SHA256
            or _brahma_value_sha256({pid: held[pid] for pid in BRAHMA_PARTII_SECOND_PADA_SCOPE - BRAHMA_PARTII_PRINT.keys()}) != BRAHMA_PARTII_SECOND_PADA_HELD_SHA256):
        raise ValueError("Changed approved Adhyaya 3 Pada 2 unit or hold values")
    if (_brahma_value_sha256({pid: units[pid] for pid in BRAHMA_PARTII_PRINT.keys() & BRAHMA_PARTII_SECOND_PADA_REST_SCOPE}) != BRAHMA_PARTII_SECOND_PADA_REST_UNITS_SHA256
            or _brahma_value_sha256({pid: held[pid] for pid in BRAHMA_PARTII_SECOND_PADA_REST_SCOPE - BRAHMA_PARTII_PRINT.keys()}) != BRAHMA_PARTII_SECOND_PADA_REST_HELD_SHA256):
        raise ValueError("Changed approved remaining Adhyaya 3 Pada 2 unit or hold values")
    for pid, unit in units.items():
        part2 = pid in BRAHMA_PARTII_PRINT
        if part2:
            print_number, page = BRAHMA_PARTII_PRINT[pid]
            prefix, offset, source_url = "brahma-sutra-thibaut-1896-", 11, BRAHMA_PARTII_SOURCE_URL
            printed_pages = [page] + ([BRAHMA_PARTII_EXTRA_PAGE[pid]] if pid in BRAHMA_PARTII_EXTRA_PAGE else [])
            if (set(unit) != {"sourceSha256", "text", "historicalPassageId", "historicalTextSha256",
                              "printedPages", "sourceLeaves", "sourceURL", "editionNote", "reviewId"}
                    or unit.get("reviewId") != BRAHMA_PARTII_REVIEW_FOR[pid]
                    or unit.get("historicalTextSha256") != BRAHMA_PARTII_TEXT_SHA256[pid]):
                raise ValueError("Changed approved Part II unit or review assignment: " + pid)
        else:
            print_number, page = BRAHMA_PRINT[pid]
            prefix, offset, source_url = "brahma-sutra-thibaut-1890-", 130, BRAHMA_PARTI_SOURCE_URL
            printed_pages = [page] + ([BRAHMA_EXTRA_PAGE[pid]] if pid in BRAHMA_EXTRA_PAGE else [])
            if ("reviewId" in unit or (pid in BRAHMA_SECOND_PADA_TEXT_SHA256
                    and unit.get("historicalTextSha256") != BRAHMA_SECOND_PADA_TEXT_SHA256[pid])):
                raise ValueError("Changed approved Part I heading or review assignment: " + pid)
        if (not isinstance(unit.get("text"), str) or not unit["text"].strip()
                or unit.get("sourceSha256") != digest(passages[pid])
                or unit.get("historicalPassageId") != prefix + print_number
                or unit.get("historicalTextSha256") != digest(unit["text"])
                or unit.get("printedPages") != printed_pages or unit.get("sourceLeaves") != [p + offset for p in printed_pages]
                or unit.get("sourceURL") != source_url + "#page=" + str(page + offset)
                or not unit.get("editionNote") or "audio" in unit):
            raise ValueError("Changed approved historical Brahma Sutra passage or locator: " + pid)

def collect(books: list[dict]) -> tuple[dict, dict]:
    """Validate *all* candidate approved assets before returning published data."""
    book_by_id = {book["id"]: book for book in books}
    original_hashes = json.loads(
        (ROOT / "data" / "reader-books" / "manifest.json").read_text(encoding="utf-8")
    )["outputs"]
    assets = {}
    index = {"schema": 1, "books": {}}
    for book in books:
        index["books"][book["id"]] = {"languages": {}}
    paths = sorted(DATA.glob("*/*.json"))
    from hooks.reader_books import verse_index_enabled
    if verse_index_enabled():
        paths.extend(sorted((ROOT / "data" / "reader-translations-round1").glob("*/*.json")))
        if BRAHMA_PACK not in paths:
            raise ValueError("Approved Brahma Sutra historical pack missing")
        if DEVI_PACK not in paths:
            raise ValueError("Approved Devī Māhātmya historical pack missing")
        if any(ROOT / spec["path"] not in paths for spec in NP_HISTORICAL.values()):
            raise ValueError("Approved Nārāyaṇa/Pādukā historical pack missing")
        if YOGA_PACK not in paths:
            raise ValueError("Approved Yoga historical pack missing")
        if AITAREYA_PACK not in paths:
            raise ValueError("Approved Aitareya historical pack missing")
        if TAITTIRIYA_PACK not in paths:
            raise ValueError("Approved Taittirīya historical pack missing")
        if PRASHNA_PACK not in paths:
            raise ValueError("Approved Praśna historical pack missing")
        if KATHA_PACK not in paths:
            raise ValueError("Approved Kaṭha historical pack missing")
        if MUNDAKA_PACK not in paths:
            raise ValueError("Approved Muṇḍaka historical pack missing")
        if SHVET_PACK not in paths:
            raise ValueError("Approved Śvetāśvatara Chapter 1 pack missing")
        if not SHVET_CH23.is_file():
            raise ValueError("Approved Śvetāśvatara Chapter 2–3 cohort missing")
        paths.append(SHVET_CH23)
        if not SHVET_CH4.is_file():
            raise ValueError("Approved Śvetāśvatara Chapter 4 cohort missing")
        paths.append(SHVET_CH4)
        if not SHVET_CH5.is_file():
            raise ValueError("Approved Śvetāśvatara Chapter 5 cohort missing")
        paths.append(SHVET_CH5)
        if not SHVET_CH6.is_file():
            raise ValueError("Approved Śvetāśvatara Chapter 6 cohort missing")
        paths.append(SHVET_CH6)
    if verse_index_enabled():
        # Chapter 1 must precede the separately guarded Ch2–4 cohorts.
        first_cohorts = [path for path, metadata in GITA_LATER_COHORTS.items() if metadata[0] == 1]
        if len(first_cohorts) != 1 or not first_cohorts[0].is_file():
            raise ValueError("Approved Gita Chapter 1 cohort missing or ambiguous")
        paths.append(first_cohorts[0])
        if not GITA_COHORT.is_file():
            raise ValueError("Approved Gita Chapter 2 cohort missing")
        paths.append(GITA_COHORT)
        if not GITA_CH3_COHORT.is_file():
            raise ValueError("Approved Gita Chapter 3 cohort missing")
        paths.append(GITA_CH3_COHORT)
        if not GITA_CH4_COHORT.is_file():
            raise ValueError("Approved Gita Chapter 4 cohort missing")
        paths.append(GITA_CH4_COHORT)
        for cohort, metadata in GITA_LATER_COHORTS.items():
            if metadata[0] == 1:
                continue
            if not cohort.is_file():
                raise ValueError("Approved later Gita cohort missing: " + str(cohort))
            paths.append(cohort)
    for path in paths:
        is_gita_cohort = path == GITA_COHORT
        is_gita_ch3 = path == GITA_CH3_COHORT
        is_gita_ch4 = path == GITA_CH4_COHORT
        later_gita = GITA_LATER_COHORTS.get(path)
        book_id, code = ("bhagavad-gita", "en") if is_gita_cohort or is_gita_ch3 or is_gita_ch4 or later_gita else (path.parent.name, path.stem)
        is_shvet_ch23 = path == SHVET_CH23
        is_shvet_ch4 = path == SHVET_CH4
        is_shvet_ch5 = path == SHVET_CH5
        is_shvet_ch6 = path == SHVET_CH6
        if is_shvet_ch23 or is_shvet_ch4 or is_shvet_ch5 or is_shvet_ch6:
            book_id, code = "shvetashvatara-upanishad", "en"
        if book_id not in book_by_id or code not in CODES:
            raise ValueError("Unexpected reviewed Reader translation pack: " + path.as_posix())
        raw = path.read_bytes()
        if is_gita_cohort and hashlib.sha256(raw).hexdigest() != GITA_COHORT_SHA256:
            raise ValueError("Approved Gita cohort bytes changed")
        if is_gita_ch3 and hashlib.sha256(raw).hexdigest() != GITA_CH3_SHA256:
            raise ValueError("Approved Gita Chapter 3 cohort bytes changed")
        if is_gita_ch4 and hashlib.sha256(raw).hexdigest() != GITA_CH4_SHA256:
            raise ValueError("Approved Gita Chapter 4 cohort bytes changed")
        if later_gita and hashlib.sha256(raw).hexdigest() != later_gita[6]:
            raise ValueError("Approved later Gita cohort bytes changed: " + str(path))
        document = strict_json(raw.decode("utf-8"))
        original_file = book_id + ".json"
        source_hash = original_hashes.get(original_file) or book_by_id[book_id].get("edition", {}).get("sha256")
        if (document.get("schema") != 1 or document.get("book") != book_id
                or document.get("language") != code
                or not source_hash or document.get("sourceSha256") != source_hash
                or document.get("status") != "reviewed"):
            raise ValueError("Unreviewed/stale/invalid Reader pack: " + str(path))
        review = document.get("review")
        if not isinstance(review, dict) or not all(
            isinstance(review.get(key), str) and review[key].strip()
            for key in ("reviewer", "reviewedOn", "evidence", "rightsNote")
        ):
            raise ValueError("Missing independent-review evidence metadata: " + str(path))
        try:
            date.fromisoformat(review["reviewedOn"])
        except ValueError as exc:
            raise ValueError("Invalid reviewer date: " + str(path)) from exc
        url = urlsplit(review["evidence"])
        if url.scheme != "https" or not url.netloc:
            raise ValueError("Review evidence needs an HTTPS reference: " + str(path))
        passages = {item["id"]: item["text"]
                    for chapter in book_by_id[book_id]["chapters"]
                    for item in chapter["passages"]}
        units = document.get("translations")
        if not isinstance(units, dict) or not units:
            raise ValueError("An empty book pack is not a reviewed translation: " + str(path))
        for passage_id, unit in units.items():
            if passage_id not in passages or not isinstance(unit, dict):
                raise ValueError("Unknown passage ID/invalid unit: " + passage_id)
            text = unit.get("text")
            if (not isinstance(text, str) or not text.strip()
                    or text.strip() == passages[passage_id].strip()
                    or unit.get("sourceSha256") != digest(passages[passage_id])):
                raise ValueError("Missing, unchanged or wrong-source translation: " + passage_id)
        if book_id == "kena-upanishad" and code == "en":
            if hashlib.sha256(raw).hexdigest() != KENA_PARALLEL_SHA256:
                raise ValueError("Approved Kena parallel pack bytes changed")
            historical = book_by_id.get("kena-upanishad-muller-1879")
            if not historical or set(units) != set(passages) - set(KENA_HELD) or len(units) != 28:
                raise ValueError("Kena parallel edition coverage changed")
            historic_units = {item["id"]: item["text"] for ch in historical["chapters"] for item in ch["passages"]}
            witness_path = ROOT / "data/reader-additions/kena-upanishad-muller-1879-print-witness.json"
            witness_raw = witness_path.read_bytes()
            witness = strict_json(witness_raw.decode("utf-8"))
            edition = document.get("edition", {})
            if (edition.get("kind") != "historical-english-translation"
                    or edition.get("translator") != "Max Müller" or edition.get("year") != 1879
                    or edition.get("sourcePDFSha256") != witness["originalPdfSha256"]
                    or edition.get("historicalBookSha256") != hashlib.sha256((ROOT / "data/reader-additions/kena-upanishad-muller-1879.json").read_bytes()).hexdigest()
                    or edition.get("printWitnessSha256") != hashlib.sha256(witness_raw).hexdigest()):
                raise ValueError("Kena donor edition or print witness changed")
            for pid, unit in units.items():
                chapter, n = pid.split("-")[1:]
                hid = f"kena-upanishad-muller-1879-p{chapter}-{n}"
                pages = unit.get("printedPages")
                if (hid != unit.get("historicalPassageId") or hid not in historic_units
                        or unit["text"] != historic_units[hid] or unit.get("historicalTextSha256") != digest(historic_units[hid])
                        or unit.get("sourceLeaves") != witness["passageReferences"][hid]["pdfPages"]
                        or pages != [leaf-114 for leaf in unit["sourceLeaves"]]
                        or (pid in KENA_NOTES) != bool(unit.get("editionNote"))):
                    raise ValueError("Kena donor text, page locator or edition note changed: " + pid)
        if book_id == "isha-upanishad" and code == "en":
            edition = document.get("edition")
            if (not isinstance(edition, dict)
                    or edition.get("kind") != "historical-commentarial-rendering"
                    or edition.get("translator") != "M. Hiriyanna"
                    or edition.get("year") != 1911
                    or set(units) != set(passages)):
                raise ValueError("Isha historical edition credit or complete passage coverage missing")
            required_notes = {"isha-1-1", "isha-1-9", "isha-1-10", "isha-1-11", "isha-1-14"}
            for pid, unit in units.items():
                if (type(unit.get("printedPage")) is not int or not 4 <= unit["printedPage"] <= 29
                        or (pid in required_notes and (not isinstance(unit.get("editionNote"), str)
                                                       or not unit["editionNote"].strip()))):
                    raise ValueError("Isha historical page locator or edition note missing: " + pid)
        if book_id == "brahma-sutra" and code == "en":
            validate_brahma_historical(document, path, passages, book_by_id[book_id])
        if book_id == "devi-mahatmya" and code == "en":
            validate_devi_historical(document, path, passages, book_by_id[book_id])
        if book_id in NP_HISTORICAL and code == "en":
            validate_np_historical(document, path, passages, book_by_id[book_id])
        if book_id == "patanjali-yoga-sutras" and code == "en":
            validate_yoga_historical(document, path, passages, book_by_id[book_id])
        if book_id == "aitareya-upanishad" and code == "en":
            validate_aitareya_historical(document, path, passages, book_by_id[book_id])
        if book_id == "taittiriya-upanishad" and code == "en":
            validate_taittiriya_historical(document, path, passages, book_by_id[book_id])
        if book_id == "prashna-upanishad" and code == "en":
            validate_prashna_historical(document, path, passages, book_by_id[book_id])
        if book_id == "katha-upanishad" and code == "en":
            validate_katha_historical(document, path, passages, book_by_id[book_id])
        if book_id == "mundaka-upanishad" and code == "en":
            validate_mundaka_historical(document, path, passages)
        if book_id == "shvetashvatara-upanishad" and code == "en":
            validate_shvet_historical(document, book_by_id, path)
        key = f"assets/reader-translations/{book_id}/{code}.json"
        if is_gita_cohort:
            expected = {f"gita-2-{n}" for n in range(1, 73) if n not in GITA_HELD | {47}}
            if (key not in assets or set(units) != expected
                    or document.get("reviewId") != GITA_COHORT_ID
                    or document.get("edition", {}).get("sourcePDFSha256") != "349e50683a5b5cb8a111352eea34c7bfa71e4b18ee361584bbbd5a7a47f1113f"):
                raise ValueError("Invalid approved Gita cohort coverage or provenance")
            base = strict_json(assets[key])
            earlier = {"gita-2-47"} | {f"gita-1-{n}" for n in range(1, 48) if n not in GITA_CH1_HELD}
            if set(base["translations"]) & set(units) or set(base["translations"]) != earlier:
                raise ValueError("Overlapping or changed original Gita review cohort")
            for pid, unit in units.items():
                n = int(pid.rsplit("-", 1)[1])
                pages, leaves = unit.get("printedPages"), unit.get("sourceLeaves")
                if (not isinstance(pages, list) or not pages or not all(type(p) is int and 18 <= p <= 44 for p in pages)
                        or leaves != [p + 10 for p in pages] or unit.get("reviewId") != GITA_COHORT_ID
                        or unit.get("concordance") != ("edition-variant" if n in GITA_VARIANTS else "normalized-match")
                        or ((n in GITA_VARIANTS) != bool(unit.get("editionNote")))):
                    raise ValueError("Gita edition metadata missing: " + pid)
            base["reviewCohorts"][GITA_COHORT_ID] = {"review": review, "edition": document["edition"]}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif is_gita_ch3:
            expected = {f"gita-3-{n}" for n in range(1, 44) if n not in GITA_CH3_HELD}
            if (key not in assets or set(units) != expected
                    or document.get("reviewId") != GITA_CH3_ID
                    or document.get("edition", {}).get("sourcePDFSha256") != "349e50683a5b5cb8a111352eea34c7bfa71e4b18ee361584bbbd5a7a47f1113f"):
                raise ValueError("Invalid approved Gita Chapter 3 coverage or provenance")
            base = strict_json(assets[key])
            prev = {f"gita-2-{n}" for n in range(1, 73) if n not in GITA_HELD}
            prev |= {f"gita-1-{n}" for n in range(1, 48) if n not in GITA_CH1_HELD}
            if set(base["translations"]) != prev or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Gita review cohort")
            for pid, unit in units.items():
                n = int(pid.rsplit("-", 1)[1])
                pages, leaves = unit.get("printedPages"), unit.get("sourceLeaves")
                if (not isinstance(pages, list) or not pages
                        or not all(type(p) is int and 46 <= p <= 60 for p in pages)
                        or leaves != [p + 10 for p in pages]
                        or unit.get("reviewId") != GITA_CH3_ID
                        or ((n in GITA_CH3_NOTES) != bool(unit.get("editionNote")))):
                    raise ValueError("Gita Chapter 3 edition metadata missing: " + pid)
            base["reviewCohorts"][GITA_CH3_ID] = {"review": review, "edition": document["edition"]}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif is_gita_ch4:
            expected = {f"gita-4-{n}" for n in range(1, 43) if n not in GITA_CH4_HELD}
            if (key not in assets or set(units) != expected
                    or document.get("reviewId") != GITA_CH4_ID
                    or document.get("edition", {}).get("sourcePDFSha256") != "349e50683a5b5cb8a111352eea34c7bfa71e4b18ee361584bbbd5a7a47f1113f"):
                raise ValueError("Invalid approved Gita Chapter 4 coverage or provenance")
            base = strict_json(assets[key])
            prev = {f"gita-2-{n}" for n in range(1, 73) if n not in GITA_HELD}
            prev |= {f"gita-1-{n}" for n in range(1, 48) if n not in GITA_CH1_HELD}
            prev |= {f"gita-3-{n}" for n in range(1, 44) if n not in GITA_CH3_HELD}
            if set(base["translations"]) != prev or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Gita review cohort")
            for pid, unit in units.items():
                n = int(pid.rsplit("-", 1)[1])
                pages, leaves = unit.get("printedPages"), unit.get("sourceLeaves")
                if (not isinstance(pages, list) or not pages
                        or not all(type(p) is int and 61 <= p <= 75 for p in pages)
                        or leaves != [p + 10 for p in pages]
                        or unit.get("reviewId") != GITA_CH4_ID
                        or ((n in GITA_CH4_NOTES) != bool(unit.get("editionNote")))):
                    raise ValueError("Gita Chapter 4 edition metadata missing: " + pid)
            base["reviewCohorts"][GITA_CH4_ID] = {"review": review, "edition": document["edition"]}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif later_gita:
            ch, total, held, first, last, notes, pin, review_pin = later_gita
            rid = f"besant-1922-chapter-{ch}"
            expected = {f"gita-{ch}-{n}" for n in range(1, total + 1) if n not in held}
            edition = document.get("edition", {})
            if (key not in assets or set(units) != expected
                    or document.get("reviewId") != rid
                    or edition.get("sourcePDFSha256") != "349e50683a5b5cb8a111352eea34c7bfa71e4b18ee361584bbbd5a7a47f1113f"
                    or edition.get("reviewDraftSha256") != review_pin
                    or edition.get("translator") != "Annie Besant" or edition.get("year") != 1922
                    or edition.get("kind") != "historical-translation"):
                raise ValueError("Invalid approved Gita Chapter coverage or provenance")
            base = strict_json(assets[key])
            prev = {"gita-2-47"}
            if ch != 1:
                prev |= {f"gita-2-{n}" for n in range(1, 73) if n not in GITA_HELD}
                prev |= {f"gita-3-{n}" for n in range(1, 44) if n not in GITA_CH3_HELD}
                prev |= {f"gita-4-{n}" for n in range(1, 43) if n not in GITA_CH4_HELD}
            for earlier in GITA_LATER_COHORTS.values():
                ec, et, eh = earlier[:3]
                if ec < ch:
                    prev |= {f"gita-{ec}-{n}" for n in range(1, et + 1) if n not in eh}
            if set(base["translations"]) != prev or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Gita review cohort")
            for pid, unit in units.items():
                n = int(pid.rsplit("-", 1)[1])
                pages, leaves = unit.get("printedPages"), unit.get("sourceLeaves")
                if (not isinstance(pages, list) or not pages
                        or not all(type(p) is int and first <= p <= last for p in pages)
                        or pages != list(range(pages[0], pages[-1] + 1))
                        or leaves != [p + 10 for p in pages]
                        or unit.get("reviewId") != rid
                        or ((n in notes) != bool(unit.get("editionNote")))):
                    raise ValueError("Gita edition metadata missing: " + pid)
            base.setdefault("reviewCohorts", {})[rid] = {"review": review, "edition": edition}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif is_shvet_ch23:
            if key not in assets:
                raise ValueError("Approved Śvetāśvatara prior pack missing from published assets")
            base = strict_json(assets[key])
            previous = {f"shvetashvatara-upanishad-1917-1-{n}" for n in range(1,17) if n not in SHVET_HELD}
            if set(base["translations"]) != previous or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Śvetāśvatara cohort")
            base["reviewCohorts"] = {SHVET_CH23_ID: {"review": review, "edition": document["edition"]}}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif is_shvet_ch4:
            if key not in assets:
                raise ValueError("Approved Śvetāśvatara prior pack missing from published assets")
            base = strict_json(assets[key])
            previous = {f"shvetashvatara-upanishad-1917-1-{n}" for n in range(1,17) if n not in SHVET_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-2-{n}" for n in range(1,18) if n not in SHVET_CH2_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-3-{n}" for n in range(1,22) if n not in SHVET_CH3_HELD}
            if set(base["translations"]) != previous or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Śvetāśvatara cohorts")
            base["reviewCohorts"][SHVET_CH4_ID] = {"review": review, "edition": document["edition"]}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif is_shvet_ch5:
            if key not in assets:
                raise ValueError("Approved Śvetāśvatara prior pack missing from published assets")
            base = strict_json(assets[key])
            previous = {f"shvetashvatara-upanishad-1917-1-{n}" for n in range(1,17) if n not in SHVET_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-2-{n}" for n in range(1,18) if n not in SHVET_CH2_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-3-{n}" for n in range(1,22) if n not in SHVET_CH3_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-4-{n}" for n in range(1,23) if n not in SHVET_CH4_HELD}
            if set(base["translations"]) != previous or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Śvetāśvatara cohorts")
            base["reviewCohorts"][SHVET_CH5_ID] = {"review": review, "edition": document["edition"]}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif is_shvet_ch6:
            if key not in assets:
                raise ValueError("Approved Śvetāśvatara prior pack missing from published assets")
            base = strict_json(assets[key])
            previous = {f"shvetashvatara-upanishad-1917-1-{n}" for n in range(1,17) if n not in SHVET_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-2-{n}" for n in range(1,18) if n not in SHVET_CH2_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-3-{n}" for n in range(1,22) if n not in SHVET_CH3_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-4-{n}" for n in range(1,23) if n not in SHVET_CH4_HELD}
            previous |= {f"shvetashvatara-upanishad-1917-5-{n}" for n in range(1,15) if n not in SHVET_CH5_HELD}
            if set(base["translations"]) != previous or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Śvetāśvatara cohorts")
            base["reviewCohorts"][SHVET_CH6_ID] = {"review": review, "edition": document["edition"]}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif key in assets:
            raise ValueError("Duplicate reviewed Reader pack: " + key)
        # Parse/validate before emitting UTF-8, preserving all original source keys.
        assets[key] = json.dumps(document, ensure_ascii=False, separators=(",", ":"))
        index["books"][book_id]["languages"][code] = {
            "path": key,
            "reviewedPassages": len(units),
            "totalPassages": len(passages),
            "sourceSha256": source_hash,
        }
    return index, assets


def review_inventory(books: list[dict]) -> dict:
    index, _ = collect(books)
    result = {"schema": 1, "status": "incomplete", "books": {}}
    for book in books:
        total = sum(len(c["passages"]) for c in book["chapters"])
        result["books"][book["id"]] = {
            "sourcePassages": total,
            "languages": {
                code: {
                    "reviewedPassages": index["books"][book["id"]]["languages"].get(code, {}).get("reviewedPassages", 0),
                    "missingPassages": total - index["books"][book["id"]]["languages"].get(code, {}).get("reviewedPassages", 0),
                } for code in CODES
            }
        }
    return result
