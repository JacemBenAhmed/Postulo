"""Pull the first JSON object out of a model answer: handles ```json fences, text around the
object, and trailing commas. Returns None when nothing parses."""

from __future__ import annotations

import json
import re
from typing import Any


def _slice_object(text: str) -> str | None:
    start = text.find("{")
    if start < 0:
        return None
    depth, in_string, i = 0, False, start
    while i < len(text):
        ch = text[i]
        if in_string:
            if ch == "\\":
                i += 1
            elif ch == '"':
                in_string = False
        elif ch == '"':
            in_string = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return text[start : i + 1]
        i += 1
    return None


def extract_json(text: str) -> Any | None:
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, re.I)
    candidates = [fenced.group(1) if fenced else None, text, _slice_object(text)]
    for c in candidates:
        if not c or not c.strip():
            continue
        for attempt in (c, re.sub(r",\s*([}\]])", r"\1", c)):
            try:
                return json.loads(attempt.strip())
            except json.JSONDecodeError:
                continue
    return None
