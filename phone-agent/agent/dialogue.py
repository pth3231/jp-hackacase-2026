"""One phone call, as rules: ask, confirm, book. No language model and nothing is logged."""

import re
import unicodedata
import uuid
from typing import TYPE_CHECKING
from zoneinfo import ZoneInfo

from agent.backend import ApiError, Backend, Shipment

if TYPE_CHECKING:
    from collections.abc import Callable

JST = ZoneInfo("Asia/Tokyo")
GREETING = "お電話ありがとうございます。帰り便です。ご予約ですか、それとも荷物のご確認ですか。"
AGAIN = "恐れ入ります、もう一度お願いします。"
REFUSED = "申し訳ありません、危険物や化学薬品はお受けできません。"
OFFLINE = (
    "ただいまシステムにつながりません。少し待ってから、もう一度「はい」とおっしゃってください。"
)
STATUS = {
    "awaiting_pickup": "集荷待ち",
    "picked_up": "集荷済み",
    "in_transit": "輸送中",
    "delivered": "配達完了",
    "cancelled": "キャンセル",
}
PAYMENTS = {"現金": "cash", "カード": "card", "振込": "bank_transfer", "振り込み": "bank_transfer"}
DANGEROUS = (
    "灯油",
    "ガソリン",
    "ガス",
    "電池",
    "化学",
    "劇薬",
    "火薬",
    "花火",
    "農薬",
    "除草",
    "殺虫",
    "漂白",
    "塩素",
    "シンナー",
)
GOODS = {
    "medicine": ("薬", "医薬"),
    "food": ("食", "米", "野菜", "果物", "りんご", "魚", "肉", "弁当", "お茶"),
    "essentials": ("日用品", "紙", "おむつ", "洗剤", "水"),
}
KANJI = {c: i for i, c in enumerate("一二三四五六七八九", start=1)}
# shortcut: up to 99; callers with heavier loads say digits, which speech recognition prefers
KANJI_NUMBER = re.compile(r"([一二三四五六七八九])?(十)?([一二三四五六七八九])?")


def is_yes(text: str) -> bool:
    """Only a clear yes counts: anything with a hint of refusal or doubt is not one."""
    if re.search(r"いいえ|ない|じゃな|違|ちが|やめ|待|かな|入ってい(ます|る)", text):
        return False
    # "ええと" is a hesitation, not "ええ"
    return re.match(r"(はい|ええ(?!っ?と)|そうです|お願いします|おねがいします)", text) is not None


def declares_nothing_dangerous(text: str) -> bool:
    """The hazard question is also answered by saying that nothing is in the box."""
    nothing = re.fullmatch(
        r"(はい[、,]?\s*)?(入っていません|入っていないです|ありません)[。.]*", text
    )
    return is_yes(text) or nothing is not None


def number(text: str) -> float | None:
    found = re.search(r"\d+(\.\d+)?", text)
    if found:
        return float(found.group())
    spoken = next((m for m in KANJI_NUMBER.finditer(text) if m.group()), None)
    if not spoken:
        return None
    tens, ten, ones = spoken.groups()
    if ten:
        return float((KANJI[tens] if tens else 1) * 10 + (KANJI[ones] if ones else 0))
    return float(KANJI[tens or ones])


