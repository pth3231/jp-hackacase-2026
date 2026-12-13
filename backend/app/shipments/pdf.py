from datetime import datetime
from functools import lru_cache
from io import BytesIO
from threading import Lock
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

from app.core.config import settings
from app.models.dispatch import Document

_LOCK = Lock()
_JST = ZoneInfo("Asia/Tokyo")


@lru_cache(maxsize=2)
def _font(path: str) -> TTFont:
    try:
        font = TTFont("DispatchJP", path)
        pdfmetrics.registerFont(font)
        return font
    except Exception:
        raise HTTPException(503, "Japanese PDF font unavailable") from None


def validate_text(*values: str) -> None:
    with _LOCK:
        font = _font(settings.pdf_font_path)
        if any(ord(c) not in font.face.charWidths for value in values for c in value):
            raise HTTPException(422, "Document contains unsupported characters")


def render(doc: Document) -> bytes:
    data = doc.snapshot
    title = {"invoice": "請求書", "delivery_note": "納品書", "receipt": "領収書"}[doc.kind]
    method = {"cash": "現金", "card": "カード", "bank_transfer": "振込"}[data["method"]]

    def local(key: str) -> str:
        return datetime.fromisoformat(data[key]).astimezone(_JST).strftime("%Y-%m-%d %H:%M")

    if not doc.issued_at:
        raise HTTPException(409, "Document not issued")
    lines = [
        title,
        data["issuer"],
        doc.number,
        "発行日  " + str(doc.issued_at.astimezone(_JST).date()),
        "注文番号  " + data["ref"],
        "注文日  " + local("date"),
        data["shipper"] + " 御中",
        data["address"],
        "品名  " + data["item"],
        "数量  " + data["quantity"],
        "お支払方法  " + method,
        "金額  ¥" + format(int(data["amount"]), ","),
        "集荷  " + data["origin"] + "  " + local("pickup"),
        "配達予定  " + data["destination"] + "  " + local("eta"),
    ]
    # ReportLab's font registry is process-global. Serialize subsetting for embedded fonts.
    with _LOCK:
        font = _font(settings.pdf_font_path)
        buf = BytesIO()
        page = Canvas(buf, pagesize=(595, 842))
        page.setTitle(title)
        y = 785
        for i, line in enumerate(lines):
            line = " ".join(line.split())
            if any(ord(ch) not in font.face.charWidths for ch in line):
                raise HTTPException(422, "Document contains unsupported characters")
            page.setFont("DispatchJP", 24 if i == 0 else 12)
            for start in range(0, len(line), 36):
                page.drawString(48, y, line[start : start + 36])
                y -= 20
            y -= 9
        page.save()
        return buf.getvalue()
