import base64
import csv
import io
import unittest
import sys
from datetime import datetime

from openpyxl import Workbook, load_workbook

from charts import analyze_sheet, numeric
from dataset import DatasetError, export_dataset, load_dataset


def workbook_fixture():
    source = Workbook()
    source.active.title = "Sales"
    source.active.append([" Store ", "Amount", "Date"])
    source.active.append([" A ", 12, datetime(2026, 1, 1)])
    source.active.append([" A ", 12, datetime(2026, 1, 1)])
    other = source.create_sheet("Notes")
    other.append(["Name", "Calculated"])
    other.append(["001", "=1+1"])
    plain = other.cell(3, 1, "=label")
    plain.data_type = "s"
    raw = io.BytesIO()
    source.save(raw)
    return raw.getvalue()


class DatasetTests(unittest.TestCase):
    def test_csv_preserves_ids_and_counts_missing_duplicates_and_blank_rows(self):
        raw = (" id ,code, amount ,category,date,\n"
               "1,001,12,A,2026-01-01,\n"
               "1,001,12,A,2026-01-01,\n"
               "2,002,32,B,2026-01-02,\n"
               "3,003,22,A,2026-01-03,\n"
               "4,004,,B,2026-01-03,\n"
               ",,,,,\n").encode()
        sheets = load_dataset(raw, "csv")
        report = analyze_sheet(sheets[0])
        self.assertEqual((report["originalRows"], report["cleanedRows"], report["duplicateRows"], report["blankRows"]),
                         (6, 4, 1, 1))
        self.assertEqual(report["missingCells"], 5)
        self.assertEqual(report["profiles"][1]["kind"], "text")
        self.assertEqual(report["profiles"][2]["mean"], 22)
        self.assertEqual({chart["kind"] for chart in report["charts"]},
                         {"missing", "distribution", "trend", "categories"})
        for chart in report["charts"]:
            self.assertTrue(base64.b64decode(chart["png"]).startswith(b"\x89PNG\r\n\x1a\n"))
        output, _ = export_dataset(sheets, "csv")
        rows = list(csv.reader(io.StringIO(output.decode("utf-8-sig"))))
        self.assertEqual(rows[0], ["id", "code", "amount", "category", "date", "Column 6"])
        self.assertEqual(rows[1][1], "001")

    def test_duplicate_headers_semicolons_and_safe_csv_text(self):
        sheets = load_dataset("A;A;A (2);amount\nfirst;=label;last;-2\n".encode("utf-16"), "csv")
        self.assertEqual(sheets[0].headers, ["A", "A (2)", "A (2) (2)", "amount"])
        output, protected = export_dataset(sheets, "csv")
        self.assertIn("first,'=label,last,-2", output.decode("utf-8-sig"))
        self.assertEqual(protected, 1)

    def test_xlsx_sheets_dates_types_and_formula_values(self):
        sheets = load_dataset(workbook_fixture(), "xlsx")
        output, _ = export_dataset(sheets, "xlsx")
        result = load_workbook(io.BytesIO(output), read_only=True)
        try:
            self.assertEqual(result.sheetnames, ["Sales", "Notes"])
            self.assertEqual(list(result["Sales"].values), [("Store", "Amount", "Date"), ("A", 12, datetime(2026, 1, 1))])
            self.assertEqual(list(result["Notes"].iter_rows(max_col=2, values_only=True)),
                             [("Name", "Calculated"), ("001", None), ("=label", None)])
            self.assertEqual(result["Notes"]["A3"].data_type, "s")
        finally:
            result.close()

    def test_invalid_empty_and_oversized_inputs_are_rejected(self):
        for raw, kind, code in [
            (b"hello", "xlsx", "DATASET_INVALID"),
            (b"\xff\xff", "csv", "DATASET_INVALID"),
            (b" , \n", "csv", "DATASET_EMPTY"),
            (("a," * 100 + "a\n").encode(), "csv", "DATASET_LIMIT"),
        ]:
            with self.subTest(code=code), self.assertRaisesRegex(DatasetError, code):
                load_dataset(raw, kind)

    def test_mixed_arabic_numbers_excel_errors_and_safe_csv_export(self):
        raw = ("Measurement;Mixed;Label\n"
               "١٬٢٣٤٫٥;20;＝literal\n"
               "۲٫۵;manual;normal\n"
               "٣;42;normal\n").encode()
        sheet = load_dataset(raw, "csv")[0]
        report = analyze_sheet(sheet)
        self.assertEqual(numeric("١٬٢٣٤٫٥"), 1234.5)
        self.assertIsNone(numeric("١٢٬٢٣"))
        self.assertIsNone(numeric("۰۰۱"))
        self.assertEqual(report["profiles"][0]["median"], 3)
        self.assertEqual(report["profiles"][1]["kind"], "mixed")
        self.assertEqual(report["profiles"][1]["numericValues"], 2)
        self.assertEqual(report["model"]["status"], "insufficient_rows")
        output, protected = export_dataset([sheet], "csv")
        self.assertIn("'＝literal", output.decode("utf-8-sig"))
        self.assertEqual(protected, 1)

        workbook = Workbook()
        workbook.active.append(["Amount", "Text"])
        workbook.active.append(["#DIV/0!", "valid"])
        workbook.active.append([10, "valid"])
        source = io.BytesIO()
        workbook.save(source)
        report = analyze_sheet(load_dataset(source.getvalue(), "xlsx")[0])
        self.assertEqual(report["profiles"][0]["kind"], "number")
        self.assertEqual(report["missingCells"], 1)
        self.assertEqual(report["normalizedCells"], 1)

    def test_neural_training_is_deterministic_and_uses_held_out_rows(self):
        raw = ("id,a,b,c,description,category\n" + "\n".join(
            f"{index},{index},{index * 2},{index * 3},note {index},{'a' if index % 2 else 'b'}"
            for index in range(240))).encode()
        sheet = load_dataset(raw, "csv")[0]
        first = analyze_sheet(sheet)["model"]
        self.assertEqual(first, analyze_sheet(sheet)["model"])
        self.assertEqual(first["status"], "trained")
        self.assertEqual(first["sampleRows"], 240)
        self.assertEqual(first["evaluatedRows"], 48)
        self.assertTrue(first["betterThanBaseline"])
        self.assertLess(first["reconstructionError"], first["baselineError"])
        self.assertTrue(all(1 <= row <= 240 for row in first["candidateRows"]))

        constant = load_dataset(
            ("id,label\n" + "\n".join(f"{index},same" for index in range(130))).encode(), "csv")[0]
        self.assertEqual(analyze_sheet(constant)["model"]["status"], "insufficient_features")


if __name__ == "__main__":
    if sys.argv[1:] == ["--fixture"]:
        print(base64.b64encode(workbook_fixture()).decode("ascii"))
    else:
        unittest.main()
