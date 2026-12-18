from datetime import timedelta

import pytest

from app.schemas.contracts import ProductDetails
from modules.market_intelligence import statistics
from modules.market_intelligence.adapters.base import ProviderError
from modules.market_intelligence.matching import match_listing
from modules.market_intelligence.normalize import condition_group, size_from_title
from modules.market_intelligence.service import MarketService, build_queries, split_price_from_query
from tests.helpers import NOW, RUNNER, FakeMarketplace, FixedRates, comparable, raw

JORDAN = ProductDetails(brand="Nike", model="Air Jordan 1 Retro High OG", color="Chicago")
AIR_MAX = ProductDetails(brand="Nike", model="Air Max 90", category="sneakers")
KIDS_AIR_MAX = AIR_MAX.model_copy(update={"gender": "kids"})
BLAZER = ProductDetails(brand="Nike", model="Blazer Mid 77", category="sneakers")
PARKA = ProductDetails(brand="Fjällräven", model="Greenland", category="winter jacket")


def analyze(*marketplaces, product=RUNNER, currency="SEK", **options):
    service = MarketService(list(marketplaces), [], FixedRates(), cache_seconds=60)
    return service.analyze("id", product, [], currency, **options)


# --- matching ---------------------------------------------------------------------------------------


def test_discovery_sales_only_use_completed_recent_sales_in_the_requested_currency():
    sale = raw(price=100, currency="EUR", sold_days_ago=20)
    shop = FakeMarketplace(
        sold=[
            sale,
            sale,
            raw(),
            raw(price=0, sold_days_ago=1),
            raw(sold_days_ago=121),
            raw(sold_days_ago=-1),
        ]
    )
    other = FakeMarketplace(name="active-only", has_sold_data=False)
    down = FakeMarketplace(name="down", error=ProviderError("Offline"))
    service = MarketService([shop, other, down], [], FixedRates(), cache_seconds=60)
    result = service.recent_sales("Runner 90", "SEK")
    assert [item.price for item in result.sales] == [1100]
    assert result.sales[0].original_currency == "EUR"
    assert [provider.state for provider in result.providers] == ["ok", "unavailable"]
    assert service.recent_sales(" Runner   90 ", "EUR").sales[0].price == 100
    assert shop.queries == [("sold", "Runner 90")]
    assert other.queries == []


@pytest.mark.parametrize(
    ("product", "title", "expected"),
    [
        (JORDAN, "Nike Air Jordan 1 Retro High OG Chicago 2015", "exact"),
        (JORDAN, "Nike Air Jordan 1 High Chicago", "approximate"),
        (JORDAN, "Nike Air Jordan 1 Retro High OG Bred", "approximate"),
        (JORDAN, "Nike Air Jordan 1 Retro High OG Chicago GS", "approximate"),
        (JORDAN, "Nike Air Jordan 1 Low Chicago", "approximate"),
        (JORDAN, "Nike Air Jordan 4 Retro High OG Chicago", "unknown"),
        (JORDAN, "Air Jordan 1 Retro High OG Chicago replica", "unknown"),
        (JORDAN, "Nike Air Jordan 1 Retro High OG Chicago box only", "unknown"),
        (RUNNER, "Testmarke Runner 90 vita sneakers", "exact"),
        (RUNNER, "Testmarke Runner 95 white", "unknown"),
        (RUNNER, "Runner 90 white", "approximate"),
        (ProductDetails(color="black", category="leather jacket"), "Svart leather jacket M", "approximate"),
        (ProductDetails(color="black", category="leather jacket"), "Blue denim jeans", "unknown"),
        (ProductDetails(), "Anything", "unknown"),
    ],
)
def test_match_quality(product, title, expected):
    assert match_listing(product, title) == expected


@pytest.mark.parametrize(
    ("product", "title", "size", "expected"),
    [
        (AIR_MAX, "Nike Air Max 90", "42", "exact"),
        (AIR_MAX, "Nike Air Max 90", "35.5", "exact"),
        (AIR_MAX, "Nike Air Max 90 vita sneakers", "25", "unknown"),
        (AIR_MAX, "Nike Air Max 90", "EU 34", "unknown"),
        (AIR_MAX, "Nike Air Max 90 kids", "36", "approximate"),
        (KIDS_AIR_MAX, "Nike Air Max 90", "28", "exact"),
        (KIDS_AIR_MAX, "Nike Air Max 90 barnskor", None, "exact"),
        (KIDS_AIR_MAX, "Nike Air Max 90", "42", "approximate"),
        (PARKA, "Fjällräven Greenland vinterjacka", "122", "unknown"),
        (PARKA, "Fjällräven Greenland vinterjacka", "50", "exact"),
        (JORDAN, "Nike Air Jordan 1 Retro High OG Chicago", "30", "exact"),
    ],
)
def test_childrens_sizes_are_kept_apart(product, title, size, expected):
    assert match_listing(product, title, size=size) == expected


