#!/usr/bin/env node

// Bundle the extension and the local core workspace for store reviewers.
import { execFileSync } from 'child_process';
import { existsSync, unlinkSync, writeFileSync, mkdtempSync, rmSync, cpSync } from 'fs';
import { join, dirname, basename } from 'path';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const extDir = join(__dirname, '..');
const repoRoot = join(extDir, '..');
const coreDir = join(repoRoot, 'packages', 'core');

const zipName = 'ldns-source.zip';
const zipPath = join(extDir, zipName);

console.log('Packaging source code for AMO review...\n');

if (existsSync(zipPath)) {
  unlinkSync(zipPath);
  console.log(`Removed stale ${zipName}`);
}

const stage = mkdtempSync(join(tmpdir(), 'ldns-source-'));
console.log(`Staging in ${stage}`);

const skip = new Set(['node_modules', 'dist', 'dist-firefox', 'coverage', 'test-results', 'package-lock.json']);

function copy(src, dst) {
  cpSync(src, dst, {
    recursive: true,
    filter: (p) => {
      const name = basename(p);
      return !name.startsWith('.') && !skip.has(name) && !/\.(zip|log|pem|key)$/i.test(name);
    }
  });
}

copy(extDir, join(stage, 'ldns-ext'));
copy(coreDir, join(stage, 'packages', 'core'));

for (const file of ['package-lock.json', 'LICENSE', 'LICENSE-BRAND']) {
  cpSync(join(repoRoot, file), join(stage, file));
}
cpSync(join(extDir, 'SOURCE_BUILD_INSTRUCTIONS.md'), join(stage, 'README-REVIEWER.md'));

const rootPkg = {
  name: 'ldns-source-bundle',
  version: '1.0.0',
  private: true,
  workspaces: ['packages/*', 'ldns-ext'],
  scripts: {
    'build:firefox': 'npm run build:firefox -w ldns-ext',
    'build:chrome': 'npm run build -w ldns-ext',
    test: 'npm test --workspaces --if-present'
  }
};
writeFileSync(join(stage, 'package.json'), JSON.stringify(rootPkg, null, 2) + '\n');

execFileSync('zip', ['-rq', zipPath, '.'], { cwd: stage, stdio: 'inherit' });
rmSync(stage, { recursive: true, force: true });

console.log(`\n✓ Source package created: ${zipName}`);
console.log('\nReviewer instructions (also in README-REVIEWER.md inside the zip):');
console.log('  unzip ldns-source.zip -d ldns');
console.log('  cd ldns');
console.log('  npm ci');
console.log('  npm run build:firefox');
