"""Multi-format document text, metadata, and hidden-data extractor."""

from dataclasses import dataclass, field
from pathlib import Path
import xml.etree.ElementTree as ET
import zipfile

from docx import Document as DocxDocument
import openpyxl
from PIL import ExifTags, Image
from pptx import Presentation
from pypdf import PdfReader

from app.core.exceptions import ProcessingError


@dataclass
class TextSegment:
    text: str
    location: str


@dataclass
class MetadataItem:
    key: str
    value: str
    location: str
    severity: str
    remediation: str


@dataclass
class HiddenDataItem:
    entity_type: str
    value: str
    location: str
    severity: str
    remediation: str


@dataclass
class ParsedDocument:
    text_segments: list[TextSegment] = field(default_factory=list)
    metadata_items: list[MetadataItem] = field(default_factory=list)
    hidden_items: list[HiddenDataItem] = field(default_factory=list)


_METADATA_SENSITIVITY: dict[str, tuple[str, str]] = {
    "author": ("medium", "Strip author identity from document properties before sharing."),
    "creator": ("medium", "Remove creator/software identifiers from document metadata."),
    "producer": ("low", "Remove PDF producer metadata to avoid toolchain fingerprinting."),
    "last_modified_by": ("medium", "Remove last-modified-by user identity from properties."),
    "company": ("medium", "Remove organization/company metadata fields."),
    "comments": ("medium", "Review and strip document property comments."),
    "subject": ("low", "Remove internal subject metadata if unintended."),
    "keywords": ("low", "Remove internal keyword tags from document properties."),
    "title": ("low", "Verify document title metadata does not leak internal project names."),
    "artist": ("medium", "Strip artist/owner EXIF tag from image."),
    "copyright": ("low", "Strip copyright EXIF tag if anonymity is required."),
    "make": ("medium", "Remove camera manufacturer EXIF metadata."),
    "model": ("medium", "Remove camera device model EXIF metadata."),
    "software": ("low", "Remove editing software metadata from file headers."),
    "datetimeoriginal": ("medium", "Strip capture timestamp EXIF metadata."),
    "usercomment": ("medium", "Remove embedded EXIF user comments."),
}


def _classify_metadata(key: str) -> tuple[str, str]:
    normalized = key.lower().lstrip("/").replace("_", "").replace(" ", "")
    for candidate, info in _METADATA_SENSITIVITY.items():
        if candidate.replace("_", "") in normalized:
            return info
    return ("low", f"Remove non-essential metadata field '{key}' before external distribution.")


