from decimal import ROUND_HALF_UP, Decimal

from app.shipments.schemas import PriceIn, PriceOut


def required_documents(method: str) -> tuple[str, str]:
    return {"cash": "invoice", "card": "delivery_note", "bank_transfer": "delivery_note"}[
        method
    ], "receipt"


def quote(body: PriceIn, returning: bool, low_fill: bool) -> PriceOut:
    """Draft Tokyo price schedule. Round the total once to the nearest ten yen."""
    benchmark = {"S": 900, "M": 1400, "L": 2200, "cage": 6000, "pallet": 9000}[
        body.size
    ] * body.quantity
    price = Decimal(benchmark) * Decimal("0.75")
    if returning:
        price *= Decimal("0.6")
    if low_fill:
        price *= Decimal("0.9")
    price *= Decimal(
        {"ambient": "1", "controlled": "1.1", "chilled": "1.25", "frozen": "1.25"}[body.temp_zone]
    )
    if body.reservation == "hard":
        price *= Decimal("1.15")
    price += 200 * sum(x.mode == "van" for x in (body.first_mile, body.last_mile))
    amount = min(benchmark, max(500, int(price.quantize(Decimal("1E1"), rounding=ROUND_HALF_UP))))
    return PriceOut(price_yen=amount, benchmark_yen=benchmark, saving_yen=benchmark - amount)
