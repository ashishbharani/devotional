"""Keep parser-direct local feature scripts only on their owning routes."""
import re

FEATURES = (("abp-ask-library.js", 'data-ask-library='), ("abp-directory.js", 'class="abp-directory"'), ("abp-gita-picker.js", 'data-gita-picker'), ("abp-japa.js", 'id="abp-japa"'), ("abp-daily.js", 'data-daily-resume'))


def rewrite(output):
    for name, marker in FEATURES:
        pattern = re.compile(r'<script src="(?:[^"<>]*/)?javascripts/' + re.escape(name) + r'"></script>')
        found = list(pattern.finditer(output))
        if len(found) != 1:
            raise ValueError("Route-specific script tag drift: " + name)
        if marker not in output:
            output = pattern.sub("", output, count=1)
    return output