@pytest.mark.parametrize(
    ("product", "title", "expected"),
    [
        (AIR_MAX, "Nike Air Max 90 t shirt medium herr", "unknown"),
        (AIR_MAX, "Nike Air Max 90 T-shirt", "unknown"),
        (AIR_MAX, "Nike Air Max 90 träningsbyxor", "unknown"),
        (AIR_MAX, "Nike Air Max 90 skor med dust bag", "exact"),
        (AIR_MAX, "Nike Air Max 90 med dust bag", "exact"),
        (BLAZER, "Nike Blazer Mid 77 Vintage", "exact"),
        (PARKA, "Fjällräven Greenland dunjacka", "exact"),
        (PARKA, "Fjällräven Greenland ryggsäck", "unknown"),
        (ProductDetails(brand="Nike", model="Air Max 90"), "Nike Air Max 90 t shirt", "exact"),
    ],
)
def test_other_kinds_of_items_are_not_compared(product, title, expected):
    assert match_listing(product, title) == expected


def test_a_childrens_size_is_compared_with_childrens_items():
    shop = FakeMarketplace(active=[raw(price=300.0, size="28"), raw(price=1200.0, size="42")])
    assert [item.price for item in analyze(shop).analysis.comparables] == [1200]
    assert [item.price for item in analyze(shop, size="28").analysis.comparables] == [300]


@pytest.mark.parametrize(
    ("title", "size"),
    [
        ("Nike Dunk storlek 42,5", "42.5"),
        ("Hoodie stl. M svart", "M"),
        ("Sneakers EU 43", "43"),
        ("Jacka strl XL", "XL"),
        ("Air Max 90 white", None),
    ],
)
def test_size_is_only_read_next_to_a_size_word(title, size):
    assert size_from_title(title) == size


@pytest.mark.parametrize(
    ("text", "group"),
    [("Neu mit Karton", "new"), ("Ny med etikett", "new"), ("New with box", "new"), ("Pre-owned", "used"),
     ("Gebraucht", "used"), ("like_new", "used"), ("unknown", None), (None, None)],
)  # fmt: skip
def test_condition_group(text, group):
    assert condition_group(text) == group


def test_queries_go_from_specific_to_broad():
    assert build_queries(JORDAN, []) == ["nike air jordan 1 retro high og", "nike air jordan 1"]
    assert build_queries(ProductDetails(color="black", category="jacket"), []) == ["black jacket"]
    assert build_queries(ProductDetails(), []) == []


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("Black vintage leather jackets under 1,000 kr", ("Black vintage leather jackets", 1000)),
        ("jacka upp till 1 500 kr", ("jacka", 1500)),
        ("under armour hoodie", ("under armour hoodie", None)),
        ("air max 90", ("air max 90", None)),
        ("air max 90 max 900 kr", ("air max 90", 900)),
    ],
)
def test_price_limit_in_a_search(query, expected):
    assert split_price_from_query(query) == expected


# --- statistics -------------------------------------------------------------------------------------


def test_outliers_are_removed_only_from_large_enough_samples():
    prices = [900.0, 950, 1000, 1000, 1050, 1100, 1150, 1200]
    assert statistics.without_outliers([*prices, 1, 99_999]) == prices
    assert statistics.without_outliers([1.0, 1000, 99_999]) == [1.0, 1000, 99_999]


def test_identical_prices_do_not_make_a_normal_price_an_outlier():
    prices = [1000.0] * 9 + [1200.0]
    assert statistics.without_outliers(prices) == prices


def test_basis():
    exact, approximate = comparable(), comparable(match="approximate")
    assert statistics.choose_basis([]) == "none"
    assert statistics.choose_basis([exact] * 3 + [approximate]) == "exact"
    assert statistics.choose_basis([exact]) == "exact"
    assert statistics.choose_basis([exact, approximate]) == "exact_and_approximate"
    assert statistics.choose_basis([approximate]) == "approximate"


def days_ago(*days):
    return [NOW - timedelta(days=day) for day in days]


def test_demand_is_unknown_without_enough_sales():
    demand = statistics.calculate_demand(days_ago(1, 2, 3, 4), 10, True, NOW)
    assert (demand.level, demand.score, demand.trend) == ("unknown", None, "unknown")
    assert demand.confidence == "insufficient_data"


def test_demand_from_sales_and_supply():
    demand = statistics.calculate_demand(days_ago(*range(1, 13), 60, 70, 80), 5, True, NOW)
    assert demand.sell_through_rate == 0.75
    assert (demand.score, demand.level, demand.trend) == (75, "high", "increasing")
    assert demand.sales_velocity == round(15 / (90 / 7), 2)
    assert demand.confidence == "medium"


def test_demand_has_no_level_when_supply_is_incomplete():
    demand = statistics.calculate_demand(days_ago(*range(1, 13)), None, True, NOW)
    assert (demand.level, demand.score, demand.sell_through_rate) == ("unknown", None, None)
    assert demand.sales_velocity is not None


def test_sales_older_than_the_window_do_not_count():
    assert statistics.calculate_demand(days_ago(*[100] * 20), 1, True, NOW).level == "unknown"


# --- analysis ---------------------------------------------------------------------------------------


