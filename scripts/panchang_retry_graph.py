"""Build one bounded, release-matched alternate identity for the Panchang UI graph."""
import re

# Deliberately exclude the astronomical worker/engine and location data. Their
# URLs remain canonical, with existing fresh-worker recovery and cache rules.
UI_MODULES = (
    "panchang-app", "settings", "festival-links", "panchang-client",
    "date-time", "festival-rules", "panchang-display", "festival-list",
    "calendar-export", "location-controls", "regional-festival-references",
)
STATIC_IMPORT = re.compile(r'(?P<prefix>\b(?:from|import)\s+)(?P<quote>["\'])(?P<specifier>[^"\']+)(?P=quote)')


def publish(site):
    directory = site / "assets" / "panchang"
    allowed = {f"./{name}.mjs": f"./{name}.retry.mjs" for name in UI_MODULES}

    def alternate(match):
        specifier = match["specifier"]
        if specifier not in allowed:
            raise ValueError(f"Unexpected Panchang UI graph dependency: {specifier}")
        return f'{match["prefix"]}{match["quote"]}{allowed[specifier]}{match["quote"]}'

    for name in UI_MODULES:
        source = (directory / f"{name}.mjs").read_text(encoding="utf-8")
        if re.search(r"\bimport\s*\(", source):
            raise ValueError(f"Review dynamic import in Panchang retry graph: {name}")
        transformed = STATIC_IMPORT.sub(alternate, source)
        if name == "settings":
            # An ephemeris view may already own a private session-only city
            # in the canonical module. Reuse that singleton when it loaded.
            # Only a failed settings import needs a fresh implementation.
            exports = re.findall(r"^export (?:const|function) ([A-Za-z_$][\w$]*)", source, re.M)
            if len(exports) != len(re.findall(r"^export\b", source, re.M)):
                raise ValueError("Review new settings export syntax for retry graph")
            (directory / "settings.retry-fallback.mjs").write_text(transformed, encoding="utf-8")
            transformed = (
                'const settings = await import("./settings.mjs").catch(() => import("./settings.retry-fallback.mjs"));\n'
                + "export const { " + ", ".join(exports) + " } = settings;\n"
            )
        (directory / f"{name}.retry.mjs").write_text(transformed, encoding="utf-8")
