from __future__ import annotations

import csv
import io
import math
import re
import unicodedata
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from pathlib import PurePath
from zipfile import BadZipFile, ZipFile
from markdown_it import MarkdownIt

from openpyxl import Workbook, load_workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

MAX_UPLOAD = 5 * 1024 * 1024
MAX_MARKDOWN = 256 * 1024
MAX_EXPANDED_XLSX = 48 * 1024 * 1024
MAX_CLEANED = 12 * 1024 * 1024
MAX_ROWS = 25_000
MAX_COLUMNS = 100
MAX_CELLS = 300_000
MAX_SHEETS = 6
MAX_CELL_CHARS = 16_000
CONTROL = re.compile(r"[\x00-\x08\x0b-\x0c\x0e-\x1f]")
NUMBER = re.compile(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\Z")
LEADING_ZERO = re.compile(r"[+-]?0\d")
EXCEL_ERROR = object()
IDENTIFIER = re.compile(r"(?:^|[\s_-])(?:id|sku|code|zip|postal|phone|رقم|رمز)(?:$|[\s_-])", re.I)


class DatasetError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class Budget:
    rows: int = 0
    cells: int = 0

    def consume(self, width: int):
        self.rows += 1
        self.cells += width
        if self.rows > MAX_ROWS + MAX_SHEETS or width > MAX_COLUMNS or self.cells > MAX_CELLS:
            raise DatasetError("DATASET_LIMIT")


@dataclass
class Sheet:
    name: str
    headers: list[str]
    rows: list[tuple]
    original_rows: int
    blank_rows: int
    duplicate_rows: int
    normalized_cells: int
    renamed_headers: int


def normalize(value):
    if value is EXCEL_ERROR:
        return None
    if isinstance(value, str):
        if len(value) > MAX_CELL_CHARS:
            raise DatasetError("DATASET_LIMIT")
        return CONTROL.sub("", value).strip() or None
    if isinstance(value, float) and not math.isfinite(value):
        return None
    return value


def unique_headers(raw: tuple, width: int):
    used = set()
    headers = []
    changed = 0
    for index in range(width):
        source = raw[index] if index < len(raw) else None
        normalized = normalize(source)
        base = str(normalized) if normalized is not None else f"Column {index + 1}"
        if len(base) > 120:
            base = base[:120]
        name = base
        suffix = 2
        while name.casefold() in used:
            name = f"{base} ({suffix})"
            suffix += 1
        used.add(name.casefold())
        headers.append(name)
        changed += name != source
    return headers, changed


def clean_sheet(name: str, source, budget: Budget, *, keep_width: bool = False):
    header = None
    rows = []
    normalized_cells = 0
    width = 0
    original_rows = 0
    blank_rows = 0
    for values in source:
        values = tuple(values)
        budget.consume(len(values))
        cleaned = tuple(normalize(value) for value in values)
        last_value = next((i for i in range(len(cleaned) - 1, -1, -1) if cleaned[i] is not None), -1)
        if header is None:
            if last_value < 0:
                continue
            header = values if keep_width else values[:last_value + 1]
            width = len(header)
            continue
        original_rows += 1
        normalized_cells += sum(left != right for left, right in zip(values, cleaned))
        if last_value < 0:
            blank_rows += 1
            continue
        width = max(width, len(values) if keep_width else last_value + 1)
        rows.append(cleaned[:last_value + 1])

    if header is None:
        return None
    if len(rows) * width > MAX_CELLS:
        raise DatasetError("DATASET_LIMIT")
    names, renamed = unique_headers(header, width)
    cleaned_rows = []
    seen = set()
    for row in rows:
        row += (None,) * (width - len(row))
        key = tuple((type(value), value) for value in row)
        if key not in seen:
            seen.add(key)
            cleaned_rows.append(row)
    return Sheet(name, names, cleaned_rows, original_rows, blank_rows, len(rows) - len(cleaned_rows), normalized_cells, renamed)


def read_csv(raw: bytes, budget: Budget):
    encoding = "utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig"
    text = raw.decode(encoding)
    if "\x00" in text:
        raise DatasetError("DATASET_INVALID")
    try:
        dialect = csv.Sniffer().sniff(text[:8192], delimiters=",;\t")
        delimiter = dialect.delimiter
    except csv.Error:
        def header_width(delimiter):
            try:
                rows = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, strict=True)
                return len(next((row for row in rows if any(value.strip() for value in row)), []))
            except csv.Error:
                return 0
        delimiter = max(",;\t", key=header_width)
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, strict=True)
    sheet = clean_sheet("CSV", reader, budget, keep_width=True)
    return [sheet] if sheet else []


