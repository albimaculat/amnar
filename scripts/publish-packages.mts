// Stages the public @amnar packages on npm, used by .github/workflows/publish.yml.
//
//   node scripts/publish-packages.mts                 stage every package whose version is new
//   node scripts/publish-packages.mts --dry-run       pack and run `npm stage publish --dry-run`
//   node scripts/publish-packages.mts --check-tag v0.1.0
//                                                    fail unless every package is at 0.1.0
//
// Each package is packed with pnpm (which rewrites `workspace:*` and applies publishConfig), then
// staged with `npm stage publish`: npm no longer lets CI publish directly past 2FA, so a staged
// version goes live only after a maintainer approves it with 2FA (npmjs.com → Staged Packages,
// or `npm stage approve <id>`). Already published versions are skipped. Runs on Node's built-in
// TypeScript.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/** Publish order: dependencies first. */
const PACKAGES = ['packages/core', 'packages/web', 'packages/react-native'];
const OUT = '.release';

type Manifest = { name: string; version: string };

function readManifest(dir: string): Manifest {
  const raw: unknown = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'name' in raw &&
    'version' in raw &&
    typeof raw.name === 'string' &&
    typeof raw.version === 'string'
  ) {
    return { name: raw.name, version: raw.version };
  }
  throw new Error(`${dir}/package.json has no name or version`);
}

function isPublished({ name, version }: Manifest): boolean {
  try {
    execFileSync('npm', ['view', `${name}@${version}`, 'version'], { stdio: 'pipe' });
    return true;
  } catch {
    return false; // npm exits non-zero for an unknown package or version
  }
}

function checkTag(tag: string) {
  const wanted = tag.replace(/^v/, '');
  const wrong = PACKAGES.map(readManifest).filter((m) => m.version !== wanted);
  for (const m of wrong) console.error(`${m.name} is at ${m.version}, tag says ${wanted}`);
  if (wrong.length) process.exit(1);
  console.log(`all packages at ${wanted}`);
}

function publish(dryRun: boolean) {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT);
  for (const dir of PACKAGES) {
    const manifest = readManifest(dir);
    const label = `${manifest.name}@${manifest.version}`;
    if (!dryRun && isPublished(manifest)) {
      console.log(`skip ${label}: already on npm`);
      continue;
    }
    const before = new Set(readdirSync(OUT));
    execFileSync('pnpm', ['pack', '--pack-destination', join(process.cwd(), OUT)], {
      cwd: dir,
      stdio: 'inherit',
    });
    const tarball = readdirSync(OUT).find((f) => !before.has(f));
    if (!tarball) throw new Error(`pnpm pack produced nothing for ${label}`);
    const args = ['stage', 'publish', join(OUT, tarball), '--access', 'public'];
    // Provenance is signed by the CI provider; a local run publishes (or dry-runs) without it.
    if (process.env.GITHUB_ACTIONS === 'true') args.push('--provenance');
    if (dryRun) args.push('--dry-run');
    console.log(`${dryRun ? 'dry run' : 'stage'} ${label}`);
    execFileSync('npm', args, { stdio: 'inherit' });
  }
}

const argv = process.argv.slice(2);
const tagIndex = argv.indexOf('--check-tag');
if (tagIndex >= 0) {
  const tag = argv[tagIndex + 1];
  if (!tag) throw new Error('--check-tag needs a tag, e.g. v0.1.0');
  checkTag(tag);
} else {
  publish(argv.includes('--dry-run'));
}
