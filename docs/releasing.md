# How to release

For the owner. Pushing a version tag starts `.github/workflows/release.yml`, which checks and builds everything, then does two things on its own:

- **npm:** it sends the package to npm's waiting area ("staged"). It becomes public only when you approve it on npmjs.com with your second factor.
- **The page:** it publishes <https://toms15.github.io/imprinta-tool/>.

It stops before both when the tag is not the package's version, when the tagged commit is not on `main`, or when a check or the build fails.

The npm steps follow its documentation as of 2026-12-27: [staged publishing](https://docs.npmjs.com/staged-publishing), [tokens](https://docs.npmjs.com/about-access-tokens), [trusted publishing](https://docs.npmjs.com/trusted-publishers).

## Before the first release (once)

### 1. npm: account and token

1. Sign in, or sign up, on <https://www.npmjs.com>. Click your picture, **Account**, and turn on **Two-Factor Authentication** if it is off. Save the recovery codes.
2. Click your picture, **Access Tokens**, **Generate New Token**, and fill in:

   | Field | Value |
   | --- | --- |
   | Token name | `imprinta-1.0.0` |
   | Bypass two-factor authentication | leave it off |
   | Packages and scopes, Permissions | **Read and write (stage only)** |
   | Select packages | **All packages**: `imprinta` does not exist yet, so it cannot be chosen |
   | Organizations | **No access** |
   | Expiration | 7 days, or the shortest offered |

3. Click **Generate Token** and copy it: npm shows it once. Paste it only in step 3 of the next section.

This token cannot make a version public. It can still deprecate versions and move tags of any package of your account, so delete it right after the release.

### 2. GitHub: the `npm` environment and its secret

In [the repository's settings](https://github.com/Toms15/imprinta-tool/settings/environments):

1. **Environments**, **New environment**, name `npm`, **Configure environment**.
2. Under **Deployment branches and tags** choose **Selected branches and tags**, **Add deployment branch or tag rule**, Ref type **Tag**, pattern `v*`, and add it.
3. Under **Environment secrets**, **Add environment secret**: name `NPM_TOKEN`, value the token.

### 3. GitHub: Pages

1. **Settings**, [**Pages**](https://github.com/Toms15/imprinta-tool/settings/pages), **Build and deployment**, **Source**: choose **GitHub Actions**. Nothing is published yet.
2. **Settings**, **Environments**, `github-pages` (create it if it is not there). Under **Deployment branches and tags** choose **Selected branches and tags** and add a **Tag** rule with pattern `v*`. If there is a rule for `main`, remove it. Without the tag rule GitHub refuses to publish the page from a tag.

### 4. GitHub: protect `main` and the version tags

In **Settings**, under "Code, planning, and automation", **Rulesets**, **Rulesets**. Leave the **Bypass list** empty in both, and set the enforcement status to **Active**:

| | **New branch ruleset** | **New tag ruleset** |
| --- | --- | --- |
| Name | `main` | `version tags` |
| **Add a target** | the default branch | the pattern `v*` |
| Rules | **Restrict deletions**, **Block force pushes**, **Require a pull request before merging** with 0 required approvals | **Restrict deletions**, **Restrict updates**, **Block force pushes** |

Leave **Restrict creations** off, or you could not push a new tag. Do not require the check "Check" on `main`: it does not run on pull requests of documents alone, which could then never be merged.

### 5. Google Search Console

1. On <https://search.google.com/search-console> add a property of type **URL prefix** with the address of the page, and choose **HTML tag** to verify it. Google shows a `<meta name="google-site-verification" content="…">`.
2. In a PR, put what is in `content` in `SEARCH_CONSOLE_CODE`, in `packages/web/src/site.ts`. It is there from 1.7.0, and both pages have the tag. Leave it there: without it Google stops considering the site yours.
3. After the release with it, 1.7.0, click **Verify**. Then ask for the indexing of both addresses, the main one and `/it/`, with **URL inspection**.

The address of the page is in that file too, in `SITE`: another domain changes that line and the links in the documents, and needs a property of its own, with the code that Google gives for it.

The images that go with a shared link are `packages/web/public/preview-en.png` and `preview-it.png`. To make them again, on a Mac: `node packages/web/preview-images.ts`.

## Every release

1. For a version after 1.0.0, change the number in a PR, and the example in the README. If a line above the example says that a Rules version comes with the next release, or that `imprinta mark` or the page's marked copies do, remove it:

   ```sh
   npm version 1.0.1 --workspaces --include-workspace-root --no-git-tag-version
   ```

   In the same PR, in `CHANGELOG.md`, give **Unreleased** the number and the date of the day you tag, as in `## 1.0.1 (2027-01-31)`, and remove the line below it that says it is not published yet. The next PR with something for the user opens a new **Unreleased** on top, with that line.

2. Once the PR is merged and CI was green, tag `main`:

   ```sh
   git switch main
   git pull
   git tag v1.0.0
   git push origin v1.0.0
   ```

3. Follow the run in the [**Actions** tab](https://github.com/Toms15/imprinta-tool/actions/workflows/release.yml).
4. When **Stage on npm** is green, go to npmjs.com, click your picture, and open **Staged Packages**. Check the name `imprinta`, the version and the tag `latest`, and that the shasum is the one in the log of the step **Stage the package**. Click **Approve** and give your second factor. **Approve** may stay disabled while npm validates the package: refresh the page after a while.

   Do it soon for 1.0.0: until then npm shows an empty placeholder, version `0.0.0-stage`, which is what `npx imprinta` would get.

### Then check

- `npx imprinta@latest --version`, from a folder outside this repository, prints the version.
- <https://www.npmjs.com/package/imprinta> shows the README, the version, and **Provenance** with a link to the run.
- The page opens, scans a folder, and "Third-party licences" at the bottom opens them.

### After 1.0.0: no more tokens

1. On npmjs.com delete the token (**Access Tokens**), and on GitHub delete the secret `NPM_TOKEN` from the `npm` environment.
2. **Right before the next release**, not today, let npm trust the workflow. npm drops this setting if there is no successful publication within 2 days, and does not say whether a version waiting for approval counts: approve it within those 2 days too. On the package's page: **Settings**, **Trusted Publisher**, **GitHub Actions**, then user `Toms15`, repository `imprinta-tool`, workflow `release.yml`, environment `npm`. Leave `npm publish` not allowed: staging is enough.
3. In the same settings, **Publishing access**: choose **Require two-factor authentication and disallow tokens**, then click **Update Package Settings** to save.

The workflow needs no change: npm tries this way first, and the token only if it fails. Every version still waits for your approval.

## When something goes wrong

| What happened | What to do |
| --- | --- |
| The checks or the build failed | Nothing was published. If the cause is outside the code, such as the network, use **Re-run failed jobs**. Otherwise fix through a PR, [delete the tag](#delete-a-tag), and tag again |
| **Stage on npm** or **Publish the page** failed | Fix the cause (an expired token, a missing tag rule), then **Re-run failed jobs** within 30 days. The job that went well is not repeated, and what is published is still what was built the first time |
| You chose **Re-run all jobs** by mistake | On the latest release, no harm. On an older one it puts the old page back: open the run of the latest release and re-run its **Publish the page** job. For npm, if the version is already public with the same contents, npm is skipped. If it is waiting for approval, npm refuses the second copy and that job fails: approve or reject the first one |
| The version waiting on npm is wrong | **Reject** it under **Staged Packages**. Nobody has received it |
| A bad version is public on npm | Release a fixed one with a higher number: a number can never be used again. Then warn who has the bad one: `npm login`, `npm deprecate imprinta@1.0.0 "Use 1.0.1 or later"`. Within 72 hours, if no other package depends on it, `npm unpublish imprinta@1.0.0` removes it; after removing every version you must wait 24 hours to publish the name again |
| The tag is on the wrong commit | If the version is not public and not waiting on npm, [delete the tag](#delete-a-tag) and tag again. **Never move the tag of a version that is public:** npm would keep the old contents while the page changed. Release a higher number |
| The page is bad | Open the run of the last good release (at most 30 days old), and re-run its **Publish the page** job. Otherwise release a fix. To take the page offline: **Settings**, **Pages**, the **…** menu, **Unpublish site** |

### Delete a tag

Only for a version that is neither public nor waiting on npm. The ruleset refuses to delete a `v*` tag, so it goes off for a moment:

1. **Settings**, **Rulesets**, **Rulesets**, `version tags`: set the enforcement status to **Disabled** and save.
2. Delete the tag, on GitHub and on your computer:

   ```sh
   git push origin --delete v1.0.0
   git tag -d v1.0.0
   ```

3. Set the ruleset back to **Active** and save, before you tag again.
