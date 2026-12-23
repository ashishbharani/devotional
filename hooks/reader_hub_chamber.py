from pathlib import Path

def render_reader_hub(markdown, hub):
    """Decorate the Reader landing hub; nested reading pages remain untouched."""
    if markdown.count("# Sacred Reader") != 1 or hub.count("<h2>Choose a book</h2>") != 1:
        raise ValueError("Reader hub anchors changed; refusing to guess")
    template = Path(__file__).resolve().parents[1] / "templates/living-light/reader-hub.html"
    static_form = '<form data-reader-verse-index action="verse-index/" hidden>'
    group = '<select id="reader-index-group" data-reader-index-group>'
    passage = '<select id="reader-index-passage" data-reader-index-passage></select>'
    submit = '<button type="submit">Open verse</button>'
    if any(hub.count(marker) != 1 for marker in (static_form, group, passage, submit)):
        raise ValueError("Reader verse form anchors changed; refusing to guess")
    first_option = hub.split(group, 1)[1].split("<option", 1)[1].split(">", 1)[0]
    if 'data-label="Verse"' not in first_option or 'data-start="1"' not in first_option:
        raise ValueError("Reader initial verse identity changed; refusing to guess")
    hub = hub.replace(static_form, '<form data-reader-verse-index data-reader-hub-static action="verse-index/">', 1)
    hub = hub.replace(group, group[:-1] + ' disabled>', 1)
    hub = hub.replace(passage, '<select id="reader-index-passage" data-reader-index-passage disabled><option value="1">Verse 1</option></select>', 1)
    hub = hub.replace(submit, '<button type="submit" disabled>Open verse</button>', 1)
    return (markdown.replace("# Sacred Reader", template.read_text(encoding="utf-8"), 1),
            hub.replace("<h2>Choose a book</h2>", '<h2 id="reader-book-catalogue">Choose a book</h2>', 1))
