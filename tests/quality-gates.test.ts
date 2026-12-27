/**
 * Quality gates from plans/0000-quality-gates-wave-plan.md: lint limits and
 * import boundaries, the CI guard scripts, the workflows and the rulesets.
 */
import { existsSync, readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { compareCoverage } from '../scripts/ci/check-coverage-ratchet.js';
import { findMarkers } from '../scripts/ci/check-markers.js';
import { findBrokenLinks } from '../scripts/ci/check-links.js';

const lines = (n: number) => Array.from({ length: n }, (_, i) => `  const v${i} = ${i};`).join('\n');
const fn = (bodyLines: number) => `export function f() {\n${lines(bodyLines)}\n  return 0;\n}\n`;

async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const eslint = new ESLint({ overrideConfig: [{ rules: { '@typescript-eslint/no-unused-vars': 'off' } }] });
  const [result] = await eslint.lintText(code, { filePath });
  return result!.messages.map((m) => m.ruleId ?? m.message);
}

describe('lint limits [W2]', () => {
  it('reports a function over 60 lines and accepts one at the limit', async () => {
    // fn(n) is n + 3 lines long.
    expect(await ruleIds(fn(58), 'src/lib/sample.ts')).toContain('max-lines-per-function');
    expect(await ruleIds(fn(57), 'src/lib/sample.ts')).not.toContain('max-lines-per-function');
  });

  it('reports a file over 300 lines and accepts one at the limit', async () => {
    const file = (n: number) =>
      Array.from({ length: n }, (_, i) => `export const c${i} = ${i};`).join('\n') + '\n';
    expect(await ruleIds(file(301), 'src/lib/sample.ts')).toContain('max-lines');
    expect(await ruleIds(file(300), 'src/lib/sample.ts')).not.toContain('max-lines');
  });

  it('reports complexity over 12, depth over 3 and more than four parameters', async () => {
    const branches = (n: number) =>
      `export function g(x: number) {\n${Array.from({ length: n }, (_, i) => `  if (x === ${i}) return ${i};`).join('\n')}\n  return -1;\n}\n`;
    expect(await ruleIds(branches(12), 'src/lib/sample.ts')).toContain('complexity');
    expect(await ruleIds(branches(11), 'src/lib/sample.ts')).not.toContain('complexity');
    const deep = (n: number) =>
      `export function h(x: number) {\n${'if (x) {'.repeat(n)} x += 1; ${'}'.repeat(n)}\n  return x;\n}\n`;
    expect(await ruleIds(deep(4), 'src/lib/sample.ts')).toContain('max-depth');
    expect(await ruleIds(deep(3), 'src/lib/sample.ts')).not.toContain('max-depth');
    expect(
      await ruleIds(
        'export function p(a: number, b: number, c: number, d: number, e: number) { return a + b + c + d + e; }\n',
        'src/lib/sample.ts',
      ),
    ).toContain('max-params');
  });

  it('exempts the schemas file and the rule table from the file length limit only', async () => {
    const file = Array.from({ length: 301 }, (_, i) => `export const c${i} = ${i};`).join('\n') + '\n';
    expect(await ruleIds(file, 'src/lib/schemas.ts')).not.toContain('max-lines');
    expect(await ruleIds(file, 'src/lib/rules.ts')).not.toContain('max-lines');
    expect(await ruleIds(fn(59), 'src/lib/schemas.ts')).toContain('max-lines-per-function');
  });

  it('does not apply size limits to test files', async () => {
    expect(await ruleIds(fn(80), 'tests/sample.test.ts')).not.toContain('max-lines-per-function');
  });
});

describe('import boundaries [W2]', () => {
  const imp = (from: string) => `import x from '${from}';\nexport default x;\n`;

  it('keeps Mastra, model SDKs, network and process modules out of src/lib', async () => {
    for (const from of [
      '@mastra/core',
      'ai',
      '@ai-sdk/openai',
      'node:http',
      'node:child_process',
      '../mastra/index.js',
      '../local/subscription.js',
    ]) {
      expect(await ruleIds(imp(from), 'src/lib/sample.ts'), from).toContain('no-restricted-imports');
    }
    expect(await ruleIds(imp('node:fs'), 'src/lib/sample.ts')).not.toContain('no-restricted-imports');
    expect(await ruleIds(imp('zod'), 'src/lib/sample.ts')).not.toContain('no-restricted-imports');
  });

  it('lets the two I/O modules use the network', async () => {
    expect(await ruleIds(imp('node:http'), 'src/lib/kb-server.ts')).not.toContain('no-restricted-imports');
  });

  it('keeps the resolver from importing src/local statically', async () => {
    expect(await ruleIds(imp('../../local/subscription.js'), 'src/mastra/agents/sample.ts')).toContain(
      'no-restricted-imports',
    );
    expect(await ruleIds(imp('../local/subscription.js'), 'src/cli/sample.ts')).toContain(
      'no-restricted-imports',
    );
    const dynamic = "export const load = () => import('../local/subscription.js');\n";
    expect(await ruleIds(dynamic, 'src/cli/sample.ts')).not.toContain('no-restricted-imports');
  });

  it('requires a reason on every disable comment', async () => {
    const bare = '// eslint-disable-next-line no-console\nconsole.log(1);\n';
    const reasoned = '// eslint-disable-next-line no-console -- prints the summary table\nconsole.log(1);\n';
    expect(await ruleIds(bare, 'src/lib/sample.ts')).toContain(
      '@eslint-community/eslint-comments/require-description',
    );
    expect(await ruleIds(reasoned, 'src/lib/sample.ts')).not.toContain(
      '@eslint-community/eslint-comments/require-description',
    );
  });
});

