# Migration strategy

Keep ordered, immutable SQL migrations in `database/migrations/` and explicit local seed inputs in `database/seeds/`. The Phase 02 runner will take a PostgreSQL advisory lock across a run, validate applied IDs and checksums using a migration ledger, and apply transactional SQL and ledger changes atomically. Explicitly define execution and recovery procedures before introducing nontransactional DDL.

Test clean bootstrap, upgrade from a prior state, concurrent invocation, failure rollback and repeat runs against PostgreSQL. Use compatible changes across deployments, verified backups for destructive operations, and forward fixes for already-applied migrations.
