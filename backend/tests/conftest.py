"""Pytest fixtures and multi-format test file builders."""

import io
from pathlib import Path
from typing import Generator

from docx import Document as DocxDocument
from fastapi.testclient import TestClient
import openpyxl
from openpyxl.comments import Comment
from PIL import Image, PngImagePlugin
from pptx import Presentation
from pypdf import PdfWriter
from pypdf.generic import (
    ArrayObject,
    DecodedStreamObject,
    DictionaryObject,
    NameObject,
    NumberObject,
    TextStringObject,
)
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app


@pytest.fixture()
def test_settings(tmp_path: Path) -> Settings:
    upload_dir = tmp_path / "uploads"
    sanitized_dir = tmp_path / "sanitized"
    upload_dir.mkdir(parents=True, exist_ok=True)
    sanitized_dir.mkdir(parents=True, exist_ok=True)
    db_path = tmp_path / "test_dataghost.db"

    return Settings(
        ENVIRONMENT="test",
        DATABASE_URL=f"sqlite:///{db_path.as_posix()}",
        UPLOAD_DIR=str(upload_dir),
        SANITIZED_DIR=str(sanitized_dir),
        MAX_FILE_SIZE_MB=1,
    )


@pytest.fixture()
def client(test_settings: Settings) -> Generator[TestClient, None, None]:
    engine = create_engine(
        test_settings.DATABASE_URL,
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    def override_get_settings() -> Settings:
        return test_settings

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = override_get_settings

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def build_pdf_bytes(
    text: str = "Contact alice.smith@example.com for Q4 audit.",
    author: str = "Jane Auditor",
    annotation_text: str | None = "Internal review note: do not distribute",
) -> bytes:
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)

    escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = DecodedStreamObject()
    stream.set_data(f"BT /F1 12 Tf 72 720 Td ({escaped}) Tj ET".encode("latin-1", errors="ignore"))
    stream_ref = writer._add_object(stream)
    page[NameObject("/Contents")] = stream_ref

    font_dict = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    resources = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): writer._add_object(font_dict)})}
    )
    page[NameObject("/Resources")] = resources

    if annotation_text:
        annot = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Annot"),
                NameObject("/Subtype"): NameObject("/Text"),
                NameObject("/Rect"): ArrayObject(
                    [NumberObject(72), NumberObject(680), NumberObject(100), NumberObject(700)]
                ),
                NameObject("/Contents"): TextStringObject(annotation_text),
            }
        )
        page[NameObject("/Annots")] = ArrayObject([writer._add_object(annot)])

    if author:
        writer.add_metadata({"/Author": author, "/Title": "Confidential Audit"})

    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def build_docx_bytes(
    paragraphs: list[str] | None = None,
    author: str = "John Doe",
) -> bytes:
    doc = DocxDocument()
    doc.core_properties.author = author
    doc.core_properties.title = "Internal HR Policy"
    for line in paragraphs or [
        "Employee John Miller can be reached at john.miller@example.com or 415-555-0192.",
        "Backup AWS key: AKIAIOSFODNN7EXAMPLE",
    ]:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def build_xlsx_bytes(
    author: str = "Finance Team",
    include_hidden_sheet: bool = True,
) -> bytes:
    wb = openpyxl.Workbook()
    wb.properties.creator = author
    ws = wb.active
    ws.title = "PublicSummary"
    ws["A1"] = "Contact"
    ws["B1"] = "finance@example.com"
    ws["B1"].comment = Comment("Internal CFO note", "Finance Lead")

    if include_hidden_sheet:
        hidden = wb.create_sheet("HiddenPayroll")
        hidden.sheet_state = "hidden"
        hidden["A1"] = "SSN: 123-45-6789"

    buf = io.BytesIO()
    wb.save(buf)
    wb.close()
    return buf.getvalue()


def build_pptx_bytes(
    author: str = "Exec Presenter",
    speaker_notes: str = "Secret presenter note: contact ceo@example.com",
) -> bytes:
    prs = Presentation()
    prs.core_properties.author = author
    slide = prs.slides.add_slide(prs.slide_layouts[1])
    slide.shapes.title.text = "Quarterly Update"
    slide.placeholders[1].text = "Primary contact: ops@example.com"
    if speaker_notes:
        slide.notes_slide.notes_text_frame.text = speaker_notes

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()


def build_jpg_bytes(include_exif: bool = True) -> bytes:
    img = Image.new("RGB", (64, 64), color=(120, 160, 200))
    buf = io.BytesIO()
    if include_exif:
        exif = Image.Exif()
        exif[0x013B] = "Camera Owner Name"  # Artist
        exif[0x010F] = "TestCamera"  # Make
        img.save(buf, format="JPEG", exif=exif.tobytes())
    else:
        img.save(buf, format="JPEG")
    return buf.getvalue()


def build_png_bytes(author: str = "Designer Bob") -> bytes:
    img = Image.new("RGB", (64, 64), color=(40, 180, 90))
    info = PngImagePlugin.PngInfo()
    if author:
        info.add_text("Author", author)
        info.add_text("Software", "InternalMockupTool v2")
    buf = io.BytesIO()
    img.save(buf, format="PNG", pnginfo=info)
    return buf.getvalue()
