// Builds the folder that Cloudflare serves (./site), for `wrangler deploy`.
//   /          the TypeScript game (proto-ts/dist)
//   /classic/  the older Python (pygbag) game, when build/web exists
// Cloudflare's dashboard build command still runs pygbag first, so build/web is there in CI.
// Restore the old site: set assets.directory back to "./build/web" in wrangler.jsonc
// and remove the "build" block.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const proto = join(root, 'proto-ts');
const site = join(root, 'site');
const env = { ...process.env, PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1' };
const run = (cmd) => execSync(cmd, { cwd: proto, stdio: 'inherit', env });

if (!existsSync(join(proto, 'node_modules'))) run('npm ci --no-audit --no-fund');
// Deploy gate (docs/acceptance.md, question 32): Cloudflare does not read GitHub's checks, so the unit tests run here
// and a failure stops the build, so nothing is uploaded. SKIP_SITE_TESTS=1 skips them for an emergency deploy.
if (process.env.SKIP_SITE_TESTS !== '1') run('npx vitest run');
run('npm run build');
// Load-size gate (question 29): the built game must stay under 15 MB.
run('node scripts/size-budget.mjs dist 15');

rmSync(site, { recursive: true, force: true });
cpSync(join(proto, 'dist'), site, { recursive: true });

const classic = join(root, 'build', 'web');
if (existsSync(classic)) {
  mkdirSync(join(site, 'classic'), { recursive: true });
  cpSync(classic, join(site, 'classic'), { recursive: true });
  console.log('build-site: old Python game copied to /classic/');
} else {
  console.log('build-site: no build/web, so /classic/ is left out');
}
writeFileSync(join(site, 'build-info.txt'), `built ${new Date().toISOString()}\n`);
console.log('build-site: ./site is ready');
