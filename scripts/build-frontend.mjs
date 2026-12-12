import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const outputDirectory = join(projectRoot, 'public');

// CLASS CONNECT is a static browser application. The production artifact is
// the complete frontend; api/ and server/ remain Vercel Function source files.
const frontendEntries = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'social-preview.png',
  'boot',
  'css',
  'fonts',
  'icons',
  'js'
];

rmSync(outputDirectory, { recursive: true, force: true });
mkdirSync(outputDirectory, { recursive: true });

for (const entry of frontendEntries) {
  const source = join(projectRoot, entry);
  if (!existsSync(source)) {
    throw new Error(`Frontend build input is missing: ${entry}`);
  }
  cpSync(source, join(outputDirectory, entry), { recursive: true });
}

const requiredOutputFiles = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'css/styles.css',
  'js/app.js',
  'boot/theme-init.js',
  'fonts/dmsans-var.woff',
  'icons/icon-512.png'
];

for (const file of requiredOutputFiles) {
  const output = join(outputDirectory, file);
  if (!existsSync(output) || !statSync(output).isFile()) {
    throw new Error(`Frontend build output is missing: ${file}`);
  }
}

function countFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).reduce(
    (count, entry) => count + (entry.isDirectory() ? countFiles(join(directory, entry.name)) : 1),
    0
  );
}

const outputFileCount = countFiles(outputDirectory);
console.log(`Frontend build complete: ${relative(projectRoot, outputDirectory)}/ (${outputFileCount} files)`);
console.log('Production entrypoint: public/index.html');
