import base64
import csv
import json
import logging
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import BoundedSemaphore
from xml.etree.ElementTree import ParseError

from defusedxml.common import DefusedXmlException
from openpyxl.utils.exceptions import InvalidFileException

from charts import analyze_sheet
from dataset import DatasetError, MAX_UPLOAD, export_dataset, load_dataset, markdown_source
from query import execute_query

work_slot = BoundedSemaphore(1)


class Worker(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def log_message(self, format, *args):
        pass

    def send_json(self, status, body):
        payload = json.dumps(body, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        try:
            self.wfile.write(payload)
        except OSError:
            pass

    def do_GET(self):
        if self.path == "/health":
            self.send_json(200, {"status": "ok"})
        else:
            self.send_json(404, {"code": "NOT_FOUND"})

    def do_POST(self):
        if self.path not in ("/analyze/csv", "/analyze/xlsx", "/analyze/md", "/query"):
            self.send_json(404, {"code": "NOT_FOUND"})
            return
        raw_length = self.headers.get("Content-Length", "")
        if not raw_length.isascii() or not raw_length.isdecimal() or len(raw_length) > 10:
            self.send_json(400, {"code": "DATASET_INVALID"})
            return
        length = int(raw_length)
        limit = MAX_UPLOAD * 4 // 3 + 8192 if self.path == "/query" else MAX_UPLOAD
        if length > limit:
            self.send_json(413, {"code": "DATASET_LIMIT"})
            return
        if not length:
            self.send_json(400, {"code": "DATASET_EMPTY"})
            return
        if not work_slot.acquire(blocking=False):
            self.send_json(429, {"code": "DATASET_BUSY"})
            return
        try:
            raw = self.rfile.read(length)
            if len(raw) != length:
                raise DatasetError("DATASET_INVALID")
            if self.path == "/query":
                self.send_json(200, execute_query(json.loads(raw)))
                return
            file_format = self.path.rsplit("/", 1)[-1]
            sheets = load_dataset(raw, file_format)
            report = {}
            if file_format == "md":
                source = markdown_source(raw)
                cleaned, secured = source.encode("utf-8"), 0
                report["document"] = {"preview": source[:16000], "truncated": len(source) > 16000,
                                      "lines": len(source.splitlines())}
            else:
                cleaned, secured = export_dataset(sheets, file_format)
            encoded = base64.b64encode(cleaned).decode("ascii")
            self.send_json(200, {"format": file_format, "cleaned": encoded, "protectedCells": secured,
                                 "sheets": [analyze_sheet(sheet) for sheet in sheets], **report})
        except DatasetError as error:
            self.send_json(413 if error.code == "DATASET_LIMIT" else 422, {"code": error.code})
        except (ParseError, InvalidFileException, DefusedXmlException, csv.Error, TimeoutError, ValueError, KeyError):
            self.send_json(422, {"code": "DATASET_INVALID"})
        except Exception as error:
            logging.error("dataset_processing_failed: %s", type(error).__name__)
            self.send_json(500, {"code": "DATASET_FAILED"})
        finally:
            work_slot.release()


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8000), Worker).serve_forever()
