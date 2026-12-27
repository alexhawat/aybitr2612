/** Fails if a relative link in README.md, docs/ or plans/ points at a missing file. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';

const LINK = /\]\(([^)\s]+)\)/g;

/** Returns the relative link targets in `text` that do not exist. */
export function findBrokenLinks(text: string, file: string, exists: (path: string) => boolean): string[] {
  // Code is not prose: a regular expression in a code span can look like a link.
  const prose = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  return [...prose.matchAll(LINK)]
    .map((match) => match[1]!)
    .filter((target) => !/^(?:[a-z]+:|#)/i.test(target))
    .filter((target) => !exists(normalize(join(dirname(file), target.split('#')[0]!))));
}

function markdownFiles(): string[] {
  const inFolder = (folder: string) =>
    readdirSync(folder, { recursive: true })
      .map(String)
      .filter((file) => file.endsWith('.md'))
      .map((file) => join(folder, file));
  return ['README.md', ...inFolder('docs'), ...inFolder('plans')].filter((file) => existsSync(file));
}

function main(): void {
  let broken = 0;
  for (const file of markdownFiles()) {
    for (const target of findBrokenLinks(readFileSync(file, 'utf8'), file, existsSync)) {
      console.error(`${file}: broken link ${target}`);
      broken += 1;
    }
  }
  if (broken > 0) {
    process.exitCode = 1;
    return;
  }
  console.log('All relative links resolve.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
