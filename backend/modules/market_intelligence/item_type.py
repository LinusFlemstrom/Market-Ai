"""Tells from words and sizes what kind of item something is, and whether it is made for children.
English and Swedish, because those are the languages of most listings."""

from collections.abc import Set as AbstractSet

from modules.market_intelligence.normalize import normalize_size, tokens

# Words that mean the type on their own, then endings that also cover compounds such as "skinnjacka".
_TYPES: dict[str, tuple[set[str], tuple[str, ...]]] = {
    "shoes": (
        {"shoe", "trainers", "boot", "boots", "kanga", "kangor", "stovlar", "stovletter", "sandal", "sandals",
         "sandaler", "loafer", "loafers", "heels", "pumps", "slides", "slippers", "tofflor", "oxford", "derby",
         "brogue", "brogues", "footwear"},
        ("sneaker", "sneakers", "shoes", "sko", "skor"),
    ),
    "top": (
        {"tee", "tshirt", "tshirts", "blouse", "blus", "sweater", "jumper", "cardigan", "pullover", "hoody"},
        ("shirt", "shirts", "skjorta", "troja", "hoodie", "kofta"),
    ),
    "jacket": (
        {"coat", "parka", "vest", "vast", "blazer", "kavaj", "anorak", "windbreaker"},
        ("jacket", "jacka", "jackor", "kappa"),
    ),
    "trousers": (
        {"chinos", "shorts", "tights", "joggers", "trousers"},
        ("jeans", "pants", "byxa", "byxor", "leggings"),
    ),
    "dress": ({"dress", "skirt"}, ("klanning", "kjol")),
    "bag": ({"bag", "tote", "backpack", "ryggsack", "clutch"}, ("handbag", "vaska")),
    "hat": ({"cap", "keps", "beanie", "hat", "hatt", "snapback"}, ("mossa",)),
    "accessory": (
        {"belt", "balte", "scarf", "halsduk", "socks", "strumpor", "gloves", "handskar", "wallet", "planbok",
         "watch", "klocka", "sunglasses", "solglasogon"},
        (),
    ),
}  # fmt: skip
CHILD_WORDS = {
    "gs", "ps", "td", "kids", "kid", "junior", "jr", "barn", "barnskor", "barnstorlek", "toddler", "infant",
    "baby", "bebis", "children", "childrens", "youth",
}  # fmt: skip
# Women's shoes start at 35, so only smaller ones are certain to be for children.
_CHILD_SHOES = (16, 35)
# Children's clothes are sized by height in cm. 50 and 56 are left out, because men's jackets use them too.
_CHILD_HEIGHTS = set(range(62, 171, 6))


def item_types(text: str | None, ignore: AbstractSet[str] = frozenset()) -> set[str]:
    """Every type the text mentions. `ignore` holds words that are part of a name, as in "Nike Blazer"."""
    words = set(tokens(text)) - ignore
    if words & {"dust", "dustbag"}:
        words -= {"bag"}  # A dust bag comes with the item.
    return {
        name
        for name, (exact, endings) in _TYPES.items()
        if any(word in exact or word.endswith(endings) for word in words)
    }


def is_child_size(size: str | None, types: AbstractSet[str]) -> bool:
    """False when it is not certain, for example because the type of item is not known."""
    try:
        number = float(normalize_size(size) or "")
    except ValueError:
        return False
    if types == {"shoes"}:
        return _CHILD_SHOES[0] <= number < _CHILD_SHOES[1]
    return bool(types) and types <= {"top", "jacket", "trousers", "dress"} and number in _CHILD_HEIGHTS