describe('coverage ratchet [W2]', () => {
  const baseline = { lines: 80, branches: 70 };

  it('fails when either percentage drops', () => {
    expect(compareCoverage(baseline, { lines: 79.5, branches: 70 }).ok).toBe(false);
    expect(compareCoverage(baseline, { lines: 80, branches: 69 }).ok).toBe(false);
  });

  it('passes when coverage holds or rises', () => {
    expect(compareCoverage(baseline, { lines: 80, branches: 70 }).ok).toBe(true);
    expect(compareCoverage(baseline, { lines: 91, branches: 75 }).ok).toBe(true);
  });
});

describe('guard scripts [W3]', () => {
  it('finds a red-test marker and ignores a plain it.fails', () => {
    // Built from parts so this file does not itself contain a marker.
    const fails = (who: string, name: string) => `${who}.fails('${name}', () => {});`;
    const tag = (wave: number) => `[green after W${wave}]`;
    expect(findMarkers(fails('it', `parses headers ${tag(3)}`))).toHaveLength(1);
    expect(findMarkers(fails('test', `x ${tag(2)}`))).toHaveLength(1);
    expect(findMarkers(fails('it', 'known upstream bug'))).toHaveLength(0);
    expect(findMarkers(`it('mentions ${tag(2)} in a name', () => {});`)).toHaveLength(0);
  });

  it('finds a relative link whose target is missing', () => {
    const exists = (p: string) => p === 'docs/ARCHITECTURE.md';
    const text = '[a](ARCHITECTURE.md) [b](MISSING.md#part) [c](https://example.com) [d](#top)';
    expect(findBrokenLinks(text, 'docs/README.md', exists)).toEqual(['MISSING.md#part']);
    // A regular expression inside a code span is not a link.
    expect(findBrokenLinks('`[ _](?:DIM|FACT)` and [ok](ARCHITECTURE.md)', 'docs/README.md', exists)).toEqual(
      [],
    );
  });
});

type Workflow = {
  on: Record<string, { branches?: string[] }>;
  permissions: unknown;
  jobs: Record<string, { name: string; needs?: string[]; steps?: { uses?: string; run?: string }[] }>;
};
const workflow = (name: string) => parse(readFileSync(`.github/workflows/${name}`, 'utf8')) as Workflow;

