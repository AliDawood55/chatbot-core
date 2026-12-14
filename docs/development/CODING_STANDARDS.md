# Coding standards

Extend the strict TypeScript base config with runtime-specific module and library settings. Prefer explicit types at public boundaries, validate external input, and normalize HTTP errors centrally. Keep domain code inside its owning module and expose a narrow interface. Bind all SQL values. Use transactions for invariants spanning writes.

Use semantic HTML, native CSS logical properties, and per-message `dir="auto"` for mixed text. Test locale, focus and keyboard flows. Keep I/O and dependencies explicit and use UTF-8 and repository line endings.
