"""Small text helpers that make listings from different marketplaces comparable."""

import re
import unicodedata

_SIZE = re.compile(
    r"\b(?:storlek|strl|stl|str|size|sz|gr(?:ö|o)(?:ß|ss)e|gr|eu|eur)\b[.:\s]*"
    r"(?:eu|eur)?\s*(\d{2,3}(?:[.,]5)?|x{0,3}s|m|x{0,4}l|\dxl)\b",
    re.IGNORECASE,
)
# The words for "new" in the languages of the supported marketplaces.
_NEW = ("brand new", "new", "neuf", "neu", "nytt", "ny", "nuovo", "nuevo")


def tokens(text: str | None) -> list[str]:
    plain = unicodedata.normalize("NFKD", (text or "").lower())
    plain = "".join(char for char in plain if not unicodedata.combining(char))
    return re.findall(r"[a-z0-9]+", plain)


def size_from_title(title: str) -> str | None:
    match = _SIZE.search(title)
    return normalize_size(match.group(1)) if match else None


def normalize_size(size: str | None) -> str | None:
    if not size:
        return None
    text = re.sub(r"^(eu|eur|size|storlek|stl)\b\.?\s*", "", size.strip().lower()).replace(",", ".")
    return text.upper() or None


def condition_group(condition: str | None) -> str | None:
    """Reduces any marketplace wording to "new", "used" or None when it is not stated."""
    text = (condition or "").strip().lower()
    if not text or text == "unknown":
        return None
    return "new" if any(re.match(rf"{word}\b", text) for word in _NEW) else "used"
