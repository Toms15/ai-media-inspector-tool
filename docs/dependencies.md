# How to update the dependencies

On the first day of the month Dependabot opens at most three pull requests, as `.github/dependabot.yml` says: the small npm updates, the major npm ones, and the actions. Each runs "Check" once, like any other. A new version waits 7 days before it is proposed. Only the libraries named in a `package.json` are proposed: those they bring along move with them, or with a security update. Security updates do not wait, and come when there is an alert.

Dependabot never merges. The owner confirms each merge, as always.

## Before the merge of an npm update

1. **"Check" must be green.** When a library that ends up in the command or in the page changes, it is red at first, on purpose: the build stops until `THIRD-PARTY-NOTICES.txt` has the new version. On the branch of the pull request, with Node 24:

   ```sh
   npm ci
   npm run build
   ```

   The error names the library. Update its line, and its licence if the text has changed, from its folder in `node_modules`. Repeat until the build passes, then commit as `chore(deps): update the third-party notices` and push.

   After that commit Dependabot no longer updates the branch by itself. `@dependabot recreate` would throw the commit away.
2. **Read what changed** in the libraries that ship: `pako` and `saxes`, which read hostile files, `parse5`, which reads hostile web pages in the command, and those of the page. The command uses the tokenizer of `parse5` alone, which its authors mark as internal: it can change in any version, so it is pinned. The others only build and test, but `vite` and `tsdown` bring `rolldown`, which leaves a little code of its own in the command and is in the notices too.
3. **For the page,** the components in `packages/web/src/ui` are copies from shadcn/ui's registry, and Dependabot does not touch them. After an update of `@base-ui/react`, `tailwindcss` or `tw-animate-css` look at the page too: its test follows the flows, not the look.
4. **A major update that breaks something** can wait, but until then that library gets no small updates either. `@dependabot ignore <name> major version`, in a comment, brings them back. It also closes the pull request: the other major updates return in a later one.

`@types/node` stays on the major version of `.nvmrc`: change both by hand.

## Before the merge of an update of the actions

"Check" tries only `actions/checkout` and `actions/setup-node`. The others run for the first time at the next release, so read their notes, above all for a major version. The commit and the version in the comment next to it must change together.

An action can call others. If the repository requires actions pinned to a full commit, those must be pinned too, as `actions/upload-pages-artifact` does today: look at its `action.yml` at the new commit.

GitHub gives no security alerts for actions pinned to a commit, so this monthly pull request is how their fixes arrive.
