"""shared/examples/ is the meeting point of the two contract definitions. The frontend validates the same
files against its own schemas, so a field renamed on one side only fails a test."""

import json
from pathlib import Path

import pytest

from app.schemas import contracts

EXAMPLES = Path(__file__).resolve().parents[2] / "shared" / "examples"
MODELS = {
    "identify.json": contracts.IdentifyResponse,
    "market.json": contracts.AnalyzeMarketResponse,
    "sales.json": contracts.SalesResponse,
    "search.json": contracts.SearchResponse,
    "product.json": contracts.ProductResponse,
    "health.json": contracts.HealthResponse,
}


@pytest.mark.parametrize("name", MODELS)
def test_example_matches_the_backend_contract(name):
    example = json.loads((EXAMPLES / name).read_text(encoding="utf-8"))
    parsed = MODELS[name].model_validate(example)
    assert parsed.model_dump(mode="json").keys() == example.keys()
