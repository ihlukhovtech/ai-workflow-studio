# ai-workflow-studio

See my AI coding workflows as a graph: which steps run, how long they take, what they cost, and why each one exists.

Status: setup. Rules for agents and contributors: [AGENTS.md](AGENTS.md).

## CI
Every PR to `main` runs `build` (`./mvnw verify`) and `tamper-check`. Both must be green to merge.

Test reports with run history (Allure): https://ihlukhovtech.github.io/ai-workflow-studio/ — `main/` for `main`, `pr-N/` for PR N (removed when the PR closes). The `report` job is not required for merge.