class DocumentParser:
    """Extracts text content, metadata, and hidden artifacts from supported file formats."""

    def parse(self, file_path: Path, file_type: str) -> ParsedDocument:
        if not file_path.exists():
            raise ProcessingError(f"Stored file '{file_path.name}' could not be found on disk.")

        try:
            if file_type == "pdf":
                return self._parse_pdf(file_path)
            if file_type == "docx":
                return self._parse_docx(file_path)
            if file_type == "xlsx":
                return self._parse_xlsx(file_path)
            if file_type == "pptx":
                return self._parse_pptx(file_path)
            if file_type in {"jpg", "png"}:
                return self._parse_image(file_path)
        except ProcessingError:
            raise
        except Exception as exc:
            raise ProcessingError(
                f"Failed to parse {file_type.upper()} document: {exc}",
                details={"file_type": file_type},
            ) from exc

        raise ProcessingError(f"Unsupported file type '{file_type}' for parsing.")

    def _parse_pdf(self, file_path: Path) -> ParsedDocument:
        parsed = ParsedDocument()
        reader = PdfReader(str(file_path))

        for idx, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if text:
                parsed.text_segments.append(TextSegment(text=text, location=f"page:{idx}"))

            annots = page.get("/Annots")
            if annots:
                annot_list = annots.get_object() if hasattr(annots, "get_object") else annots
                if isinstance(annot_list, list):
                    for a_idx, annot_ref in enumerate(annot_list, start=1):
                        annot = annot_ref.get_object() if hasattr(annot_ref, "get_object") else annot_ref
                        contents = annot.get("/Contents") if hasattr(annot, "get") else None
                        if contents:
                            parsed.hidden_items.append(
                                HiddenDataItem(
                                    entity_type="PDF_ANNOTATION",
                                    value=str(contents),
                                    location=f"page:{idx}:annotation:{a_idx}",
                                    severity="medium",
                                    remediation="Flatten or remove PDF annotations and review comments.",
                                )
                            )

        if reader.metadata:
            for raw_key, raw_val in reader.metadata.items():
                if raw_val is None or str(raw_val).strip() == "":
                    continue
                key = str(raw_key).lstrip("/")
                severity, remediation = _classify_metadata(key)
                parsed.metadata_items.append(
                    MetadataItem(
                        key=key,
                        value=str(raw_val),
                        location=f"metadata:{key}",
                        severity=severity,
                        remediation=remediation,
                    )
                )

        root = reader.trailer.get("/Root", {})
        if hasattr(root, "get_object"):
            root = root.get_object()
        if hasattr(root, "get") and "/Names" in root:
            names = root["/Names"].get_object() if hasattr(root["/Names"], "get_object") else root["/Names"]
            if hasattr(names, "get") and "/EmbeddedFiles" in names:
                parsed.hidden_items.append(
                    HiddenDataItem(
                        entity_type="PDF_EMBEDDED_FILES",
                        value="Document contains embedded file attachments",
                        location="pdf:root:/Names/EmbeddedFiles",
                        severity="high",
                        remediation="Inspect and strip embedded files from the PDF before sharing.",
                    )
                )
        if hasattr(root, "get") and ("/OpenAction" in root or "/AA" in root):
            parsed.hidden_items.append(
                HiddenDataItem(
                    entity_type="PDF_ACTIVE_ACTION",
                    value="Document contains OpenAction or Additional Actions",
                    location="pdf:root:actions",
                    severity="medium",
                    remediation="Remove automatic document actions and embedded scripts.",
                )
            )

        return parsed

    def _parse_docx(self, file_path: Path) -> ParsedDocument:
        parsed = ParsedDocument()
        doc = DocxDocument(str(file_path))

        for idx, para in enumerate(doc.paragraphs, start=1):
            text = para.text.strip()
            if text:
                parsed.text_segments.append(TextSegment(text=text, location=f"paragraph:{idx}"))

        for t_idx, table in enumerate(doc.tables, start=1):
            for r_idx, row in enumerate(table.rows, start=1):
                for c_idx, cell in enumerate(row.cells, start=1):
                    text = cell.text.strip()
                    if text:
                        parsed.text_segments.append(
                            TextSegment(
                                text=text,
                                location=f"table:{t_idx}:row:{r_idx}:col:{c_idx}",
                            )
                        )

        for s_idx, section in enumerate(doc.sections, start=1):
            for para in section.header.paragraphs:
                if para.text.strip():
                    parsed.text_segments.append(
                        TextSegment(text=para.text.strip(), location=f"section:{s_idx}:header")
                    )
            for para in section.footer.paragraphs:
                if para.text.strip():
                    parsed.text_segments.append(
                        TextSegment(text=para.text.strip(), location=f"section:{s_idx}:footer")
                    )

        props = doc.core_properties
        prop_fields = {
            "author": props.author,
            "last_modified_by": props.last_modified_by,
            "title": props.title,
            "subject": props.subject,
            "keywords": props.keywords,
            "comments": props.comments,
            "category": props.category,
        }
        for key, val in prop_fields.items():
            if val and str(val).strip():
                severity, remediation = _classify_metadata(key)
                parsed.metadata_items.append(
                    MetadataItem(
                        key=key,
                        value=str(val),
                        location=f"metadata:{key}",
                        severity=severity,
                        remediation=remediation,
                    )
                )

        # Inspect XML internals for hidden comments and tracked changes
        with zipfile.ZipFile(file_path, "r") as zf:
            names = set(zf.namelist())
            if "word/comments.xml" in names:
                xml_bytes = zf.read("word/comments.xml")
                root = ET.fromstring(xml_bytes)
                for idx, elem in enumerate(root.iter(), start=1):
                    if elem.tag.endswith("}comment"):
                        comment_text = "".join(elem.itertext()).strip()
                        if comment_text:
                            parsed.hidden_items.append(
                                HiddenDataItem(
                                    entity_type="DOCX_COMMENT",
                                    value=comment_text,
                                    location=f"docx:comments:{idx}",
                                    severity="medium",
                                    remediation="Resolve and delete all review comments before exporting.",
                                )
                            )
            if "word/document.xml" in names:
                doc_xml = ET.fromstring(zf.read("word/document.xml"))
                for elem in doc_xml.iter():
                    if elem.tag.endswith("}delText"):
                        deleted_text = "".join(elem.itertext()).strip()
                        if deleted_text:
                            parsed.hidden_items.append(
                                HiddenDataItem(
                                    entity_type="DOCX_TRACKED_DELETION",
                                    value=deleted_text,
                                    location="docx:revisions:deleted_text",
                                    severity="high",
                                    remediation="Accept or reject all tracked changes so deleted text is purged.",
                                )
                            )

        return parsed

    def _parse_xlsx(self, file_path: Path) -> ParsedDocument:
        parsed = ParsedDocument()
        wb = openpyxl.load_workbook(str(file_path), data_only=False)

        props = wb.properties
        prop_fields = {
            "creator": props.creator,
            "last_modified_by": props.lastModifiedBy,
            "title": props.title,
            "subject": props.subject,
            "keywords": props.keywords,
            "description": props.description,
        }
        for key, val in prop_fields.items():
            if val and str(val).strip():
                severity, remediation = _classify_metadata(key)
                parsed.metadata_items.append(
                    MetadataItem(
                        key=key,
                        value=str(val),
                        location=f"metadata:{key}",
                        severity=severity,
                        remediation=remediation,
                    )
                )

        for sheet in wb.worksheets:
            is_hidden_sheet = sheet.sheet_state != "visible"
            if is_hidden_sheet:
                parsed.hidden_items.append(
                    HiddenDataItem(
                        entity_type="HIDDEN_WORKSHEET",
                        value=f"Hidden worksheet '{sheet.title}' (state={sheet.sheet_state})",
                        location=f"sheet:{sheet.title}",
                        severity="high",
                        remediation="Remove hidden or veryHidden worksheets prior to external distribution.",
                    )
                )

            for row in sheet.iter_rows():
                for cell in row:
                    if cell.value is not None and str(cell.value).strip():
                        cell_loc = f"sheet:{sheet.title}!{cell.coordinate}"
                        parsed.text_segments.append(
                            TextSegment(text=str(cell.value), location=cell_loc)
                        )
                    if cell.comment and cell.comment.text.strip():
                        parsed.hidden_items.append(
                            HiddenDataItem(
                                entity_type="XLSX_CELL_COMMENT",
                                value=cell.comment.text.strip(),
                                location=f"sheet:{sheet.title}!{cell.coordinate}:comment",
                                severity="medium",
                                remediation="Delete cell comments containing internal notes.",
                            )
                        )

            for row_idx, dim in sheet.row_dimensions.items():
                if dim.hidden:
                    parsed.hidden_items.append(
                        HiddenDataItem(
                            entity_type="HIDDEN_ROW",
                            value=f"Hidden row {row_idx} in worksheet '{sheet.title}'",
                            location=f"sheet:{sheet.title}:row:{row_idx}",
                            severity="medium",
                            remediation="Unhide or delete hidden rows that may contain confidential data.",
                        )
                    )

            for col_letter, dim in sheet.column_dimensions.items():
                if dim.hidden:
                    parsed.hidden_items.append(
                        HiddenDataItem(
                            entity_type="HIDDEN_COLUMN",
                            value=f"Hidden column {col_letter} in worksheet '{sheet.title}'",
                            location=f"sheet:{sheet.title}:col:{col_letter}",
                            severity="medium",
                            remediation="Unhide or delete hidden columns that may contain confidential data.",
                        )
                    )

        wb.close()
        return parsed

    def _parse_pptx(self, file_path: Path) -> ParsedDocument:
        parsed = ParsedDocument()
        prs = Presentation(str(file_path))

        props = prs.core_properties
        prop_fields = {
            "author": props.author,
            "last_modified_by": props.last_modified_by,
            "title": props.title,
            "subject": props.subject,
            "comments": props.comments,
            "keywords": props.keywords,
        }
        for key, val in prop_fields.items():
            if val and str(val).strip():
                severity, remediation = _classify_metadata(key)
                parsed.metadata_items.append(
                    MetadataItem(
                        key=key,
                        value=str(val),
                        location=f"metadata:{key}",
                        severity=severity,
                        remediation=remediation,
                    )
                )

        for idx, slide in enumerate(prs.slides, start=1):
            if slide._element.get("show") == "0":
                parsed.hidden_items.append(
                    HiddenDataItem(
                        entity_type="HIDDEN_SLIDE",
                        value=f"Slide {idx} is marked as hidden",
                        location=f"slide:{idx}",
                        severity="medium",
                        remediation="Delete hidden slides before distributing the presentation.",
                    )
                )

            for shape in slide.shapes:
                if shape.has_text_frame:
                    text = shape.text_frame.text.strip()
                    if text:
                        parsed.text_segments.append(
                            TextSegment(text=text, location=f"slide:{idx}")
                        )
                if shape.has_table:
                    for r_idx, row in enumerate(shape.table.rows, start=1):
                        for c_idx, cell in enumerate(row.cells, start=1):
                            if cell.text.strip():
                                parsed.text_segments.append(
                                    TextSegment(
                                        text=cell.text.strip(),
                                        location=f"slide:{idx}:table:{r_idx}:{c_idx}",
                                    )
                                )

            if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
                notes_text = slide.notes_slide.notes_text_frame.text.strip()
                if notes_text:
                    parsed.hidden_items.append(
                        HiddenDataItem(
                            entity_type="SPEAKER_NOTES",
                            value=notes_text,
                            location=f"slide:{idx}:notes",
                            severity="medium",
                            remediation="Remove presenter speaker notes before sharing slides externally.",
                        )
                    )
                    parsed.text_segments.append(
                        TextSegment(text=notes_text, location=f"slide:{idx}:notes")
                    )

        return parsed

    def _parse_image(self, file_path: Path) -> ParsedDocument:
        parsed = ParsedDocument()
        with Image.open(str(file_path)) as img:
            # Inspect image info dictionary (PNG text chunks, ICC/XMP, comments)
            for key, val in img.info.items():
                if key in {"icc_profile", "dpi", "jfif", "jfif_version", "jfif_unit", "jfif_density"}:
                    continue
                if isinstance(val, (bytes, bytearray)):
                    text_val = val.decode("utf-8", errors="ignore")[:300]
                else:
                    text_val = str(val)
                if text_val.strip():
                    severity, remediation = _classify_metadata(str(key))
                    if "xmp" in str(key).lower():
                        severity = "medium"
                    parsed.metadata_items.append(
                        MetadataItem(
                            key=str(key),
                            value=text_val.strip(),
                            location=f"image:info:{key}",
                            severity=severity,
                            remediation=remediation,
                        )
                    )

            exif = img.getexif()
            if exif:
                for tag_id, val in exif.items():
                    tag_name = str(ExifTags.TAGS.get(tag_id, f"EXIF_{tag_id}"))
                    if tag_name == "GPSInfo" or tag_id == 0x8825:
                        gps_data = exif.get_ifd(0x8825) if hasattr(exif, "get_ifd") else val
                        parsed.metadata_items.append(
                            MetadataItem(
                                key="EXIF_GPS",
                                value=str(gps_data),
                                location="exif:GPSInfo",
                                severity="critical",
                                remediation="Strip EXIF GPS geolocation metadata immediately before publishing image.",
                            )
                        )
                        continue
                    val_str = val.decode("utf-8", errors="ignore") if isinstance(val, bytes) else str(val)
                    if val_str.strip():
                        severity, remediation = _classify_metadata(tag_name)
                        parsed.metadata_items.append(
                            MetadataItem(
                                key=tag_name,
                                value=val_str.strip(),
                                location=f"exif:{tag_name}",
                                severity=severity,
                                remediation=remediation,
                            )
                        )

        return parsed