describe('CI workflows [W3]', () => {
  it('runs a fast workflow for test that ends in CI gate', () => {
    const wf = workflow('ci-test.yml');
    expect(wf.on.pull_request!.branches).toEqual(['test']);
    expect(wf.jobs.gate!.name).toBe('CI gate');
    const others = Object.keys(wf.jobs).filter((j) => j !== 'gate');
    expect(wf.jobs.gate!.needs!.sort()).toEqual(others.sort());
    expect(others).not.toContain('secrets');
    expect(others).not.toContain('fresh-clone');
  });

  it('runs a stricter workflow for main that ends in Release gate', () => {
    const wf = workflow('ci-main.yml');
    expect(wf.on.pull_request!.branches).toEqual(['main']);
    expect(wf.jobs.gate!.name).toBe('Release gate');
    const others = Object.keys(wf.jobs).filter((j) => j !== 'gate');
    expect(wf.jobs.gate!.needs!.sort()).toEqual(others.sort());
    for (const job of ['checks', 'workflows', 'secrets', 'fresh-clone', 'docs-links', 'audit'])
      expect(others).toContain(job);
  });

  it('checks the offline reviewer path after a fresh install', () => {
    const commands = workflow('ci-main.yml').jobs['fresh-clone']!.steps!.map((step) => step.run);
    const install = commands.indexOf('npm ci');
    expect(install).toBeGreaterThanOrEqual(0);
    expect(commands.indexOf('npm test')).toBeGreaterThan(install);
    expect(commands.indexOf('npm run resolve -- data/tickets.json --tiers 1 --offline-kb')).toBeGreaterThan(
      install,
    );
  });

  it('names every CI job with the prefix mergeCraft waits for', () => {
    for (const file of ['ci-test.yml', 'ci-main.yml']) {
      const wf = workflow(file);
      for (const [id, job] of Object.entries(wf.jobs))
        if (id !== 'gate') expect(job.name, `${file}:${id}`).toMatch(/^CI \(/);
    }
  });

  it('pins every action by commit and starts from no permissions', () => {
    for (const file of ['ci-test.yml', 'ci-main.yml', 'merge-source.yml']) {
      const wf = workflow(file);
      expect(wf.permissions, file).toEqual(file === 'merge-source.yml' ? {} : { contents: 'read' });
      for (const job of Object.values(wf.jobs))
        for (const step of job.steps ?? []) {
          if (step.uses) expect(step.uses, file).toMatch(/@[0-9a-f]{40}$/);
        }
    }
  });

  it('lets only the test branch merge into main', () => {
    const wf = workflow('merge-source.yml');
    expect(wf.on.pull_request_target!.branches).toEqual(['main']);
    expect(wf.jobs['merge-source']!.name).toBe('Merge source (test only)');
    expect(readFileSync('.github/workflows/merge-source.yml', 'utf8')).toContain('ALLOWED_HEAD: test');
  });
});

type Ruleset = {
  conditions: { ref_name: { include: string[] } };
  rules: {
    type: string;
    parameters?: { allowed_merge_methods?: string[]; required_status_checks?: { context: string }[] };
  }[];
};
const ruleset = (name: string) => JSON.parse(readFileSync(`.github/rulesets/${name}`, 'utf8')) as Ruleset;
const checks = (r: Ruleset) =>
  r.rules
    .find((x) => x.type === 'required_status_checks')!
    .parameters!.required_status_checks!.map((c) => c.context)
    .sort();
const methods = (r: Ruleset) =>
  r.rules.find((x) => x.type === 'pull_request')!.parameters!.allowed_merge_methods;

describe('branch rules and review [W4]', () => {
  it('protects test with CI gate and the mergeCraft review, squash only', () => {
    const r = ruleset('protect-test.json');
    expect(r.conditions.ref_name.include).toEqual(['refs/heads/test']);
    expect(checks(r)).toEqual(['CI gate', 'mergeCraft review']);
    expect(methods(r)).toEqual(['squash']);
  });

  it('protects main with Release gate and the merge-source check, merge commit only', () => {
    const r = ruleset('protect-main.json');
    expect(r.conditions.ref_name.include).toEqual(['~DEFAULT_BRANCH']);
    expect(checks(r)).toEqual(['Merge source (test only)', 'Release gate']);
    expect(methods(r)).toEqual(['merge']);
  });

  it('does not require test to be up to date with main', () => {
    // A promotion adds a merge commit to main that test does not have. Requiring
    // an up-to-date head would block every later promotion.
    const strict = (name: string) =>
      (
        ruleset(name).rules.find((x) => x.type === 'required_status_checks')!.parameters as {
          strict_required_status_checks_policy: boolean;
        }
      ).strict_required_status_checks_policy;
    expect(strict('protect-main.json')).toBe(false);
    expect(strict('protect-test.json')).toBe(true);
  });

  it('forbids deletion and force push on both branches', () => {
    for (const name of ['protect-test.json', 'protect-main.json']) {
      const types = ruleset(name).rules.map((x) => x.type);
      expect(types).toContain('deletion');
      expect(types).toContain('non_fast_forward');
    }
  });

  it('reviews both PR destinations with mergeCraft', () => {
    const wf = workflow('mergecraft.yml');
    expect(wf.on.pull_request_target!.branches).toEqual(['test', 'main']);
    expect(wf.jobs.review!.name).toBe('mergeCraft review');
    expect(existsSync('.github/scripts/sdk_review.py')).toBe(true);
  });

  it('pins DeepSeek for main and keeps the configured chain for test', () => {
    const config = parse(readFileSync('.mergecraft/config.yaml', 'utf8')) as {
      models: string[];
      providers: { label: string; harness: string; envIndex: number }[];
    };
    expect(config.models.slice(0, 2)).toEqual([
      'anthropic/claude-sonnet-5-5',
      'opencode-go/deepseek-v4.1-flash',
    ]);
    const provider = config.providers.find(({ label }) => label === 'opencode-go');
    expect(provider).toMatchObject({ harness: 'opencode', envIndex: 9 });
    const steps = workflow('mergecraft.yml').jobs.primary!.steps!;
    const reviewer = steps.find(({ uses }) => uses?.startsWith('alexhawat/mergeCraft@'));
    const key = '${{ secrets.OPENCODE_GO_API_KEY }}';
    expect(reviewer).toMatchObject({
      with: {
        model:
          "${{ needs.wait-for-ci.outputs.base == 'main' && 'opencode-go/deepseek-v4.1-flash' || 'anthropic/claude-sonnet-5-5' }}",
        model_pin: "${{ needs.wait-for-ci.outputs.base == 'main' && 'enabled' || 'disabled' }}",
      },
      env: {
        ANTHROPIC_API_KEY:
          "${{ needs.wait-for-ci.outputs.base == 'test' && secrets.ANTHROPIC_API_KEY || '' }}",
        OPENCODE_GO_API_KEY: key,
        [`LLM_PROVIDER_${provider!.envIndex}_API_KEY`]: key,
      },
    });
  });
});
