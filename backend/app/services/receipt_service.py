from datetime import timezone
from io import BytesIO
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models.booking import Booking, Client
from app.models.payment import Payment
from app.models.practice import PractitionerSettings

PRIMARY_BLUE = colors.HexColor("#044AA3")
DARK_INK = colors.HexColor("#10243D")
MUTED_SLATE = colors.HexColor("#475569")
LIGHT_BG = colors.HexColor("#F4F8FC")
BORDER_COLOR = colors.HexColor("#CDE0F3")
EMERALD_BG = colors.HexColor("#ECFDF5")
EMERALD_TEXT = colors.HexColor("#047857")


def build_receipt_pdf_bytes(
    booking: Booking,
    client: Client,
    payment: Payment,
    prac: PractitionerSettings,
) -> bytes:
    """Generate a clean, searchable A4 portrait payment receipt PDF from authoritative DB records."""
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=20 * mm,
        rightMargin=20 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"JJ Nutrition Payment Receipt — {booking.booking_reference}",
        author="JJ Nutrition",
    )

    styles = getSampleStyleSheet()
    brand_style = ParagraphStyle(
        "JJBrand",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=20,
        textColor=PRIMARY_BLUE,
        spaceAfter=2,
    )
    subtitle_style = ParagraphStyle(
        "JJSub",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        textColor=MUTED_SLATE,
        spaceAfter=1,
    )
    section_title_style = ParagraphStyle(
        "JJSection",
        parent=styles["Heading3"],
        fontName="Helvetica-Bold",
        fontSize=10,
        textColor=PRIMARY_BLUE,
        spaceBefore=12,
        spaceAfter=5,
    )
    body_style = ParagraphStyle(
        "JJBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=14,
        textColor=DARK_INK,
    )
    muted_style = ParagraphStyle(
        "JJMuted",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=12.5,
        textColor=MUTED_SLATE,
    )

    tz = ZoneInfo(booking.local_timezone) if booking.local_timezone else timezone.utc
    appt_start_local = (
        booking.start_utc.replace(tzinfo=timezone.utc)
        if booking.start_utc.tzinfo is None
        else booking.start_utc
    ).astimezone(tz)
    appt_date_str = appt_start_local.strftime("%A, %d %B %Y")
    appt_time_str = appt_start_local.strftime("%I:%M %p").lstrip("0")

    paid_dt = payment.paid_at_utc or payment.created_at
    paid_local = (
        paid_dt.replace(tzinfo=timezone.utc) if paid_dt.tzinfo is None else paid_dt
    ).astimezone(tz)
    paid_date_str = paid_local.strftime("%d %B %Y, %I:%M %p").replace(" 0", " ")

    method_label = (
        "Google Meet Video Call"
        if booking.preferred_method == "GOOGLE_MEET"
        else "FaceTime Request (Apple Users)"
    )
    amount_aud = f"{booking.currency_snapshot} ${booking.price_snapshot_cents / 100:,.2f}"
    status_label = booking.payment_status.value.replace("_", " ").title()

    def _kv_table(rows: list[tuple[str, str]]) -> Table:
        data = [
            [
                Paragraph(f"<b>{k}</b>", ParagraphStyle("k", parent=body_style, textColor=MUTED_SLATE)),
                Paragraph(v or "—", body_style),
            ]
            for k, v in rows
        ]
        tbl = Table(data, colWidths=[56 * mm, 114 * mm])
        tbl.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("LINEBELOW", (0, 0), (-1, -2), 0.5, BORDER_COLOR),
                    ("BOX", (0, 0), (-1, -1), 0.6, BORDER_COLOR),
                ]
            )
        )
        return tbl

    story = []

    # Header band
    header_left = [
        Paragraph("JJ Nutrition", brand_style),
        Paragraph(f"Practitioner: {prac.practitioner_name}", subtitle_style),
        Paragraph(
            f"Contact: {prac.business_email}"
            + (f"  |  {prac.business_phone}" if prac.business_phone else ""),
            subtitle_style,
        ),
    ]
    header_right = [
        Paragraph(
            "<b>OFFICIAL PAYMENT RECEIPT</b>",
            ParagraphStyle("docType", parent=body_style, fontName="Helvetica-Bold", fontSize=11, alignment=2, textColor=DARK_INK),
        ),
        Paragraph(
            f"Ref: {booking.booking_reference}",
            ParagraphStyle("docRef", parent=subtitle_style, alignment=2, fontName="Helvetica-Bold"),
        ),
        Paragraph(
            f"Status: {status_label}",
            ParagraphStyle("docStat", parent=subtitle_style, alignment=2, textColor=EMERALD_TEXT),
        ),
    ]
    header_tbl = Table([[header_left, header_right]], colWidths=[102 * mm, 68 * mm])
    header_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story.append(header_tbl)
    story.append(Spacer(1, 6 * mm))
    story.append(HRFlowable(width="100%", thickness=1.5, color=PRIMARY_BLUE))
    story.append(Spacer(1, 3 * mm))

    # Receipt details
    story.append(Paragraph("Receipt &amp; Transaction Details", section_title_style))
    story.append(
        _kv_table(
            [
                ("Receipt Reference", booking.booking_reference),
                ("Booking Reference", booking.booking_reference),
                ("Transaction Reference", payment.provider_payment_id or "—"),
                ("Payment Date &amp; Time", f"{paid_date_str} ({booking.local_timezone})"),
                ("Payment Status", status_label),
            ]
        )
    )

    # Customer details
    story.append(Paragraph("Customer Details", section_title_style))
    story.append(
        _kv_table(
            [
                ("Full Name", client.full_legal_name),
                ("Email Address", client.email),
            ]
        )
    )

    # Appointment details
    story.append(Paragraph("Appointment Details", section_title_style))
    story.append(
        _kv_table(
            [
                ("Selected Focus", booking.clinical_focus_title or "Clinical Nutrition Consultation"),
                ("Consultation Type", booking.consultation_name_snapshot),
                ("Duration", f"{booking.duration_minutes} minutes"),
                ("Appointment Date", appt_date_str),
                ("Start Time", f"{appt_time_str} ({booking.local_timezone})"),
                ("Consultation Method", method_label),
            ]
        )
    )

    # Payment summary
    story.append(Paragraph("Payment Summary", section_title_style))
    summary_data = [
        [
            Paragraph("<b>Description</b>", body_style),
            Paragraph("<b>Amount</b>", ParagraphStyle("amtH", parent=body_style, alignment=2)),
        ],
        [
            Paragraph(booking.consultation_name_snapshot, body_style),
            Paragraph(amount_aud, ParagraphStyle("amtV", parent=body_style, alignment=2)),
        ],
        [
            Paragraph("<b>Total Amount Paid</b>", ParagraphStyle("totL", parent=body_style, fontName="Helvetica-Bold", textColor=DARK_INK)),
            Paragraph(f"<b>{amount_aud}</b>", ParagraphStyle("totV", parent=body_style, fontName="Helvetica-Bold", fontSize=11, alignment=2, textColor=PRIMARY_BLUE)),
        ],
    ]
    summary_tbl = Table(summary_data, colWidths=[120 * mm, 50 * mm])
    summary_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), LIGHT_BG),
                ("BACKGROUND", (0, 2), (-1, 2), EMERALD_BG),
                ("BOX", (0, 0), (-1, -1), 0.6, BORDER_COLOR),
                ("LINEBELOW", (0, 0), (-1, 1), 0.5, BORDER_COLOR),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
            ]
        )
    )
    story.append(summary_tbl)
    story.append(Spacer(1, 7 * mm))

    # Post-booking note
    story.append(
        Paragraph(
            "<b>Post-Booking Information</b><br/>"
            "Please complete your confidential health questionnaire before your consultation using the link sent to your email. "
            "If you need to change or cancel your appointment, please contact JJ Nutrition directly using the details above.",
            muted_style,
        )
    )
    story.append(Spacer(1, 5 * mm))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER_COLOR))
    story.append(Spacer(1, 2 * mm))
    story.append(
        Paragraph(
            "This document is a payment receipt issued by JJ Nutrition for your clinical nutrition consultation.",
            ParagraphStyle("foot", parent=muted_style, fontSize=8, alignment=1),
        )
    )

    doc.build(story)
    return buf.getvalue()
