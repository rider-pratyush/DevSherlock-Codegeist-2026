// Parse unified git diffs into files and hunks.
import type { ChangedFile, Hunk } from './schemas';

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

function stripPrefix(path: string): string {
  return path.replace(/\t.*$/, '').replace(/^"(.*)"$/, '$1').replace(/^[ab]\//, '');
}

export function parseDiff(diff: string): ChangedFile[] {
  const files: ChangedFile[] = [];
  let file: ChangedFile | undefined;
  let hunk: Hunk | undefined;
  let oldLeft = 0;
  let newLeft = 0;

  for (const line of diff.split('\n')) {
    // Counting lines means a removed line such as "--- x" is never read as a file header.
    if (hunk && (oldLeft > 0 || newLeft > 0)) {
      if (line.startsWith('\\')) continue;
      hunk.lines.push(line);
      if (!line.startsWith('+')) oldLeft--;
      if (!line.startsWith('-')) newLeft--;
      continue;
    }
    const git = /^diff --git (?:"?a\/.+?"?) "?b\/(.+?)"?$/.exec(line);
    if (git) {
      file = { path: git[1]!, hunks: [] };
      files.push(file);
      hunk = undefined;
      continue;
    }
    if (!file) continue;
    if (line.startsWith('+++ ') && line !== '+++ /dev/null') {
      file.path = stripPrefix(line.slice(4));
      continue;
    }
    const header = HUNK.exec(line);
    if (header) {
      hunk = {
        oldStart: Number(header[1]), oldLines: Number(header[2] ?? 1),
        newStart: Number(header[3]), newLines: Number(header[4] ?? 1), lines: [],
      };
      oldLeft = hunk.oldLines;
      newLeft = hunk.newLines;
      file.hunks.push(hunk);
    }
  }
  return files;
}
