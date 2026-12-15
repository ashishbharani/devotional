"""Explicit incipit-matched recordings; no generated or guessed timestamps."""
import html

RECORDINGS = {
    "gita-2-48": ("योगस्थः कुरु कर्माणि", "48", "465464107"),
    "gita-2-49": ("दूरेण ह्यवरं कर्म", "49", "465452531"),
    "gita-2-50": ("बुद्धियुक्तो जहातीह", "50", "942797198"),
}


def recording_control(book, passage, relative):
    if book["id"] != "bhagavad-gita" or passage["id"] not in RECORDINGS:
        return ""
    incipit, number, revision = RECORDINGS[passage["id"]]
    if not passage["text"].startswith(incipit):
        raise ValueError("Sanskrit incipit differs for " + passage["id"])
    esc = html.escape
    src = esc(relative("assets/reader-audio/gita-verse") + f"ch2-{number}.mp3")
    return f"""<details class="hdc-practice-details">
<summary>Listen to verse 2.{number}</summary>
<p>Separate Sanskrit recording identified by the opening words <span lang="sa-Deva">{esc(incipit)}</span>. The reading edition is above; individual words are not timed.</p>
<audio data-verse-recording controls preload="none" style="display:block;width:min(100%,30rem)" aria-label="Sanskrit recitation of Bhagavad Gita 2.{number}" src="{src}">
<a href="{src}">Open the verse audio file</a>.
</audio>
<p><a href="https://commons.wikimedia.org/wiki/Special:PermanentLink/{revision}">Original recording by NehalDaveND</a>, Wikimedia Commons, <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license">CC BY-SA 4.0</a>. Re-encoded as mono MP3, with no excerpts or narration added. <a href="https://heritage.iitk.ac.in/SBG/2.{number}">Compare the verse at IIT Kanpur</a>.</p>
</details>"""
