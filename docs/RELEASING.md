# Releasing the npm packages

Three packages are public on npm: `@amnar/core`, `@amnar/web`, `@amnar/react-native`. They share
one version and are published together by `.github/workflows/publish.yml`, with npm provenance.
The other workspace packages and the apps stay private.

## Release

1. Set the new version in `packages/core`, `packages/web` and `packages/react-native`
   (`package.json`, same version everywhere; `workspace:*` dependencies are rewritten on pack).
2. Check locally: `pnpm build:packages`, then `node scripts/publish-packages.mts --dry-run`.
3. Commit, then tag and push: `git tag v0.2.0 && git push origin v0.2.0`.
4. The workflow checks that the tag matches the versions, typechecks, tests, builds and
   publishes. Versions already on npm are skipped, so re-running a failed release is safe.

A manual run (Actions → Publish packages → Run workflow) is a dry run by default.

## One-time setup

1. **GitHub environment `npm`** (Settings → Environments). Optionally require a reviewer, so
   every publish waits for an approval.
2. **First publish with a token.** Create a granular npm token with publish rights on the
   `@amnar` scope and store it as the `NPM_TOKEN` secret of the `npm` environment.
3. **Then switch to trusted publishing.** On npmjs.com, for each of the three packages, add a
   trusted publisher: GitHub Actions, repository `albimaculat/amnar`, workflow `publish.yml`,
   environment `npm`. Then delete the `NPM_TOKEN` secret and revoke the token: publishing uses
   short-lived OIDC credentials from then on.

npm only signs provenance for public repositories, so make the repository public before the first
release.

## What is published

`pnpm pack` per package: `dist/` (one ESM file and bundled type declarations, built by tsdown),
`README.md` and `LICENSE`. Inside the monorepo, `exports` points at the TypeScript sources;
`publishConfig` swaps in `dist/` on pack.
