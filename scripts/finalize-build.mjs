import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const cjsDir = join(process.cwd(), 'dist', 'cjs');

// Step 1: Rename dist/cjs/cjs.* -> dist/cjs/index.*
const entryRenames = [
  ['cjs.js', 'index.js'],
  ['cjs.js.map', 'index.js.map'],
  ['cjs.d.ts', 'index.d.ts'],
  ['cjs.d.ts.map', 'index.d.ts.map'],
];

for (const [from, to] of entryRenames) {
  renameSync(join(cjsDir, from), join(cjsDir, to));
}

// Step 2: Convert .js/.d.ts/.map files in dist/cjs to .cjs/.d.cts/.map
const files = readdirSync(cjsDir);

for (const file of files) {
  const fullPath = join(cjsDir, file);

  if (file.endsWith('.js')) {
    const base = file.slice(0, -3);
    const content = readFileSync(fullPath, 'utf8')
      .replace(/(require\(["']\.\/[^"']+)\.js(["']\))/g, '$1.cjs$2')
      .replace(/\/\/# sourceMappingURL=.*\.js\.map/, `//# sourceMappingURL=${base}.cjs.map`);
    writeFileSync(fullPath, content, 'utf8');
    renameSync(fullPath, join(cjsDir, `${base}.cjs`));
  } else if (file.endsWith('.d.ts')) {
    const base = file.slice(0, -5);
    const content = readFileSync(fullPath, 'utf8')
      .replace(/((?:from|import\()\s*["']\.\/[^"']+)\.js(["'])/g, '$1.cjs$2')
      .replace(/\/\/# sourceMappingURL=.*\.d\.ts\.map/, `//# sourceMappingURL=${base}.d.cts.map`);
    writeFileSync(fullPath, content, 'utf8');
    renameSync(fullPath, join(cjsDir, `${base}.d.cts`));
  } else if (file.endsWith('.js.map')) {
    const base = file.slice(0, -7);
    const map = JSON.parse(readFileSync(fullPath, 'utf8'));
    map.file = `${base}.cjs`;
    writeFileSync(fullPath, JSON.stringify(map), 'utf8');
    renameSync(fullPath, join(cjsDir, `${base}.cjs.map`));
  } else if (file.endsWith('.d.ts.map')) {
    const base = file.slice(0, -9);
    const map = JSON.parse(readFileSync(fullPath, 'utf8'));
    map.file = `${base}.d.cts`;
    writeFileSync(fullPath, JSON.stringify(map), 'utf8');
    renameSync(fullPath, join(cjsDir, `${base}.d.cts.map`));
  }
}
