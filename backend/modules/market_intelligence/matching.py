"""Decides how well a listing title matches the identified product. Deliberately strict: a listing is
"exact" only when nothing in its title leaves room for a different product."""

from collections.abc import Sequence

from app.schemas.contracts import MatchQuality, ProductDetails
from modules.market_intelligence.item_type import CHILD_WORDS, is_child_size, item_types
from modules.market_intelligence.normalize import tokens

# A word here that appears on only one side means a different version of the product.
VARIANT_WORDS = CHILD_WORDS | {
    "low", "mid", "high", "slide", "slides", "wmns", "golf", "platform", "boot", "mini",
}  # fmt: skip
# Listings with these words do not sell the product itself.
NOT_THE_PRODUCT = {
    "replica", "replika", "kopia", "fake", "inspired", "laces", "skosnoren", "insoles", "sulor",
    "keychain", "nyckelring", "poster", "sticker", "stickers", "lego", "funko",
}  # fmt: skip
EMPTY_BOX = (
    {"box", "only"},
    {"empty", "box"},
    {"tom", "kartong"},
    {"endast", "kartong"},
    {"nur", "karton"},
)
COLOR_WORDS = {
    "black": {"black", "svart", "svarta", "schwarz"},
    "white": {"white", "vit", "vita", "weiss"},
    "red": {"red", "rod", "roda", "rot"},
    "blue": {"blue", "bla", "blau"},
    "green": {"green", "gron", "grona", "grun"},
    "grey": {"grey", "gray", "gra", "grau"},
    "gray": {"grey", "gray", "gra", "grau"},
    "brown": {"brown", "brun", "bruna", "braun"},
    "yellow": {"yellow", "gul", "gula", "gelb"},
    "pink": {"pink", "rosa"},
    "beige": {"beige", "cream", "sand"},
}
FILLER = {"the", "and", "with", "of", "a", "x"}
MIN_MODEL_SHARE = 0.5
MIN_DESCRIPTION_SHARE = 0.6


def _in_title(word: str, title: set[str]) -> bool:
    return bool(COLOR_WORDS.get(word, {word}) & title)


def match_listing(
    product: ProductDetails,
    title: str,
    search_terms: Sequence[str] = (),
    size: str | None = None,
    for_child: bool = False,
) -> MatchQuality:
    """Returns "unknown" when the listing should not be compared with the product at all.

    `size` is the listing's. `for_child` says that the user's own size is a children's size.
    """
    words = set(tokens(title))
    if words & NOT_THE_PRODUCT or any(phrase <= words for phrase in EMPTY_BOX):
        return "unknown"

    brand = set(tokens(product.brand))
    model = [word for word in tokens(product.model) if word not in brand | FILLER]

    product_types = item_types(product.category)
    listing_types = item_types(title, ignore=brand | set(model))
    if product_types and listing_types and not product_types & listing_types:
        return "unknown"

    named_child = bool(set(model) & CHILD_WORDS)
    for_child = for_child or named_child or bool(set(tokens(product.gender)) & CHILD_WORDS)
    child_listing = is_child_size(size, product_types)
    if child_listing and not for_child:
        return "unknown"

    if not model:
        # Without a model there is no "exact", only items that fit the description.
        described = (
            tokens(search_terms[0]) if search_terms else tokens(product.color) + tokens(product.category)
        )
        wanted = (set(described) | brand) - FILLER
        if not wanted or not brand <= words:
            return "unknown"
        share = sum(_in_title(word, words) for word in wanted) / len(wanted)
        return "approximate" if share >= MIN_DESCRIPTION_SHARE else "unknown"

    # A model number ("1", "550", "90") is what separates one model from the next.
    if any(word.isdigit() and word not in words for word in model):
        return "unknown"
    found = [word for word in model if word in words]
    if len(found) / len(model) < MIN_MODEL_SHARE:
        return "unknown"
    if for_child and not named_child:
        # Any sign that the listing is for children will do, but there has to be one.
        child_listing = child_listing or bool(words & CHILD_WORDS)
        variants = VARIANT_WORDS - CHILD_WORDS
        same_variant = child_listing and words & variants == set(model) & variants
    else:
        same_variant = words & VARIANT_WORDS == set(model) & VARIANT_WORDS
    same_color = all(_in_title(word, words) for word in tokens(product.color) if word not in FILLER)
    complete = len(found) == len(model) and brand <= words
    return "exact" if complete and same_variant and same_color else "approximate"
