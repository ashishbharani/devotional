"""Generate bounded, same-origin shards for exact catalogue titles.

A shard carries only renderable catalogue records for its title keys. It is
not a replacement for the full ranking/identity graph or advanced filters.
"""
from collections import defaultdict
import json
import re
import unicodedata

SHARD_COUNT = 256


def normalize(title):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", title).lower()).strip()


def shard_name(key):
    value = 2166136261
    for char in key:
        value = ((value ^ ord(char)) * 16777619) & 0xFFFFFFFF
    return f"{value % SHARD_COUNT:02x}"


def build_shards(compact):
    shards = defaultdict(lambda: defaultdict(list))
    for work in compact["works"]:
        key = normalize(work[0])
        if not key:
            continue
        row = list(work)
        row[5] = compact["places"][work[5]]
        shards[shard_name(key)][key].append(row)
    for name, titles in sorted(shards.items()):
        value = json.dumps(titles, ensure_ascii=False, separators=(",", ":"))
        # Stronger than the 1 MB compressed target: each decoded response fits.
        if len(value.encode("utf-8")) >= 500_000:
            raise ValueError(f"Exact-title shard {name} exceeds the 500 kB raw budget")
        yield name, value
