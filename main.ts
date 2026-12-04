// LaunchScope's reproducible build: sealed snapshot in, offline research dossier out.
// The grader runs this file with Node 22 and provides no network, package install, or shell.

import {
  copyFileSync as copyFile,
  existsSync as exists,
  mkdirSync as makeDirectory,
  readFileSync as readFile,
  readdirSync as readDirectory,
  statSync as fileStatus,
  writeFileSync as writeFile,
} from 'node:fs';
import { join as pathJoin } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const sourceBudget = 65_536;
const picturePolicy = { max: 4, max_bytes: 524_288 };
const safePictureName = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Read PNG or JPEG dimensions so a locally valid image cannot fail the competition's visual gate. */
function pictureDimensions(filename: string): { width: number; height: number } | null {
  const bytes = readFile(filename);
  if (bytes.length >= 24 && bytes.subarray(1, 4).toString('ascii') === 'PNG') {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset++; continue; }
      const marker = bytes[offset + 1]!;
      if (marker === 0xd8 || marker === 0xd9) { offset += 2; continue; }
      const length = bytes.readUInt16BE(offset + 2);
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
        return { width: bytes.readUInt16BE(offset + 7), height: bytes.readUInt16BE(offset + 5) };
      }
      if (length < 2) break;
      offset += length + 2;
    }
  }
  return null;
}

/** Read `--flag value` or `--flag=value` without pulling in a command-line package. */
function option(flag: string, defaultValue: string): string {
  const separate = process.argv.indexOf(`--${flag}`);
  if (separate !== -1 && process.argv[separate + 1]) return process.argv[separate + 1]!;
  const inline = process.argv.find((part) => part.startsWith(`--${flag}=`));
  return inline ? inline.substring(flag.length + 3) : defaultValue;
}

/** Stop with a concise entrant-facing message and a stable nonzero exit code. */
function refuse(message: string, code = 1): never {
  process.stderr.write(`launchscope: ${message}\n`);
  process.exit(code);
}

/** Copy only regular, visible files; the artifact is deliberately flat and auditable. */
function mirrorFlatDirectory(source: string, destination: string): string[] {
  if (!exists(source)) return [];
  makeDirectory(destination, { recursive: true });
  const copied: string[] = [];
  for (const filename of readDirectory(source).sort()) {
    if (filename.startsWith('.')) continue;
    const candidate = pathJoin(source, filename);
    if (!fileStatus(candidate).isFile()) continue;
    copyFile(candidate, pathJoin(destination, filename));
    copied.push(filename);
  }
  return copied;
}

const requestedInput = option('input', '/input');
const snapshotFile = requestedInput.endsWith('.json')
  ? requestedInput
  : pathJoin(requestedInput, 'snapshot.json');
if (!exists(snapshotFile)) {
  refuse(`snapshot not found at ${snapshotFile}; use --input <snapshot.json|directory>`, 2);
}

const artifactDirectory = option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = parseSnapshot(readFile(snapshotFile, 'utf8'));
const result = buildRadar(snapshot);
const invalidBoard = boardIssue(result.board, snapshot);
if (invalidBoard) refuse(`generated board is invalid: ${invalidBoard}`);

makeDirectory(artifactDirectory, { recursive: true });
writeFile(
  pathJoin(artifactDirectory, 'board.json'),
  `${JSON.stringify({ rows: result.board })}\n`,
);
writeFile(pathJoin(artifactDirectory, 'data.js'), dataScript(result.radar));

const dashboardFiles = mirrorFlatDirectory(
  pathJoin(projectRoot, 'dashboard'),
  pathJoin(artifactDirectory, 'dashboard'),
);
if (dashboardFiles.length !== 3) {
  refuse(`dashboard must contain exactly 3 files; found ${dashboardFiles.length}`);
}

const screenshotFiles = mirrorFlatDirectory(
  pathJoin(projectRoot, 'screenshots'),
  pathJoin(artifactDirectory, 'screenshots'),
);
if (screenshotFiles.length < 3 || screenshotFiles.length > picturePolicy.max) {
  refuse(`screenshots must contain 3 or 4 images; found ${screenshotFiles.length}`);
}
for (const filename of screenshotFiles) {
  if (!safePictureName.test(filename)) refuse(`unsafe screenshot filename: ${filename}`);
  const bytes = fileStatus(pathJoin(projectRoot, 'screenshots', filename)).size;
  if (bytes > picturePolicy.max_bytes) refuse(`${filename} exceeds the 512 KiB image cap`);
  const dimensions = pictureDimensions(pathJoin(projectRoot, 'screenshots', filename));
  if (!dimensions) refuse(`${filename} is not a readable PNG or JPEG`);
  const longSide = Math.max(dimensions.width, dimensions.height);
  const shortSide = Math.min(dimensions.width, dimensions.height);
  if (longSide > 1_440 || shortSide < 800) refuse(`${filename} is ${dimensions.width}×${dimensions.height}; images require a long side at most 1440px and a short side at least 800px`);
}

const dossierOptions = {
  text_max_bytes: sourceBudget,
  screenshots: picturePolicy,
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
};
writeFile(
  pathJoin(artifactDirectory, 'dossier.json'),
  buildDossier(artifactDirectory, dossierOptions),
);

process.stdout.write(
  `launchscope: scored ${result.board.length} protocols from ${snapshot.protocols.length}; ` +
    `covered ${snapshot.watchlist.length}/${snapshot.watchlist.length} required watchlist entries\n` +
    `launchscope: wrote board, offline dashboard, ${screenshotFiles.length} screenshots, and dossier to ${artifactDirectory}\n`,
);
