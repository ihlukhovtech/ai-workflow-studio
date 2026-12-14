---
paths:
  - "src/main/java/dev/aiw/studio/sessionlog/**"
  - "src/main/resources/db/migration/*.sql"
  - "src/main/resources/application-load.properties"
  - "src/test/java/dev/aiw/studio/sessionlog/**"
---

# Session log parser

Before you change these files, read `docs/specs/parser.md`. If behaviour changes, update it in the same PR.

- Never edit a migration that is already applied, not even a comment: Flyway compares checksums. Add the next `V<n>__<name>.sql`.
- The repo is public: tests use made-up log lines only, never real logs.
- A new field in `session_event` means that the owner empties the table and loads the logs again.
