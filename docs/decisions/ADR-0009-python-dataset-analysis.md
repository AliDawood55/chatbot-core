# ADR 0009 — Python dataset analysis

Chatbot Core accepts CSV and modern Excel `.xlsx` files from the guest and signed-in composers. The native Node API validates the upload and keeps the existing same-origin and CSRF controls. A stateless Python worker parses the data, cleans it, computes descriptive statistics and renders PNG charts. The worker is on a private Compose network with the backend and has no PostgreSQL connection. The browser holds the current report and downloadable file in memory.

The first row that has values is treated as the column header. Cleaning trims whitespace, normalizes empty cells, repairs duplicate and empty header names, removes empty rows and removes exact duplicate rows after normalization. It leaves missing values visible and preserves text identifiers such as leading zeros. The CSV export uses UTF-8 and commas. The Excel export preserves populated tabs and cell values in a new workbook. Formula cells use their cached values if available. The output keeps no formulas or workbook formatting from the source.

Profiles include missing counts, cardinality, inferred types and numeric summaries. The worker enables charts when the data supports a numeric distribution, a categorical comparison, a missingness chart or a dated trend of mean values. Chart labels and units are shown in the report. XLSX text cells stay text. CSV fields that a spreadsheet might interpret as a formula are exported as literal text and counted in the report.

The initial bounds are 5 MiB per upload, 25,000 rows, 100 columns, 300,000 cells and six Excel sheets. The worker limits expanded Excel archives and processes one dataset at a time. The backend applies a request timeout and a response size limit. The service logs failures without logging datasets or filenames.

The report preserves mixed numeric and text columns, recognizes Arabic and Persian digits for inference, and flags numeric outliers for review. Excel error cells become reported missing values. The chat report explains the statistics in Arabic or English. Eligible sheets also run the [upload-local neural analysis](ADR-0010-upload-local-neural-analysis.md).
