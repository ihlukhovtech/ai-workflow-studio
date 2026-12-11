# 0001. Test reports and test protection in CI

Status: accepted · Date: 2026-12-09 · Task: AIW-27 (used by AIW-11)

## Context
- One person, one public repo on GitHub Free, CI in GitHub Actions. Code starts this week.
- We want one place for test results: run history, flaky tests, coverage, later mutation score.
- The agent works with the owner's GitHub token, so GitHub cannot tell the agent from the owner. A PR author cannot approve their own PR ([GitHub docs](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/approving-a-pull-request-with-required-reviews)), so a CODEOWNERS review gate would block every PR or need a bypass. Path restrictions exist only for private repos ([rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)).
- A studio screen for test quality is planned as a separate task (AIW-36). It will read the files CI produces.

## Decision
1. **PR summary:** `mikepenz/action-junit-report` reads Surefire/Failsafe JUnit XML and shows failures in the PR ([repo](https://github.com/mikepenz/action-junit-report)).
2. **History and flaky tests:** Allure 2 published to GitHub Pages with history ([guide](https://allurereport.org/docs/guides/github-pages/)). Allure 3 on Pages keeps no history between runs (same page), so not Allure 3 for now.
   Amended 2026-12-10 (AIW-11): two separate histories on the `gh-pages` branch. `main/` gets a point per push to `main`; `pr-N/` gets a point per push to PR N, to see how many tries a fix took. PR runs never enter the `main/` history. `pr-N/` is removed when the PR closes. The `report` job is not a required check.
3. **Coverage:** JaCoCo XML and HTML. A signal, not a gate.
4. **Mutation score:** PIT in a separate, non-blocking job after the first module. No threshold until 2027-01-09; then set `mutationThreshold` from one month of data in a new ADR ([PIT Maven](https://pitest.org/quickstart/maven/)).
5. **Test protection:** a required CI check runs `scripts/tamper_check.py` on the PR diff; a hard signal fails it unless the owner adds the `tests-approved` label. Locally, `.claude/settings.json` asks before an existing test changes and denies the agent `gh pr merge/edit/review`, `gh label`, and edits to `.github/**`, `.claude/**`, `scripts/tamper_check.py`.
   Amended 2026-12-11 (AIW-31): the agent may edit `.github/**`. Hand-pasting every CI change was slow, and the risk is small: `tamper-check` is a required check, so a PR that removes it cannot merge, and its script comes from the base commit. Instead: `tamper-check` lists changed CI files as a warning in the PR summary, and the owner reviews `git log -p -- .github/` every two weeks (reminder R22). Edits to `.claude/**` and `scripts/tamper_check.py` stay denied.
6. **Branch protection on `main`:** required checks, no bypass ("Do not allow bypassing the above settings").

## Rejected
- **ReportPortal:** needs about 4 CPU, 8 GB RAM, 300 GB disk ([requirements](https://reportportal.io/docs/installation-and-deployment/HardwareRequirements/)). Too heavy for one person.
- **Own screen first:** no code yet to show; AIW-36 builds it later on the same files.
- **CODEOWNERS review gate:** the sole owner cannot approve their own PR.

## Consequences
- CI artifacts to keep: JUnit XML, `allure-results`, JaCoCo XML, later PIT XML. AIW-36 reads them.
- The local rules bind only an agent on this machine. A cloud agent with the same token can still label a PR; CI catches tampering, the owner reads the PR before merge.
- `tamper_check` was tested on 31 synthetic diffs, not on this code base. For the first two weeks every signal is reviewed and false alarms are noted.
- Check that `pr-N/` shows two runs after two pushes, and `main/` two runs after two merges. Checked 2026-12-10: PR #4 gave two runs in `pr-4/`, `pr-4/` was removed on merge; merges of #4 and #5 give two runs in `main/`.
- The `report` job writes to `gh-pages` from PR runs, and a PR's workflow comes from its own branch. A PR that changes `ci.yml` could damage the reports (not the code or `main`). Accepted: the agent cannot edit `.github/**`, and the owner reads every PR. Measure total CI time on the first PR (target: 15 minutes at most).
