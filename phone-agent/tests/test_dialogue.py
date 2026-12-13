import pytest

from agent.dialogue import Call
from tests.conftest import Server, body

TO_QUOTE = [
    "予約したいです",
    "奥多摩からです",
    "新木場まで",
    "常温でお願いします",
    "りんごです",
    "２箱",
    "10キロくらい",
    "田中ハル",
    "はい",
]


def say(call: Call, *lines: str) -> str:
    reply = ""
    for line in lines:
        reply = call.hear(line)
    return reply


def test_a_call_books_a_leg_only_after_an_explicit_yes(call: Call, server: Server) -> None:
    quote = say(call, *TO_QUOTE)
    assert "610円" in quote and "290円" in quote and "現金" in quote
    assert "奥多摩" in quote and "新木場" in quote
    confirm = say(call, "現金で")
    assert "よろしいですか" in confirm
    assert server.booked() == []

    done = say(call, "はい、お願いします")

    assert "1234" in done
    (sent,) = server.booked()
    assert sent.headers["If-Price-Yen"] == "610"
    assert sent.headers["Idempotency-Key"]
    assert sent.headers["Authorization"] == "Bearer tok"
    assert body(sent) == {
        "trip_id": "back",
        "origin_hub": "H-OKU",
        "destination_hub": "H-KOT",
        "first_mile": {"mode": "self_drop"},
        "last_mile": {"mode": "hub_pickup"},
        "temp_zone": "ambient",
        "size": "M",
        "quantity": 2,
        "weight_kg": 10.0,
        "volume_m3": 0.1,
        "goods": "food",
        "reservation": "standard",
        "description": "りんごです",
        "business_name": "田中ハル",
        "payment_method": "cash",
        "no_hazardous_goods": True,
        "confirm_duplicate": False,
    }


@pytest.mark.parametrize(
    "answer", ["いいえ", "えっと、どうしようかな", "はいじゃないです", "ええと", "ええっと"]
)
def test_anything_but_yes_books_nothing(call: Call, server: Server, answer: str) -> None:
    say(call, *TO_QUOTE, "カード", answer)
    assert server.booked() == []


def test_no_hazardous_goods_declaration_no_booking(call: Call, server: Server) -> None:
    reply = say(call, *TO_QUOTE[:-1], "いいえ")
    assert "お受けできません" in reply
    say(call, "はい", "現金", "はい")
    assert server.booked() == []


def test_dangerous_items_are_refused_by_name(call: Call, server: Server) -> None:
    assert "お受けできません" in say(call, *TO_QUOTE[:4], "灯油です")


def test_medicine_is_booked_as_medicine(call: Call, server: Server) -> None:
    say(call, *TO_QUOTE[:4], "お薬です", *TO_QUOTE[5:], "振込", "はい")
    sent = body(server.booked()[0])
    assert (sent["goods"], sent["payment_method"]) == ("medicine", "bank_transfer")


def test_unclear_answers_are_asked_again(call: Call) -> None:
    assert "もう一度" in say(call, "予約", "大阪")
    assert "もう一度" in say(call, "奥多摩", "奥多摩")


def test_status_of_the_booking_made_in_this_call(call: Call) -> None:
    say(call, *TO_QUOTE, "現金", "はい")
    assert "集荷待ち" in say(call, "荷物はどこですか")


def test_status_by_the_last_four_characters(call: Call) -> None:
    assert "末尾" in say(call, "荷物はどこ")
    assert "集荷待ち" in say(call, "1234です")
    assert "見つかりません" in say(call, "荷物はどこ", "9999")


def test_backend_down_is_said_politely_and_a_retry_reuses_the_key(
    call: Call, server: Server
) -> None:
    server.fail("/api/shipments", None)
    reply = say(call, *TO_QUOTE, "現金", "はい")
    assert "つながりません" in reply

    assert "1234" in say(call, "はい")
    first, second = server.booked()
    assert first.headers["Idempotency-Key"] == second.headers["Idempotency-Key"]


def test_a_changed_price_is_read_again_before_booking(call: Call, server: Server) -> None:
    server.fail("/api/shipments", (409, "PRICE_CHANGED"))
    reply = say(call, *TO_QUOTE, "現金", "はい")
    assert "料金が変わりました" in reply and "610円" in reply


def test_a_similar_order_needs_a_second_yes(call: Call, server: Server) -> None:
    server.fail("/api/shipments", (409, "POSSIBLE_DUPLICATE_ORDER"))
    assert "同じような注文" in say(call, *TO_QUOTE, "現金", "はい")
    say(call, "はい")
    assert body(server.booked()[1])["confirm_duplicate"] is True


@pytest.mark.parametrize(
    ("status", "words"), [(409, "空きがありません"), (422, "内容を確認"), (500, "つながりません")]
)
def test_other_errors_are_spoken(call: Call, server: Server, status: int, words: str) -> None:
    server.fail("/api/shipments/price", (status, "no"))
    assert words in say(call, *TO_QUOTE)


def test_wanting_to_send_a_parcel_starts_a_booking(call: Call) -> None:
    assert "どこから" in say(call, "荷物を送りたいのですが")


@pytest.mark.parametrize(("spoken", "kilos"), [("二十キロ", 20.0), ("十五", 15.0), ("三キロ", 3.0)])
def test_spoken_japanese_numbers(call: Call, server: Server, spoken: str, kilos: float) -> None:
    say(call, *TO_QUOTE[:6], spoken, *TO_QUOTE[7:])
    priced = next(r for r in server.requests if r.url.path == "/api/shipments/price")
    assert body(priced)["weight_kg"] == kilos


def test_saying_something_is_inside_is_not_a_declaration(call: Call, server: Server) -> None:
    assert "お受けできません" in say(call, *TO_QUOTE[:-1], "はい、入っています")


def test_the_name_is_booked_without_the_polite_ending(call: Call, server: Server) -> None:
    say(call, *TO_QUOTE[:7], "田中ハルです。", "はい", "現金", "はい")
    assert body(server.booked()[0])["business_name"] == "田中ハル"


def test_hesitating_is_not_a_declaration(call: Call) -> None:
    assert "お受けできません" in say(call, *TO_QUOTE[:-1], "ええっと")


@pytest.mark.parametrize("answer", ["入っていません", "はい、入っていないです", "ありません"])
def test_saying_nothing_is_inside_declares(call: Call, answer: str) -> None:
    assert "料金" in say(call, *TO_QUOTE[:-1], answer)


@pytest.mark.parametrize("answer", ["あります", "入っています", "入っていないかな"])
def test_saying_or_wondering_that_something_is_inside_does_not(call: Call, answer: str) -> None:
    assert "お受けできません" in say(call, *TO_QUOTE[:-1], answer)


@pytest.mark.parametrize("item", ["農薬です", "除草剤", "殺虫剤", "漂白剤", "塩素", "シンナー"])
def test_farm_and_household_chemicals_are_refused(call: Call, item: str) -> None:
    assert "お受けできません" in say(call, *TO_QUOTE[:4], item)
