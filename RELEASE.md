# Releasing the Scribo packages

The packages in `packages/`, and the Los Office app in `apps/office`, are released with [Changesets](https://github.com/changesets/changesets)
and published to npm from GitHub Actions. This document covers the everyday flow
and the one-time setup that lives outside this repository.

| Package                        | Directory                    |
| ------------------------------ | ---------------------------- |
| `@eventuras/scribo-markdown`   | `packages/scribo-markdown`   |
| `@eventuras/scribo-core`       | `packages/scribo-core`       |
| `@eventuras/scribo-react`      | `packages/scribo-react`      |
| `@eventuras/scribo-code-prism` | `packages/scribo-code-prism` |
| `@eventuras/scribo-music-core` | `packages/scribo-music-core` |
| `@eventuras/scribo-chords`     | `packages/scribo-chords`     |
| `@eventuras/scribo-notation`   | `packages/scribo-notation`   |
| `@eventuras/scribo-book-core`  | `packages/scribo-book-core`  |
| `@eventuras/scribo-book-react` | `packages/scribo-book-react` |
| `@eventuras/scribo-book-pdf`   | `packages/scribo-book-pdf`   |
| `@eventuras/scribo`            | `packages/scribo`            |
| `@eventuras/los-office`        | `apps/office`                |

`@eventuras/scribo` is the editor's old name, deprecated since 0.11.0. It only
re-exports `@eventuras/scribo-markdown`; see
[The deprecated `@eventuras/scribo`](#the-deprecated-eventurasscribo).

Each package has its own version. A changeset names the packages it bumps, and
a package that depends on a bumped one gets a patch bump of its own when the
new version falls outside the range it asks for. The packages depend on each
other with `workspace:^` ranges, which pnpm replaces with real version ranges
when it packs a tarball.

## Release process

Releases are driven by changeset files. Do not edit `version` in a
`package.json` by hand.

1. **Describe the change** on your feature branch:

   ```bash
   pnpm changeset
   ```

   Pick the bump level and write the entry for whoever reads the changelog
   later. Review the generated file in `.changeset/` and edit it for clarity —
   it is copied verbatim into the changelog.

2. **Merge your pull request** into `main` with the changeset file included.

3. **Merge the version pull request.** The release workflow opens, or updates, a
   `chore: version packages` pull request that applies every pending changeset:
   it bumps the `package.json` of each package with a changeset, rewrites its
   `CHANGELOG.md`, and deletes the changesets it consumed.

4. **The workflow publishes** once that pull request lands on `main`. It builds
   the packages, publishes every version that is not on npm yet with provenance,
   pushes a git tag such as `@eventuras/scribo-markdown@x.y.z` for each, and creates the
   matching GitHub releases from the changelog entries.

No manual `changeset version`, and no manual tagging.

## A new package

A new package starts at version `0.0.0` with a changeset that bumps it (`minor`
for a first `0.1.0`), and an empty `CHANGELOG.md` with only its title. The
version pull request then gives it its first real version and changelog entry
like any other release.

It also needs the setup on npmjs.com described under
[npm trusted publishing](#npm-trusted-publishing) **before** the version pull
request is merged, or its publish fails while the packages around it may go
out.

## What the packages ship

`@eventuras/scribo-markdown` ships its TypeScript source with types from
`dist`; `@eventuras/scribo` ships its re-exports and a copy of the editor's
stylesheet; the other packages ship built files from `dist` only. CI checks each
tarball.

The declarations in `dist` import the package's own files with `.js`, as the
source does, so a TypeScript project on `moduleResolution: "NodeNext"` sees
every type. After the build, CI runs `pnpm check:dist-types`: it fails on a
relative import without an extension in any shipped `.d.ts`, and type-checks a
NodeNext consumer, `scripts/nodenext-consumer`, against every entry point.

npm serves `packages/scribo-markdown/README.md` on the package page and reads
the license from `packages/scribo-markdown/LICENSE.md`. Both files also exist in the repository root,
which is where GitHub reads them instead. **Neither tool looks at the other's
copy**, so the two have to be updated together; CI fails the build if they drift
apart, or if the tarball is missing the README, license or changelog.

The other packages have their own `README.md` and `LICENSE.md`, with no copy
elsewhere.

`@eventuras/los-office` ships the built app, `dist/index.html` and
`dist/assets/`, for a host to serve. Everything it is built with is a dev
dependency and inside the bundle, so Changesets does not release it when a
scribo package changes: to get a change in a package, or in Ratio UI, out to
the hosts, add a changeset that bumps `@eventuras/los-office` too.

Each `CHANGELOG.md` lives in its package directory, because that is where
Changesets writes it.

## Setup outside this repository

### npm trusted publishing

Publishing authenticates over OIDC, so no npm token exists anywhere in this
repository. The trusted publisher registered on npmjs.com has to match this
repository exactly. When it does not, the OIDC token exchange returns 404,
`pnpm publish` falls back to an anonymous request, and npm rejects it with
`E404`.

Configure it on [npmjs.com](https://www.npmjs.com) **for each package**, under
the package → Settings → Trusted Publisher → GitHub Actions:

| Field                | Value               |
| -------------------- | ------------------- |
| Organization or user | `losol`             |
| Repository           | `scribo`            |
| Workflow filename    | `scribo-release.yml` |
| Environment name     | `npm`               |

> The environment name has to match the `environment:` key on the `publish` job.
> Leave it blank on npmjs.com only if you also drop that key from the workflow.

A trusted publisher is set on a package's own settings page, so the package has
to exist on npm first. For a package that has never been published:

1. Check out the version pull request's branch, so the package has its first
   real version, and run `pnpm install --frozen-lockfile && pnpm build`.
2. Publish that version by hand with `--no-git-checks`, see
   [Publishing by hand](#publishing-by-hand). Publish a package before the
   packages that depend on it.
3. Register the trusted publisher for it with the values above.
4. Merge the version pull request. The workflow skips the versions that are
   already on npm and publishes the rest.

### GitHub environment

The `publish` job runs in a GitHub environment named `npm`
(Settings → Environments). Trusted publishing needs no secrets there — the
environment exists so you can add protection rules, such as requiring a reviewer
or restricting deployments to `main`.

### Fallback: token-based publishing

If trusted publishing is not an option, create a granular access token with write
access to the packages, add it as a `NODE_AUTH_TOKEN` secret in the `npm`
environment, and pass it to the `publish` job in the workflow. Prefer trusted
publishing: it needs no long-lived credential and produces provenance on its own.

## Publishing by hand

Only when the workflow is broken and a release cannot wait:

```bash
pnpm install --frozen-lockfile
pnpm build
npm login --scope @eventuras --auth-type web
# In dependency order: a package before the packages that depend on it.
pnpm --dir packages/scribo-core publish --access public
pnpm --dir packages/scribo-react publish --access public
pnpm --dir packages/scribo-code-prism publish --access public
pnpm --dir packages/scribo-music-core publish --access public
pnpm --dir packages/scribo-chords publish --access public
pnpm --dir packages/scribo-notation publish --access public
pnpm --dir packages/scribo-book-core publish --access public
pnpm --dir packages/scribo-book-react publish --access public
pnpm --dir packages/scribo-book-pdf publish --access public
pnpm --dir packages/scribo-markdown publish --access public
pnpm --dir packages/scribo publish --access public
pnpm --dir apps/office publish --access public
```

For a first publish of a new package, run only its line, from the version
pull request's branch (see [npm trusted publishing](#npm-trusted-publishing)),
and add `--no-git-checks`: by default pnpm refuses to publish from any branch
but `main`, and that branch is `changeset-release/main`. For example:

```bash
pnpm --dir packages/scribo-core publish --access public --no-git-checks
```

A line for a version that is already on npm fails without harm.

Publish with `pnpm publish`, not `npm publish`: only pnpm replaces the
`workspace:^` ranges between the packages with real versions.

A manual publish gets no provenance attestation, and creates neither a git tag
nor a GitHub release, so tag the commit yourself afterwards.

## The deprecated `@eventuras/scribo`

The editor was published as `@eventuras/scribo` until 0.10.8 and is
`@eventuras/scribo-markdown` from 0.11.0. The old name lives on in
`packages/scribo` as a thin package with the same entry points, each
re-exporting the new one, so apps keep working until they switch. It has no
changes of its own. It depends on the exact version of
`@eventuras/scribo-markdown` it was built with, because its `style.css` is a
copy of that version's stylesheet: a looser range could load a newer editor
with older styles. So every release of `@eventuras/scribo-markdown` gives it a
patch release too, which Changesets plans on its own.

npm marks a package deprecated on the registry, not in `package.json`. After
the first release under the new name, and again after every later release
(that is, after every release of the editor), run:

```bash
npm deprecate @eventuras/scribo "Renamed to @eventuras/scribo-markdown. Install that instead; the exports are the same."
```

It marks every version published so far; a version published later is not
deprecated until the command runs again.

## Workflow trigger

`.github/workflows/scribo-release.yml` runs on every push to `main` and decides
what to do on its own: pending changesets produce a version pull request, and a
version that is ahead of npm produces a publish.

It follows the [trusted publishing setup](https://changesets.dev/guide/automating#trusted-publishing)
from the Changesets docs. A `select-mode` job picks one of two paths: `version`
opens the version pull request, or `pack` builds and packs the tarballs that
`publish` then uploads. Only `publish` can mint the npm OIDC token, and it never
builds or runs dependency install scripts — keep it that way when editing the
workflow.

## Docs site

The docs site is built with [lectio](https://github.com/losol/lectio-docs) from
`docs.config.ts`: the pages in `docs/`, and the `README.md` of each package
under `/packages`. It is not released with the packages. CI checks that it builds, and a
workflow of its own deploys it; see [Deploying](#deploying).

```bash
pnpm docs:dev           # lectio's dev server, for the text
pnpm docs:build         # the whole site, in ./dist
pnpm docs:screenshots   # retake the pictures in docs/images
```

`pnpm docs:build` runs `scripts/build-docs.mjs`: `lectio build`, then the images
the pages show, then the demos built under `/demo/markdown/`, `/demo/chords/`,
`/demo/notation/` and `/demo/books/`, and last a `404.html`. To look at the result, serve `dist` with
any static file server, such as `npx serve dist`.

`pnpm docs:dev` shows the pages without their images and demos: lectio collects
Markdown only, and those are added by the build. The Markdown is collected when
the server starts, so restart it to see an edit.

`pnpm docs:screenshots` builds the demos and takes the pictures in Chromium
through Playwright, which is not a dependency of this repository: the script
takes it from wherever Node finds it (set `NODE_PATH` if need be). Commit the
pictures it writes.

### Deploying

`.github/workflows/docs-deploy.yml` builds the site and deploys it to the
Cloudflare Pages project `scribo-docs`, at <https://scribo-docs.pages.dev>. It
runs on a push to `main` that touches what the site is built from (`docs/`,
`docs.config.ts`, `packages/`, the build scripts, the dependencies or the
workflow itself), and can be started by hand from the Actions tab. Pull
requests are not deployed.

It needs two secrets, `CLOUDFLARE_API_TOKEN` (a token with the "Cloudflare
Pages — Edit" permission) and `CLOUDFLARE_ACCOUNT_ID`. Both are organization
secrets in `losol`; nothing is stored in this repository. The job runs in a
GitHub environment named `site`.

The workflow creates the Pages project on its first run if it does not exist.
A custom domain is added in the Cloudflare dashboard, under the project's
**Custom domains** tab; nothing in this repository names one.

To deploy by hand, or to another static host: the build command is
`pnpm docs:build` and the output directory is `dist`.
