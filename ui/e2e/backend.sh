#!/usr/bin/env bash
# The backend for the e2e tests: loads the made-up logs in e2e/fixtures/logs, then serves the API on :8081.
# Its own database (studio_e2e) and port, so a local studio on :8080 with real logs is not touched.
# Database: E2E_DB_URL (default jdbc:postgresql://localhost:5432/studio_e2e); user and password, if any,
# come from SPRING_DATASOURCE_USERNAME / SPRING_DATASOURCE_PASSWORD.
set -euo pipefail
cd "$(dirname "$0")/../.."
db="${E2E_DB_URL:-jdbc:postgresql://localhost:5432/studio_e2e}"
logs="$PWD/ui/e2e/fixtures/logs"
# A local run makes the database once; in CI the Postgres service has it already.
if [ -z "${CI:-}" ] && command -v createdb >/dev/null; then createdb studio_e2e 2>/dev/null || true; fi
# studio.home: an empty one, so the tests never see the real hooks of this computer.
# The load is safe to repeat: a line already in the database is counted as repeated, not added again.
./mvnw -B -q -ntp spring-boot:run -Dspring-boot.run.profiles=load \
  -Dspring-boot.run.arguments="--spring.datasource.url=$db --studio.session-logs=$logs"
exec ./mvnw -B -q -ntp spring-boot:run \
  -Dspring-boot.run.arguments="--spring.datasource.url=$db --server.port=8081 --studio.session-logs=$logs --studio.home=$PWD/target/e2e-studio-home"
