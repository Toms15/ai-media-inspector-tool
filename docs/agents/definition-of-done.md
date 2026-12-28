# Definition of done

## Implementer

A ticket is done when all of these hold:

1. Work sits on a branch `<issue>-<slug>` from an up-to-date `main`; commits are conventional commits and carry no AI attribution.
2. Every acceptance criterion of the ticket is covered by a test at the cheapest seam that can see it (see "Test budget" in `CODING_STANDARDS.md`). A criterion about tooling or documentation gets a direct check, reported in the PR, instead of a test. Later tickets' scope stays out. A PR that changes something for the people who use the command or the page also adds its line, with a link to the PR once it has a number, under **Unreleased** in `CHANGELOG.md` (if that section is not there, add it on top, with the line "Not on npm or on the web page yet."): in plain words, and under "Can affect your scripts" when it changes paths, JSON, CSV, exit codes or texts. A fault that was never in a release gets no line.
3. `npm run check` passes on Node 24 (typecheck, Vitest, the page's Playwright test and the build of the command), and so does `npm run build` when the ticket touches the CLI, the web page or the build.
4. A PR is open with `Closes #<issue>` and a table mapping each acceptance criterion to the test or check that verifies it, plus any decision the reviewer should weigh and anything that could not be verified in the environment. The PR carries no AI attribution and stays unmerged.
5. CI on the PR's latest commit is green.
6. Every process you started (dev server, watcher, browser) is stopped.
7. The last line of your final message is `IMPLEMENTATION DONE: <PR URL>`, or `IMPLEMENTATION BLOCKED: <reason>` when only a human can unblock it.

After review fixes: push, wait for green CI, reply on the PR with what changed, then repeat steps 6–7.

## Reviewer

Review only: leave files, branches and the merge to others. Judge the PR against the ticket, the spec (the ticket's parent issue: `gh issue view <ticket>` shows it as `parent:`; a ticket with no parent has no spec, so judge it against the ticket alone), `GLOSSARY.md`, `docs/adr/` and `CODING_STANDARDS.md`. Post one review with `gh pr review <pr> --comment`, findings ranked most severe first, each marked **BLOCKER** or **NIT** with file/line and a concrete fix. A test that breaks the test budget (wrong seam, meta-test, slow fixture) is a finding. The last line of your final message is `REVIEW DONE: APPROVED` or `REVIEW DONE: CHANGES REQUESTED (<n> blockers)`.
