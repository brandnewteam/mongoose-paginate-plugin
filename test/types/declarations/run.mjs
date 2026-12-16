import { execFileSync, execSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const tsc = require.resolve('typescript/bin/tsc');
// Find the build beside this file, whatever the current directory is.
const packageRoot = fileURLToPath(new URL('../../../', import.meta.url));
// Pin both ends of each regression independently of the installed peer.
const versions = ['8.0.0', '8.24.14', '9.0.0', '9.13.5'];
const root = mkdtempSync(join(tmpdir(), 'paginate-declarations-'));

// npm exposes its own CLI to the scripts it runs. Use the npm on PATH when
// this file is started directly or through another package manager.
function install(cwd, packages) {
  const args = ['install', '--no-save', '--ignore-scripts', '--no-audit', '--no-fund', ...packages];
  const cli = process.env.npm_execpath;
  if (cli?.endsWith('npm-cli.js')) execFileSync(process.execPath, [cli, ...args], { cwd, stdio: 'inherit' });
  else execSync(`npm ${args.join(' ')}`, { cwd, stdio: 'inherit' });
}

function compile(cwd, args) {
  execFileSync(process.execPath, [
    tsc, '--strict', '--module', 'NodeNext', '--target', 'ES2022',
    '--types', 'node', '--skipLibCheck', 'false', ...args,
  ], { cwd, stdio: 'inherit' });
}

// Exercise both package export conditions with the same assertions.
function fixtures(dir, name) {
  const source = readFileSync(new URL(`./${name}.mts`, import.meta.url), 'utf8');
  return ['m', 'c'].map(format => {
    const file = join(dir, `${name}.${format}ts`);
    writeFileSync(file, source.replace('./library.mjs', `./library.${format}js`));
    return file;
  });
}

try {
  for (const version of versions) {
    console.log(`Emitting declarations with Mongoose ${version}`);
    const cwd = join(root, version);
    mkdirSync(cwd);
    writeFileSync(join(cwd, 'package.json'), '{"private":true}');
    install(cwd, [`mongoose@${version}`, '@types/node@22']);

    // Copy the same build into each project so its peer resolves locally.
    const plugin = join(cwd, 'node_modules', 'mongoose-paginate-plugin');
    cpSync(join(packageRoot, 'dist'), join(plugin, 'dist'), { recursive: true });
    cpSync(join(packageRoot, 'package.json'), join(plugin, 'package.json'));
    compile(cwd, ['--declaration', '--emitDeclarationOnly', '--outDir', 'out', ...fixtures(cwd, 'library')]);
  }

  for (const version of versions) {
    console.log(`Reading declarations from ${versions.join(', ')} with Mongoose ${version}`);
    const cwd = join(root, version);
    const inputs = versions.flatMap(producer => {
      // Only declarations travel between projects. Resolve relative imports
      // beside the copies, away from the emitting sources and dependencies.
      const dir = join(cwd, 'from', producer);
      cpSync(join(root, producer, 'out'), dir, { recursive: true });
      return fixtures(dir, 'consumer');
    });
    compile(cwd, ['--noEmit', ...inputs]);
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
