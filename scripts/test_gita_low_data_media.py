"""Check the pinned recording, smaller encode and ordered waveform (FFmpeg required)."""
from array import array
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "reader-audio"
MEDIA = ROOT / "docs" / "assets" / "reader-audio"
RATE = 16_000


def pcm(path):
    samples = array("f")
    samples.frombytes(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-",
    ]))
    if sys.byteorder != "little":
        samples.byteswap()
    return samples


def main():
    original = json.loads((DATA / "gita-chapter-1.json").read_bytes())
    alternate = json.loads((DATA / "gita-chapter-1-low-data.json").read_bytes())
    original_file = MEDIA / original["file"]
    alternate_file = MEDIA / alternate["file"]
    assert hashlib.sha256(original_file.read_bytes()).hexdigest() == original["sha256"] == alternate["derivedFromSha256"]
    assert hashlib.sha256(alternate_file.read_bytes()).hexdigest() == alternate["sha256"]
    ratio = alternate_file.stat().st_size / original_file.stat().st_size
    assert 0.45 < ratio < 0.55
    assert (original["credit"], original["license"]) == ("Soorya Hebbar", "CC BY-SA 4.0")

    a, b = pcm(original_file), pcm(alternate_file)
    assert len(a) == len(b) and 350 < len(a) / RATE < 351
    scores = []
    for start in range(0, len(a), RATE):
        x, y = a[start:start + RATE], b[start:start + RATE]
        energy = sum(sample * sample for sample in x)
        if energy / len(x) < 1e-8:
            continue
        cross = sum(one * two for one, two in zip(x, y, strict=True))
        other_energy = sum(sample * sample for sample in y)
        scores.append(cross / math.sqrt(energy * other_energy))
    assert len(scores) > 300 and min(scores) > 0.95
    print(f"PASS exact pinned bytes, {1 - ratio:.0%} smaller, equal decoded length ({len(a)} samples), "
          f"{len(scores)} ordered one-second audio windows (minimum similarity {min(scores):.4f})")


if __name__ == "__main__":
    main()
