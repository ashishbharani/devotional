"""Round 1 optional client-side annotations; no data is sent to the server."""


def annotations():
    return """<details class="hdc-practice-details" data-local-desk="annotation">
<summary>Private passage notes</summary>
<p>Notes stay in this browser. Anyone using this browser profile may see them; there is no cloud sync or automatic backup. Export saved notes only if you want a private copy.</p>
<p data-local-status role="status" aria-atomic="true"></p>
<form data-local-form hidden autocomplete="off">
<label>Passage <select data-local-picker></select></label>
<p><a data-local-jump>Go to this passage</a></p>
<label>Your private note <textarea data-local-text maxlength="3000" rows="4"></textarea></label>
<div class="hdc-practice-controls">
<button type="submit" data-local-save>Save passage note</button>
<button type="button" data-local-delete>Delete passage note</button>
<button type="button" data-local-export-book>Export saved notes for this book</button>
</div>
</form>
<noscript>Notes need JavaScript. You can still read and link to passages.</noscript>
</details>"""