def test_asking_and_sale_prices_are_never_mixed():
    shop = FakeMarketplace(
        active=[raw(price=p) for p in (1000.0, 2000, 3000)],
        sold=[raw(price=p, sold_days_ago=5) for p in (500.0, 600, 700)],
    )
    summary = analyze(shop).analysis.market_summary
    assert (summary.lowest_listing, summary.highest_listing) == (1000, 3000)
    assert (summary.average_listing, summary.median_listing) == (2000, 2000)
    assert summary.median_sold_price == 600


def test_approximate_matches_are_shown_but_left_out_when_exact_ones_suffice():
    shop = FakeMarketplace(
        active=[raw(price=p) for p in (1000.0, 1100, 1200)] + [raw("Testmarke Runner 90 red", 5000.0)]
    )
    analysis = analyze(shop).analysis
    assert analysis.market_summary.highest_listing == 1200
    assert analysis.data_quality.statistics_basis == "exact"
    assert (analysis.data_quality.exact_matches, analysis.data_quality.approximate_matches) == (3, 1)
    assert len(analysis.comparables) == 4


def test_using_similar_items_is_announced():
    response = analyze(FakeMarketplace(active=[raw("Testmarke Runner 90 red", 900.0)]))
    assert response.analysis.data_quality.statistics_basis == "approximate"
    assert any("similar items" in notice for notice in response.notices)


def test_no_data_gives_nulls_not_zeros():
    analysis = analyze(FakeMarketplace()).analysis
    assert set(analysis.market_summary.model_dump().values()) == {None}
    assert analysis.demand.level == "unknown"
    assert analysis.data_quality.statistics_basis == "none"


def test_one_failing_marketplace_does_not_stop_the_others():
    broken = FakeMarketplace(name="broken", error=ProviderError("Broken did not answer."))
    crashing = FakeMarketplace(name="crashing", error=KeyError("secret internals"))
    response = analyze(FakeMarketplace(active=[raw()]), broken, crashing)
    states = {status.name: (status.state, status.detail) for status in response.providers}
    assert states["shop"] == ("ok", None)
    assert states["broken"] == ("unavailable", "Broken did not answer.")
    assert states["crashing"][0] == "unavailable" and "secret" not in states["crashing"][1]
    assert response.analysis.market_summary.lowest_listing == 1000


def test_running_auctions_count_as_supply_but_not_as_asking_prices():
    shop = FakeMarketplace(
        active=[raw(price=1000.0), raw(price=1.0, is_asking_price=False)],
        sold=[raw(price=900.0 + day, sold_days_ago=day) for day in range(1, 9)],
    )
    analysis = analyze(shop).analysis
    assert analysis.market_summary.lowest_listing == 1000
    assert analysis.demand.sell_through_rate == 0.8  # 8 sold, 2 for sale


def test_incomplete_results_give_no_sell_through_rate():
    shop = FakeMarketplace(
        active=[raw()], sold=[raw(price=900.0 + d, sold_days_ago=d) for d in range(1, 9)], complete=False
    )
    assert analyze(shop).analysis.demand.sell_through_rate is None


def test_currencies_are_converted_and_the_original_is_kept():
    listing = analyze(FakeMarketplace(active=[raw(price=100.0, currency="EUR", shipping_cost=10.0)]))
    item = listing.analysis.comparables[0]
    assert (item.price, item.currency, item.shipping_cost) == (1100, "SEK", 110)
    assert (item.original_price, item.original_currency) == (100, "EUR")


def test_listing_without_exchange_rate_is_left_out_and_announced():
    response = analyze(FakeMarketplace(active=[raw(currency="XYZ")]))
    assert response.analysis.comparables == []
    assert any("exchange rate" in notice for notice in response.notices)


def test_duplicates_count_once():
    shop = FakeMarketplace(active=[raw(listing_id="a"), raw(listing_id="b")])
    assert len(analyze(shop).analysis.comparables) == 1


def test_size_and_condition_filters():
    shop = FakeMarketplace(
        active=[
            raw(price=1000.0, size="42", condition="new"),
            raw(price=1100.0, size="43", condition="new"),
            raw(price=1200.0, size="42", condition="used"),
            raw(price=1300.0),
        ]
    )
    items = analyze(shop, size="EU 42", condition="new").analysis.comparables
    assert [(item.price, item.product_match) for item in items] == [(1000, "exact"), (1300, "approximate")]


def test_second_analysis_uses_the_cache():
    shop = FakeMarketplace(active=[raw(price=1000.0 + i) for i in range(9)])
    service = MarketService([shop], [], FixedRates(), cache_seconds=60)
    service.analyze("id", RUNNER, [], "SEK")
    calls = len(shop.queries)
    service.analyze("id", RUNNER, [], "SEK")
    assert len(shop.queries) == calls


def test_search_filters_and_hides_auctions():
    shop = FakeMarketplace(
        active=[raw(price=p, size="42") for p in (500.0, 1500, 2500)]
        + [raw(price=9.0, is_asking_price=False)]
    )
    service = MarketService([shop], [], FixedRates(), cache_seconds=60)
    listings, _, _ = service.search("runner", "SEK", size="42", min_price=600, max_price=2000)
    assert [item.price for item in listings] == [1500]
