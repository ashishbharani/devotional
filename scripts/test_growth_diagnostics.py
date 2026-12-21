"""Exercise the real build's local previews and rejection boundaries."""
from pathlib import Path

from growth_diagnostics import assemble
from test_growth_metadata import BASE

source = Path("site")
target = BASE + ("site-updates/" if (source / "feed.xml").is_file() else "")
result = assemble(source, [target])
assert result["external_delivery"] == "disabled"
assert result["indexnow_review"]["urlList"] == [target]
assert result["diagnostics"]["canonical_pages"] > 2000
assert bool(result["telegram_review"]["messages"]) == (source / "feed.xml").is_file()
assert all(msg["parse_mode"] is None for msg in result["telegram_review"]["messages"])
for invalid in (["https://example.com/"], [BASE + "site-updates/?session=x"],
                [BASE + "development/"], [BASE, BASE], [BASE + "../"]):
    try:
        assemble(source, invalid)
    except ValueError:
        pass
    else:
        raise AssertionError(invalid)
print("PASS Growth diagnostics: public targets only, five invalid plans refused, external transport disabled")
