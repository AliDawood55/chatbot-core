# Migration strategy

Keep ordered, immutable UTF-8 migrations in `database/migrations/` with LF line endings and filenames such as `000001_create_example.sql`. The first six digits must form a unique nonzero ID. Add new files after the latest applied ID. Keep optional local seed inputs in `database/seeds/`.

From the repository root, build the backend and run the following commands with the migrator credentials.

```powershell
npm.cmd run build --workspace @chatbot-core/backend
npm.cmd run db:migrate --workspace @chatbot-core/backend -- status
npm.cmd run db:migrate --workspace @chatbot-core/backend -- apply
```

`status` reads the ledger and reports pending and applied files. `apply` initializes the ledger and runs pending files in order. Both hold one session-level advisory lock during inspection. The session closes afterward, releasing the lock on success or failure. A competing process either acquires the lock within its configured statement timeout or exits with an error.

The ledger stores IDs, filenames, SHA-256 checksums of raw file bytes and application timestamps in `chatbot_migrations.history`. A modified, renamed, missing or inserted historical file fails validation before changes are made. The runner executes each file and its ledger insert in one transaction. SQL runs through a temporary PostgreSQL function that rejects explicit transaction control. Keep nontransactional DDL out of migration files. A failure rolls back that file and keeps prior committed migrations. Review fixes as new forward migrations for already-applied entries, and verify backups before destructive changes.

Phase 02 has an empty application migration directory. Compose bootstraps the development roles and schemas. The integration suite supplies temporary SQL fixtures and checks the runner against real PostgreSQL.