class Call:
    def __init__(self, backend: Backend) -> None:
        self._api = backend
        self._step: Callable[[str], str] = self._menu
        self._order: dict[str, object] = {}
        self._names: dict[str, str] = {}
        self._booked: Shipment | None = None
        self._key = ""
        self._price = 0

    def hear(self, said: str) -> str:
        text = unicodedata.normalize("NFKC", said).strip()
        if re.search(r"やめ|キャンセル|中止", text):
            self._step = self._menu
            return "手続きを中止しました。ほかにご用はありますか。"
        try:
            return self._step(text)
        except ApiError as error:
            return self._apologise(error)

    def _apologise(self, error: ApiError) -> str:
        if error.status == 409:
            self._step = self._menu
            return "申し訳ありません、その便に空きがありません。もう一度ご予約をお試しください。"
        if error.status == 422:
            self._step = self._menu
            return "申し訳ありません、内容を確認できませんでした。最初からお願いします。"
        return OFFLINE

    def _menu(self, text: str) -> str:
        if re.search(r"どこ|確認|状況|届", text):
            if self._booked:
                return self._describe(self._api.shipment(self._booked.id))
            self._step = self._find
            return "予約番号の末尾4文字をお願いします。"
        if re.search(r"予約|送り|送る|お願い", text):  # "送った" is not a new booking
            self._order = {}
            self._step = self._origin
            return "どこから送りますか。"
        return "ご予約か、荷物のご確認か、お聞かせください。"

    def _find(self, text: str) -> str:
        wanted = re.sub(r"[^0-9A-F]", "", text.upper())[-4:]
        self._step = self._menu
        # Only the status is read out, never names or addresses.
        match = [s for s in self._api.shipments() if len(wanted) == 4 and s.ref.endswith(wanted)]
        if len(match) != 1:
            return "その番号の荷物は見つかりません。"
        return self._describe(match[0])

    def _describe(self, shipment: Shipment) -> str:
        return f"お荷物は現在、{STATUS.get(shipment.status, '確認中')}です。"

    def _hub(self, text: str) -> tuple[str, str] | None:
        return next(
            ((h.code, h.name) for h in self._api.hubs() if h.kind != "van_stop" and h.name in text),
            None,
        )

    def _origin(self, text: str) -> str:
        hub = self._hub(text)
        if not hub:
            return AGAIN + "どこから送りますか。"
        self._order["origin_hub"], self._names["from"] = hub
        self._step = self._destination
        return "どこまで送りますか。"

    def _destination(self, text: str) -> str:
        hub = self._hub(text)
        if not hub or hub[0] == self._order["origin_hub"]:
            return AGAIN + "どこまで送りますか。"
        self._order["destination_hub"], self._names["to"] = hub
        self._step = self._zone
        return "常温ですか、冷蔵ですか。"

    def _zone(self, text: str) -> str:
        zone = "chilled" if "冷蔵" in text else "ambient" if "常温" in text else None
        if not zone:
            return AGAIN + "常温ですか、冷蔵ですか。"
        origin, destination = self._order["origin_hub"], self._order["destination_hub"]
        legs = [x for x in self._api.legs() if x.vehicle_kind == "truck" and x.available]
        trips = [
            (first.departs_at, first.trip_id)
            for first in legs
            for last in legs
            if first.from_hub == origin
            and last.to_hub == destination
            and last.trip_id == first.trip_id
            and last.departs_at >= first.departs_at
            and any(z.temp_zone == zone for z in first.capacity)
        ]
        if not trips:
            self._step = self._menu
            return "申し訳ありません、その区間の便がありません。"
        departs, trip = min(trips)
        self._order |= {"trip_id": trip, "temp_zone": zone}
        self._names["departs"] = departs.astimezone(JST).strftime("%-m月%-d日%-H時%-M分")
        self._step = self._goods
        return "何を送りますか。"

    def _goods(self, text: str) -> str:
        if any(word in text for word in DANGEROUS):
            self._step = self._menu
            return REFUSED
        goods = next((g for g, words in GOODS.items() if any(w in text for w in words)), "general")
        self._order |= {"goods": goods, "description": text[:100] or "荷物"}
        self._step = self._quantity
        return "箱はいくつですか。"

    def _quantity(self, text: str) -> str:
        count = number(text)
        if count is None or not 1 <= count <= 50:
            return AGAIN + "箱はいくつですか。"
        # shortcut: every box is a medium one of 0.05 m3; ask sizes when callers send other things
        self._order |= {"size": "M", "quantity": int(count), "volume_m3": round(count * 0.05, 3)}
        self._step = self._weight
        return "全部で何キロくらいですか。"

    def _weight(self, text: str) -> str:
        kilos = number(text)
        if kilos is None or kilos <= 0:
            return AGAIN + "全部で何キロくらいですか。"
        self._order["weight_kg"] = kilos
        self._step = self._name
        return "お名前をお願いします。"

    def _name(self, text: str) -> str:
        if not text:
            return AGAIN + "お名前をお願いします。"
        self._order["business_name"] = re.sub(r"(と申します|です)?[。.]*$", "", text)[:80]
        self._step = self._declare
        return (
            "危険物や化学薬品は入っていないと申告いただけますか。"
            "はい、か、いいえ、でお答えください。"
        )

    def _declare(self, text: str) -> str:
        if not declares_nothing_dangerous(text):
            self._step = self._menu
            return REFUSED
        self._order |= {
            "first_mile": {"mode": "self_drop"},
            "last_mile": {"mode": "hub_pickup"},
            "reservation": "standard",
        }
        return self._quote()

    def _quote(self) -> str:
        order = {k: v for k, v in self._order.items() if k in PRICE_FIELDS}
        price = self._api.price(order)
        self._price = price.price_yen
        self._key = str(uuid.uuid4())
        self._order["confirm_duplicate"] = False
        self._step = self._payment
        saving = f"帰り便の割引で{price.saving_yen}円お得です。" if price.saving_yen else ""
        return (
            f"{self._names['from']}から{self._names['to']}まで、{self._names['departs']}発、"
            f"料金は{price.price_yen}円です。{saving}お支払いは現金、カード、振込のどれですか。"
        )

    def _payment(self, text: str) -> str:
        method = next((v for k, v in PAYMENTS.items() if k in text), None)
        if not method:
            return AGAIN + "現金、カード、振込のどれですか。"
        self._order |= {"payment_method": method, "no_hazardous_goods": True}
        self._step = self._confirm
        return f"{self._price}円で予約します。よろしいですか。"

    def _confirm(self, text: str) -> str:
        if not is_yes(text):
            self._step = self._menu
            return "予約はしていません。ほかにご用はありますか。"
        try:
            self._booked = self._api.book(self._order, self._key, self._price)
        except ApiError as error:
            if error.detail == "PRICE_CHANGED":
                return "料金が変わりました。" + self._quote()
            if error.detail == "POSSIBLE_DUPLICATE_ORDER":
                self._order["confirm_duplicate"] = True
                return "同じような注文がすでにあります。もう一件予約してよろしいですか。"
            raise  # an unreachable server stays on this step, so "はい" retries with the same key
        self._step = self._menu
        spelled = " ".join(self._booked.ref[-4:])
        return f"ご予約を承りました。予約番号の末尾は {spelled}、{self._booked.ref[-4:]}です。"


PRICE_FIELDS = {
    "trip_id",
    "origin_hub",
    "destination_hub",
    "first_mile",
    "last_mile",
    "temp_zone",
    "size",
    "quantity",
    "weight_kg",
    "volume_m3",
    "goods",
    "reservation",
}
