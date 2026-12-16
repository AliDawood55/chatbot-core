# ADR 0011 — Local planning for dataset questions

## Context

A conversation can refer to several uploaded files across turns. Natural-language questions need a reusable input contract and reproducible calculations. The dataset worker already reads CSV and XLSX and builds descriptive reports.

## Decision

Run a pre-trained model through a local Ollama instance. The backend supplies the active file, bounded column metadata, and relevant recent messages and analysis plans. Ollama proposes a schema-constrained plan or clarification. Explicit file references and unambiguous dates or aggregate operations can also be resolved from the question. The backend validates file ownership, selected sheets, columns, operations, and date boundaries. Python executes a fixed set of operations against the normalized worksheet and returns results with provenance. Files and rows remain outside the model request. The existing retrieval engine serves general conversation.

Store signed-in dataset uploads, reports, and question results with their owning conversation in PostgreSQL. Conversation deletion cascades to records. The active dataset selector controls question routing. Guest uploads use an isolated bearer capability and expire after 30 minutes or when the backend restarts. Signed-in history supports six files and 30 dataset questions per conversation. Guest memory also has a shared upload budget.

## Statistical interpretation

Available operations cover aggregation, categorical groups, month and year buckets, descriptive statistics, Pearson correlation and comparison of two independent groups. The last provides a mean difference, a permutation p-value, Hedges g when the pooled variance is positive and a bootstrap interval when both groups have enough observations. These inferential measures assume independent observations. Choose study-specific procedures for clustered, paired or time-dependent data. The response includes row counts, exclusions, filters and dataset provenance.

## Tradeoffs

Using a local pre-trained model allows deployment on the existing workstation. Planning quality depends on the configured model, column metadata budget, and question wording. A finite set of checked operations keeps calculations repeatable. Shared model training and arbitrary code execution are outside this design. The existing Autoencoder remains available as independent exploratory analysis.

[Ollama structured output documentation](https://docs.ollama.com/capabilities/structured-outputs)
