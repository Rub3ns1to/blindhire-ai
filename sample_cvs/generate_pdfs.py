"""Zero-dependency PDF 1.4 generator for BlindHire AI sample CVs.

Converts every *.txt file in sample_cvs/ into a clean multi-page PDF encoded
with WinAnsiEncoding (cp1252) so Spanish accents and punctuation render and
extract reliably inside n8n's Extract from File (PDF) node.
"""

from __future__ import annotations

import textwrap
from pathlib import Path

PAGE_WIDTH = 595
PAGE_HEIGHT = 842
MARGIN_LEFT = 50
MARGIN_TOP = 792
MARGIN_BOTTOM = 56
LINE_HEIGHT = 14
MAX_CHARS_BODY = 88
MAX_CHARS_HEADER = 68


def _escape_pdf_text(text: str) -> bytes:
    """Encode text as cp1252 and escape PDF literal string delimiters."""
    encoded = text.encode("cp1252", errors="replace")
    out = bytearray()
    for byte in encoded:
        if byte in (ord("\\"), ord("("), ord(")")):
            out.append(ord("\\"))
        out.append(byte)
    return bytes(out)


def _layout_lines(raw_text: str) -> list[tuple[str, bool]]:
    """Return a list of (line_text, is_heading) tuples wrapped to page width."""
    lines: list[tuple[str, bool]] = []
    for idx, raw_line in enumerate(raw_text.splitlines()):
        stripped = raw_line.strip()
        if not stripped:
            lines.append(("", False))
            continue

        is_heading = idx <= 1 or (
            stripped.isupper() and len(stripped) <= 45 and not stripped.startswith("-")
        )
        width = MAX_CHARS_HEADER if is_heading else MAX_CHARS_BODY
        wrapped = textwrap.wrap(
            stripped,
            width=width,
            break_long_words=False,
            break_on_hyphens=False,
        )
        if not wrapped:
            lines.append(("", False))
            continue
        for sub_line in wrapped:
            lines.append((sub_line, is_heading))
    return lines


def _paginate(lines: list[tuple[str, bool]]) -> list[list[tuple[str, bool, int]]]:
    """Split lines into PDF pages with Y coordinates."""
    pages: list[list[tuple[str, bool, int]]] = []
    current_page: list[tuple[str, bool, int]] = []
    y = MARGIN_TOP

    for text, is_heading in lines:
        step = 18 if is_heading else LINE_HEIGHT
        if y - step < MARGIN_BOTTOM and current_page:
            pages.append(current_page)
            current_page = []
            y = MARGIN_TOP
        current_page.append((text, is_heading, y))
        y -= step

    if current_page:
        pages.append(current_page)
    return pages or [[("", False, MARGIN_TOP)]]


def _build_page_stream(page_lines: list[tuple[str, bool, int]]) -> bytes:
    """Create a PDF content stream for one page."""
    cmds: list[bytes] = []
    for text, is_heading, y in page_lines:
        if not text:
            continue
        font = b"/F2" if is_heading else b"/F1"
        size = 12 if is_heading else 10
        escaped = _escape_pdf_text(text)
        cmds.append(
            b"BT "
            + font
            + f" {size} Tf 1 0 0 1 {MARGIN_LEFT} {y} Tm (".encode("ascii")
            + escaped
            + b") Tj ET"
        )
    return b"\n".join(cmds)


def build_pdf_bytes(raw_text: str) -> bytes:
    """Generate a valid single- or multi-page PDF 1.4 document from plain text."""
    lines = _layout_lines(raw_text)
    pages = _paginate(lines)

    # Object numbering:
    # 1: Catalog
    # 2: Pages
    # 3: Font Regular (Helvetica / WinAnsiEncoding)
    # 4: Font Bold (Helvetica-Bold / WinAnsiEncoding)
    # 5..: Page + Content pairs
    objects: list[bytes] = []

    page_obj_ids: list[int] = []
    next_id = 5
    page_entries: list[tuple[int, int, bytes]] = []
    for page in pages:
        page_id = next_id
        content_id = next_id + 1
        next_id += 2
        page_obj_ids.append(page_id)
        stream = _build_page_stream(page)
        page_entries.append((page_id, content_id, stream))

    kids_str = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    objects.append(
        f"2 0 obj\n<< /Type /Pages /Kids [ {kids_str} ] /Count {len(page_obj_ids)} >>\nendobj\n".encode(
            "ascii"
        )
    )
    objects.append(
        b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n"
    )
    objects.append(
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n"
    )

    for page_id, content_id, stream in page_entries:
        page_obj = (
            f"{page_id} 0 obj\n"
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_WIDTH} {PAGE_HEIGHT}] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
            f"/Contents {content_id} 0 R >>\n"
            f"endobj\n"
        ).encode("ascii")
        content_obj = (
            f"{content_id} 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("ascii")
            + stream
            + b"\nendstream\nendobj\n"
        )
        objects.append(page_obj)
        objects.append(content_obj)

    buffer = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: list[int] = [0]
    for obj in objects:
        offsets.append(len(buffer))
        buffer.extend(obj)

    xref_pos = len(buffer)
    total_objs = len(objects) + 1
    buffer.extend(f"xref\n0 {total_objs}\n".encode("ascii"))
    buffer.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        buffer.extend(f"{offset:010d} 00000 n \n".encode("ascii"))

    buffer.extend(
        (
            f"trailer\n<< /Size {total_objs} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(buffer)


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    txt_files = sorted(base_dir.glob("*.txt"))
    if not txt_files:
        print("No .txt CVs found in", base_dir)
        return

    for txt_path in txt_files:
        pdf_path = txt_path.with_suffix(".pdf")
        raw_text = txt_path.read_text(encoding="utf-8")
        pdf_bytes = build_pdf_bytes(raw_text)
        pdf_path.write_bytes(pdf_bytes)
        print(f"Generated {pdf_path.name} ({len(pdf_bytes)} bytes)")


if __name__ == "__main__":
    main()
