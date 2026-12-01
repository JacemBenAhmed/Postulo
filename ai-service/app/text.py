"""LaTeX CV → plain text, good enough for an AI to read who the candidate is."""

from __future__ import annotations

import re

_DROP_ENVS = ("tabular", "tikzpicture", "figure")


def latex_to_text(src: str, limit: int = 12_000) -> str:
    s = src
    # body only
    if "\\begin{document}" in s:
        s = s.split("\\begin{document}", 1)[1]
    s = s.split("\\end{document}", 1)[0]
    s = re.sub(r"(?<!\\)%.*", "", s)  # comments
    for env in _DROP_ENVS:
        s = re.sub(rf"\\begin\{{{env}\}}[\s\S]*?\\end\{{{env}\}}", " ", s)
    s = re.sub(r"\\href\{[^}]*\}\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\(?:sub)*section\*?\{([^}]*)\}", r"\n\n\1\n", s)
    s = re.sub(r"\\item\s*", "\n- ", s)
    s = re.sub(r"\\\\(\[[^\]]*\])?", "\n", s)
    s = s.replace("\\par", "\n")
    s = re.sub(r"\\(?:begin|end)\{[^}]*\}(\[[^\]]*\])?", "", s)
    s = re.sub(r"\\(?:hfill|quad|qquad|,|;|:|!|noindent|centering|vspace\*?\{[^}]*\}|hspace\*?\{[^}]*\})", " ", s)
    s = re.sub(r"\\([%&$#_{}])", r"\1", s)  # escaped specials
    s = re.sub(r"\\[a-zA-Z@]+\*?(\[[^\]]*\])?", " ", s)  # other commands keep their {arguments}
    s = s.replace("{", "").replace("}", "").replace("~", " ").replace("--", "-")
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n\s*\n\s*\n+", "\n\n", s)
    return "\n".join(line.strip() for line in s.splitlines()).strip()[:limit]
