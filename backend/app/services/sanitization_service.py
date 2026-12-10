"""Multi-format document sanitization service."""

from dataclasses import dataclass
from pathlib import Path
import shutil
import xml.etree.ElementTree as ET
import zipfile

from docx import Document as DocxDocument
import openpyxl
from PIL import Image
from pptx import Presentation
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, ContentStream, TextStringObject

from app.core.config import Settings
from app.core.exceptions import ProcessingError
from app.services.privacy_detector import PrivacyDetector


@dataclass
class SanitizationResult:
    sanitized_path: Path
    sanitized_filename: str
    file_size: int
    redactions_applied: int
    metadata_fields_removed: int
    hidden_elements_removed: int


class SanitizationService:
    """Produces sanitized copies of PDF, DOCX, XLSX, PPTX, JPG, and PNG files."""

    def __init__(self, settings: Settings, detector: PrivacyDetector) -> None:
        self.settings = settings
        self.detector = detector
        self.settings.sanitized_path.mkdir(parents=True, exist_ok=True)

    def sanitize_document(
        self,
        document_id: str,
        original_filename: str,
        source_path: Path,
        file_type: str,
        redact_pii: bool = True,
        strip_metadata: bool = True,
        remove_hidden_data: bool = True,
        replacement_token: str = "[REDACTED]",
    ) -> SanitizationResult:
        if not source_path.exists():
            raise ProcessingError(f"Source file for document '{document_id}' was not found.")

        stem = Path(original_filename).stem
        sanitized_filename = f"{stem}_sanitized.{file_type}"
        target_path = self.settings.sanitized_path / f"{document_id}_sanitized.{file_type}"

        try:
            if file_type == "pdf":
                redactions, meta_removed, hidden_removed = self._sanitize_pdf(
                    source_path,
                    target_path,
                    redact_pii,
                    strip_metadata,
                    remove_hidden_data,
                    replacement_token,
                )
            elif file_type == "docx":
                redactions, meta_removed, hidden_removed = self._sanitize_docx(
                    source_path,
                    target_path,
                    redact_pii,
                    strip_metadata,
                    remove_hidden_data,
                    replacement_token,
                )
            elif file_type == "xlsx":
                redactions, meta_removed, hidden_removed = self._sanitize_xlsx(
                    source_path,
                    target_path,
                    redact_pii,
                    strip_metadata,
                    remove_hidden_data,
                    replacement_token,
                )
            elif file_type == "pptx":
                redactions, meta_removed, hidden_removed = self._sanitize_pptx(
                    source_path,
                    target_path,
                    redact_pii,
                    strip_metadata,
                    remove_hidden_data,
                    replacement_token,
                )
            elif file_type in {"jpg", "png"}:
                redactions, meta_removed, hidden_removed = self._sanitize_image(
                    source_path, target_path, file_type, strip_metadata
                )
            else:
                raise ProcessingError(f"Unsupported file type '{file_type}' for sanitization.")
        except ProcessingError:
            raise
        except Exception as exc:
            raise ProcessingError(
                f"Failed to sanitize {file_type.upper()} document: {exc}",
                details={"document_id": document_id, "file_type": file_type},
            ) from exc

        return SanitizationResult(
            sanitized_path=target_path,
            sanitized_filename=sanitized_filename,
            file_size=target_path.stat().st_size,
            redactions_applied=redactions,
            metadata_fields_removed=meta_removed,
            hidden_elements_removed=hidden_removed,
        )

    def _sanitize_pdf(
        self,
        source_path: Path,
        target_path: Path,
        redact_pii: bool,
        strip_metadata: bool,
        remove_hidden_data: bool,
        replacement_token: str,
    ) -> tuple[int, int, int]:
        reader = PdfReader(str(source_path))
        writer = PdfWriter()

        redactions = 0
        meta_removed = 0
        hidden_removed = 0

        if reader.metadata and strip_metadata:
            meta_removed = sum(1 for v in reader.metadata.values() if v is not None and str(v).strip())

        for page in reader.pages:
            if remove_hidden_data and "/Annots" in page:
                annots = page.get("/Annots")
                annot_list = annots.get_object() if hasattr(annots, "get_object") else annots
                if isinstance(annot_list, list):
                    hidden_removed += len(annot_list)
                del page["/Annots"]
            writer_page = writer.add_page(page)
            if redact_pii:
                redactions += self._redact_pdf_page_contents(
                    writer_page, writer, replacement_token
                )

        if remove_hidden_data:
            for attr in ("/OpenAction", "/AA"):
                if attr in writer._root_object:
                    del writer._root_object[attr]
                    hidden_removed += 1
            if "/Names" in writer._root_object:
                names = writer._root_object["/Names"]
                if hasattr(names, "get_object"):
                    names = names.get_object()
                if hasattr(names, "__contains__") and "/EmbeddedFiles" in names:
                    del names["/EmbeddedFiles"]
                    hidden_removed += 1

        if strip_metadata:
            if hasattr(writer, "_info_obj"):
                writer._info_obj = None
            else:
                writer.add_metadata({"/Producer": ""})
        elif reader.metadata:
            writer.add_metadata({str(k): str(v) for k, v in reader.metadata.items() if v is not None})

        with open(target_path, "wb") as out_f:
            writer.write(out_f)

        return redactions, meta_removed, hidden_removed

    def _redact_pdf_page_contents(
        self,
        page,
        writer: PdfWriter,
        replacement_token: str,
    ) -> int:
        contents = page.get_contents()
        if contents is None:
            return 0

        redactions = 0
        try:
            stream = ContentStream(contents, writer)
            new_ops = []
            changed = False

            for operands, operator in stream.operations:
                if operator in (b"Tj", b"'", b'"') and operands:
                    first = operands[0]
                    if isinstance(first, str):
                        new_text, count = self.detector.anonymize_text(
                            str(first), replacement_token
                        )
                        if count > 0:
                            operands = [TextStringObject(new_text), *operands[1:]]
                            redactions += count
                            changed = True
                elif operator == b"TJ" and operands and isinstance(operands[0], list):
                    text_parts = [str(item) for item in operands[0] if isinstance(item, str)]
                    joined = "".join(text_parts)
                    if joined.strip():
                        new_text, count = self.detector.anonymize_text(
                            joined, replacement_token
                        )
                        if count > 0:
                            operands = [ArrayObject([TextStringObject(new_text)])]
                            redactions += count
                            changed = True
                new_ops.append((operands, operator))

            if changed:
                stream.operations = new_ops
                page.replace_contents(stream)
        except Exception:
            return 0

        return redactions

    def _sanitize_docx(
        self,
        source_path: Path,
        target_path: Path,
        redact_pii: bool,
        strip_metadata: bool,
        remove_hidden_data: bool,
        replacement_token: str,
    ) -> tuple[int, int, int]:
        doc = DocxDocument(str(source_path))
        redactions = 0
        meta_removed = 0
        hidden_removed = 0

        if redact_pii:
            for para in doc.paragraphs:
                if para.text.strip():
                    new_text, count = self.detector.anonymize_text(para.text, replacement_token)
                    if count > 0:
                        para.text = new_text
                        redactions += count

            for table in doc.tables:
                for row in table.rows:
                    for cell in row.cells:
                        if cell.text.strip():
                            new_text, count = self.detector.anonymize_text(
                                cell.text, replacement_token
                            )
                            if count > 0:
                                cell.text = new_text
                                redactions += count

            for section in doc.sections:
                for para in list(section.header.paragraphs) + list(section.footer.paragraphs):
                    if para.text.strip():
                        new_text, count = self.detector.anonymize_text(
                            para.text, replacement_token
                        )
                        if count > 0:
                            para.text = new_text
                            redactions += count

        if strip_metadata:
            props = doc.core_properties
            for attr in ("author", "last_modified_by", "title", "subject", "keywords", "comments", "category"):
                val = getattr(props, attr, None)
                if val and str(val).strip():
                    meta_removed += 1
                    setattr(props, attr, "")

        temp_path = target_path.with_suffix(".tmp.docx")
        doc.save(str(temp_path))

        if remove_hidden_data:
            with zipfile.ZipFile(temp_path, "r") as zin, zipfile.ZipFile(
                target_path, "w", zipfile.ZIP_DEFLATED
            ) as zout:
                for item in zin.infolist():
                    data = zin.read(item.filename)
                    if item.filename == "word/comments.xml":
                        hidden_removed += 1
                        continue
                    if item.filename == "word/document.xml":
                        root = ET.fromstring(data)
                        removed_here = self._strip_docx_revisions(root)
                        hidden_removed += removed_here
                        data = ET.tostring(root, encoding="utf-8", xml_declaration=True)
                    zout.writestr(item, data)
            temp_path.unlink(missing_ok=True)
        else:
            shutil.move(str(temp_path), str(target_path))

        return redactions, meta_removed, hidden_removed

    @staticmethod
    def _strip_docx_revisions(root: ET.Element) -> int:
        removed = 0
        for parent in root.iter():
            to_remove = [child for child in list(parent) if child.tag.endswith("}del")]
            for child in to_remove:
                parent.remove(child)
                removed += 1
        return removed

    def _sanitize_xlsx(
        self,
        source_path: Path,
        target_path: Path,
        redact_pii: bool,
        strip_metadata: bool,
        remove_hidden_data: bool,
        replacement_token: str,
    ) -> tuple[int, int, int]:
        wb = openpyxl.load_workbook(str(source_path))
        redactions = 0
        meta_removed = 0
        hidden_removed = 0

        if strip_metadata:
            props = wb.properties
            for attr in ("creator", "lastModifiedBy", "title", "subject", "keywords", "description"):
                val = getattr(props, attr, None)
                if val and str(val).strip():
                    meta_removed += 1
                    setattr(props, attr, "")

        if remove_hidden_data:
            hidden_sheets = [s for s in wb.worksheets if s.sheet_state != "visible"]
            # Ensure at least one visible worksheet remains in workbook
            visible_count = len(wb.worksheets) - len(hidden_sheets)
            for sheet in hidden_sheets:
                if visible_count > 0:
                    wb.remove(sheet)
                    hidden_removed += 1
                else:
                    sheet.sheet_state = "visible"
                    hidden_removed += 1

        for sheet in wb.worksheets:
            for row in sheet.iter_rows():
                for cell in row:
                    if remove_hidden_data and cell.comment is not None:
                        cell.comment = None
                        hidden_removed += 1
                    if redact_pii and isinstance(cell.value, str) and cell.value.strip():
                        new_val, count = self.detector.anonymize_text(
                            cell.value, replacement_token
                        )
                        if count > 0:
                            cell.value = new_val
                            redactions += count

            if remove_hidden_data:
                for dim in sheet.row_dimensions.values():
                    if dim.hidden:
                        dim.hidden = False
                        hidden_removed += 1
                for dim in sheet.column_dimensions.values():
                    if dim.hidden:
                        dim.hidden = False
                        hidden_removed += 1

        wb.save(str(target_path))
        wb.close()
        return redactions, meta_removed, hidden_removed

    def _sanitize_pptx(
        self,
        source_path: Path,
        target_path: Path,
        redact_pii: bool,
        strip_metadata: bool,
        remove_hidden_data: bool,
        replacement_token: str,
    ) -> tuple[int, int, int]:
        prs = Presentation(str(source_path))
        redactions = 0
        meta_removed = 0
        hidden_removed = 0

        if strip_metadata:
            props = prs.core_properties
            for attr in ("author", "last_modified_by", "title", "subject", "comments", "keywords"):
                val = getattr(props, attr, None)
                if val and str(val).strip():
                    meta_removed += 1
                    setattr(props, attr, "")

        for slide in prs.slides:
            if remove_hidden_data and slide._element.get("show") == "0":
                slide._element.set("show", "1")
                hidden_removed += 1

            if redact_pii:
                for shape in slide.shapes:
                    if shape.has_text_frame:
                        for para in shape.text_frame.paragraphs:
                            if para.text.strip():
                                new_text, count = self.detector.anonymize_text(
                                    para.text, replacement_token
                                )
                                if count > 0:
                                    para.text = new_text
                                    redactions += count
                    if shape.has_table:
                        for row in shape.table.rows:
                            for cell in row.cells:
                                if cell.text.strip():
                                    new_text, count = self.detector.anonymize_text(
                                        cell.text, replacement_token
                                    )
                                    if count > 0:
                                        cell.text = new_text
                                        redactions += count

            if remove_hidden_data and slide.has_notes_slide and slide.notes_slide.notes_text_frame:
                if slide.notes_slide.notes_text_frame.text.strip():
                    slide.notes_slide.notes_text_frame.text = ""
                    hidden_removed += 1

        prs.save(str(target_path))
        return redactions, meta_removed, hidden_removed

    def _sanitize_image(
        self,
        source_path: Path,
        target_path: Path,
        file_type: str,
        strip_metadata: bool,
    ) -> tuple[int, int, int]:
        meta_removed = 0
        with Image.open(str(source_path)) as img:
            exif = img.getexif()
            if strip_metadata:
                ignored_keys = {"icc_profile", "dpi", "jfif", "jfif_version", "jfif_unit", "jfif_density"}
                meta_removed += sum(1 for k in img.info if k not in ignored_keys)
                if exif:
                    meta_removed += len(exif)

                clean_img = Image.new(img.mode, img.size)
                clean_img.paste(img)
                save_format = "JPEG" if file_type == "jpg" else "PNG"
                if save_format == "JPEG" and clean_img.mode not in {"RGB", "L"}:
                    clean_img = clean_img.convert("RGB")
                clean_img.save(str(target_path), format=save_format)
            else:
                img.save(str(target_path))

        return 0, meta_removed, 0