def read_excel(raw: bytes, budget: Budget):
    with ZipFile(io.BytesIO(raw)) as archive:
        entries = archive.infolist()
        if len(entries) > 512 or sum(entry.file_size for entry in entries) > MAX_EXPANDED_XLSX:
            raise DatasetError("DATASET_LIMIT")
        if any(entry.flag_bits & 1 or ".." in PurePath(entry.filename).parts for entry in entries):
            raise DatasetError("DATASET_INVALID")
    workbook = load_workbook(io.BytesIO(raw), read_only=True, data_only=True, keep_links=False)
    try:
        if len(workbook.worksheets) > MAX_SHEETS:
            raise DatasetError("DATASET_LIMIT")
        sheets = []
        for page in workbook.worksheets:
            page.reset_dimensions()
            rows = ((EXCEL_ERROR if cell.data_type == "e" else cell.value for cell in row)
                    for row in page.iter_rows())
            sheet = clean_sheet(page.title, rows, budget)
            if sheet:
                sheets.append(sheet)
        return sheets
    finally:
        workbook.close()


def markdown_source(raw: bytes):
    if len(raw) > MAX_MARKDOWN:
        raise DatasetError("DATASET_LIMIT")
    source = raw.decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")
    if not source.strip():
        raise DatasetError("DATASET_EMPTY")
    if CONTROL.search(source) or source.count("\n") >= MAX_ROWS:
        raise DatasetError("DATASET_INVALID")
    return source


def read_markdown(raw: bytes, budget: Budget):
    tokens = MarkdownIt("commonmark", {"html": False, "maxNesting": 20}).enable("table").parse(markdown_source(raw))
    sheets = []
    rows = None
    row = None
    for token in tokens:
        if token.type == "table_open":
            rows = []
        elif rows is not None:
            if token.type == "table_close":
                if len(sheets) >= MAX_SHEETS:
                    raise DatasetError("DATASET_LIMIT")
                sheet = clean_sheet(f"Table {len(sheets) + 1}", rows, budget, keep_width=True)
                if sheet:
                    sheets.append(sheet)
                rows = row = None
            elif token.type == "tr_open":
                row = []
            elif token.type == "tr_close":
                rows.append(row)
                row = None
            elif token.type == "inline" and row is not None:
                row.append("".join(child.content for child in (token.children or [])
                                   if child.type in ("text", "code_inline", "image")))
    return sheets


def load_dataset(raw: bytes, file_format: str):
    if len(raw) > MAX_UPLOAD:
        raise DatasetError("DATASET_LIMIT")
    try:
        budget = Budget()
        readers = {"csv": read_csv, "xlsx": read_excel, "md": read_markdown}
        sheets = readers[file_format](raw, budget)
    except (BadZipFile, csv.Error, UnicodeError, KeyError, IndexError, ValueError, OSError) as error:
        raise DatasetError("DATASET_INVALID") from error
    if not sheets and file_format != "md":
        raise DatasetError("DATASET_EMPTY")
    if sum(len(sheet.rows) * len(sheet.headers) for sheet in sheets) > MAX_CELLS:
        raise DatasetError("DATASET_LIMIT")
    return sheets


def csv_safe(value):
    if isinstance(value, str):
        candidate = unicodedata.normalize("NFKC", value).lstrip()
        if (candidate[:1] in ("=", "@", "+", "-") and not NUMBER.fullmatch(candidate)
                or value[:1] in ("\t", "\r", "\n")):
            return "'" + value
    return value


def export_dataset(sheets: list[Sheet], file_format: str):
    secured = 0
    if file_format == "csv":
        sheet = sheets[0]
        stream = io.StringIO(newline="")
        writer = csv.writer(stream)
        for row in [sheet.headers, *sheet.rows]:
            sanitized = [csv_safe(value) for value in row]
            secured += sum(value != safe for value, safe in zip(row, sanitized))
            writer.writerow(sanitized)
        output = stream.getvalue().encode("utf-8-sig")
    else:
        workbook = Workbook(write_only=True)
        for sheet in sheets:
            page = workbook.create_sheet(sheet.name)
            page.freeze_panes = "A2"
            page.auto_filter.ref = f"A1:{get_column_letter(len(sheet.headers))}{len(sheet.rows) + 1}"
            for index, title in enumerate(sheet.headers, 1):
                page.column_dimensions[get_column_letter(index)].width = min(42, max(14, len(title) + 4))
            headers = []
            for title in sheet.headers:
                cell = WriteOnlyCell(page, title)
                cell.data_type = "s"
                cell.font = Font(bold=True, color="FFFFFF")
                cell.fill = PatternFill("solid", fgColor="3936B5")
                headers.append(cell)
            page.append(headers)
            for row in sheet.rows:
                cells = []
                for value in row:
                    if isinstance(value, str):
                        cell = WriteOnlyCell(page, value)
                        cell.data_type = "s"
                        cells.append(cell)
                    else:
                        cells.append(value)
                page.append(cells)
        stream = io.BytesIO()
        workbook.save(stream)
        output = stream.getvalue()
    if len(output) > MAX_CLEANED:
        raise DatasetError("DATASET_LIMIT")
    return output, secured


def json_cell(value):
    if isinstance(value, (date, datetime, time)):
        return value.isoformat()
    if isinstance(value, timedelta):
        return str(value)
    if isinstance(value, int) and not isinstance(value, bool) and abs(value) > (2 ** 53) - 1:
        return str(value)
    if isinstance(value, str) and len(value) > 250:
        return value[:249] + "…"
    return value
