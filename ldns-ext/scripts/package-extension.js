#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { build } from 'vite';

const target = process.argv[2];
if (!['chrome', 'firefox'].includes(target)) throw new Error('Expected chrome or firefox');
const firefox = target === 'firefox';
const cwd = firefox ? 'dist-firefox' : 'dist';
const archive = `ldns-${target}.zip`;

await build({ mode: firefox ? 'firefox' : 'production' });
rmSync(archive, { force: true });
execFileSync('zip', ['-Xqr', `../${archive}`, '.', '-x', '*.DS_Store'], { cwd });
console.log(`Built ${cwd} and ${archive}`);
