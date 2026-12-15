# ADR 0010 — Upload-local neural analysis

## Context

CSV and XLSX uploads can contain numeric, categorical or free-text fields. Uploads arrive without labeled targets and may be private. The existing worker already supplies cleaned exports and descriptive reports.

## Decision

Train a small NumPy autoencoder per eligible worksheet, entirely inside the existing private worker. Each run uses a bounded random sample, train-only feature inference and scaling, a calibration partition, and a separate held-out partition. The latter compares mean squared reconstruction error to a constant training-median baseline on the same observed features. Only runs that beat that baseline can offer high-error held-out rows for review. The threshold is the calibration partition's 95th percentile. These scores measure reconstruction, and labeled evaluation is needed to measure anomaly-detection accuracy.

Accept at least 120 cleaned rows and at least three informative features. Sample at most 2,048 rows, inspect at most 12 qualifying columns, and train for 32 epochs. Numeric and date features use scaled values. Text features describe length, word count, and observed value frequency. The model works on those text properties and has no semantic language understanding. Weights and inputs stay in memory for the request. The report gives bounded aggregate metrics and cleaned row positions.

## Alternatives and tradeoffs

- Descriptive statistics alone are cheaper and easier to audit, so they remain the source for data-quality counts and the assistant explanation.
- A shared model trained on customer uploads would require consent, governance, provenance, an explicit objective, and labeled validation. Any future shared model requires a separate decision.
- A larger learning framework would add deployment and resource cost to this bounded model. NumPy is already pinned in the worker.

The model offers exploratory review. It makes no changes to exports and provides no prediction or forecasting contract. Revisit the design if a labeled benchmark demonstrates a specific objective and a material benefit above simpler models.

Reference for the reconstruction approach: [TensorFlow autoencoder tutorial](https://www.tensorflow.org/tutorials/generative/autoencoder).
