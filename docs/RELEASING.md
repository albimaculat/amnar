# Releasing the npm packages

Three packages are public on npm: `@amnar/core`, `@amnar/web`, `@amnar/react-native`. They share
one version and are staged together by `.github/workflows/publish.yml`, with npm provenance,
then approved by a maintainer.
The other workspace packages and the apps stay private.

## Release

1. Set the new version in `packages/core`, `packages/web` and `packages/react-native`
   (`package.json`, same version everywhere; `workspace:*` dependencies are rewritten on pack).
2. Check locally: `pnpm build:packages`, then `node scripts/publish-packages.mts --dry-run`.
3. Commit, then tag and push: `git tag -a v0.2.0 -m v0.2.0 && git push origin v0.2.0`.
4. The workflow checks that the tag matches the versions, typechecks, tests, builds and **stages**
   the three packages on npm with provenance (`npm stage publish`).
5. **Approve them** with 2FA: npmjs.com → your avatar → **Staged Packages** → Approve each one
   (core first), or `npm stage list` then `npm stage approve <stage-id>` locally. Only then are they
   public.

npm no longer lets CI publish directly past 2FA, so every release waits for this approval.
Versions already published are skipped by the workflow. A manual run (Actions → Publish packages
→ Run workflow) is a dry run by default.

## One-time setup

1. **GitHub environment `npm`** (Settings → Environments).
2. **Token for staging.** A granular npm token with **Read and write (stage only)** on the
   `@amnar` scope, stored as the `NPM_TOKEN` secret of the `npm` environment. Stage-only is enough:
   the token can never publish on its own.
3. **Optional, then: trusted publishing** instead of the token. On npmjs.com, for each package
   (once it exists): Settings → Trusted publishing → GitHub Actions, repository
   `albimaculat/amnar`, workflow `publish.yml`, environment `npm`. Then delete the `NPM_TOKEN`
   secret and revoke the token; staging uses short-lived OIDC credentials from then on.

npm only signs provenance for public repositories.

## What is published

`pnpm pack` per package: `dist/` (one ESM file and bundled type declarations, built by tsdown),
`README.md` and `LICENSE`. Inside the monorepo, `exports` points at the TypeScript sources;
`publishConfig` swaps in `dist/` on pack.
