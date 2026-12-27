/**
 * Fails if a red-test marker is left in the tests. Wave plans write failing
 * tests as `it.fails('... [green after Wn]')`; none may reach a pull request.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MARKER = /\b(?:it|test)\.fails\(\s*(['"`])[^'"`]*\[green after W\d+\]/g;

/** Returns each marker found in one file's text. */
export function findMarkers(text: string): string[] {
  return [...text.matchAll(MARKER)].map((match) => match[0]);
}

function main(): void {
  const self = 'quality-gates.test.ts'; // Its fixtures contain marker text on purpose.
  const files = readdirSync('tests', { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.ts') && !file.endsWith(self));
  let found = 0;
  for (const file of files) {
    const markers = findMarkers(readFileSync(join('tests', file), 'utf8'));
    for (const marker of markers) console.error(`tests/${file}: ${marker}`);
    found += markers.length;
  }
  if (found > 0) {
    console.error(
      `${found} red-test marker(s) left. Turn them into plain tests before opening a pull request.`,
    );
    process.exitCode = 1;
    return;
  }
  console.log('No red-test markers.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
