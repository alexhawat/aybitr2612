import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { expect, it } from 'vitest';

type Step = { id: string; run: string; env: Record<string, string>; if: string };
const workflow = parse(readFileSync('.github/workflows/mergecraft.yml', 'utf8')) as {
  jobs: Record<string, { steps: Step[] }>;
  on: { workflow_dispatch: { inputs: Record<string, unknown> } };
};
const step = (id: string) =>
  Object.values(workflow.jobs)
    .flatMap((job) => job.steps)
    .find((s) => s.id === id)!;
const head = 'a'.repeat(40);
const repo = { full_name: 'owner/project' };
const pull = {
  number: 42,
  state: 'open',
  draft: false,
  base: { ref: 'main', repo },
  head: { sha: head, repo },
};

// Exercise the actual workflow scripts with a local API response and no credentials.
function run(id: string, overrides: NodeJS.ProcessEnv = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'review-check-'));
  const output = join(dir, 'out');
  try {
    writeFileSync(output, '');
    const result = spawnSync(
      'bash',
      ['--noprofile', '--norc', '-c', 'gh() { echo "$FIXTURE"; }\n' + step(id).run],
      {
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH,
          GITHUB_OUTPUT: output,
          GITHUB_EVENT_NAME: 'workflow_dispatch',
          GITHUB_REPOSITORY: repo.full_name,
          GITHUB_ACTOR: 'owner',
          GITHUB_TRIGGERING_ACTOR: 'owner',
          OWNER: 'owner',
          GITHUB_REF: 'refs/heads/main',
          PR: '42',
          FIXTURE: JSON.stringify(pull),
          ...overrides,
        },
      },
    );
    return { ...result, stdout: readFileSync(output, 'utf8') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

it('binds only owner dispatches to an eligible live PR', () => {
  expect(workflow.on.workflow_dispatch.inputs).toEqual({
    pr_number: expect.objectContaining({ required: true, type: 'string' }),
  });
  const result = run('target');
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('pr=42\nbase=main\nhead=' + head);
  for (const env of [
    { PR: '42/other' },
    { GITHUB_ACTOR: 'other' },
    { GITHUB_TRIGGERING_ACTOR: 'other' },
    { GITHUB_REF: 'refs/heads/topic' },
    { GITHUB_EVENT_NAME: 'pull_request_target', EXPECTED_HEAD: 'stale', EXPECTED_BASE: 'main' },
  ]) {
    expect(run('target', env).status).not.toBe(0);
  }
  for (const change of [
    { draft: true },
    { state: 'closed' },
    { number: 99 },
    { base: { repo, ref: 'other' } },
    { head: { sha: head, repo: { full_name: 'fork/project' } } },
  ])
    expect(run('target', { FIXTURE: JSON.stringify({ ...pull, ...change }) }).status).not.toBe(0);
});

it('provides a structured PR identity for manual checks and preserves native automatic events', () => {
  const args = { PR_NUMBER: '42', BASE_REF: 'main', CI_STATE: 'complete', CI_FAILED_COUNT: '0' };
  const prompt = (event: string) => run('prompt', { ...args, EVENT_NAME: event }).stdout.split('\n')[1]!;
  const native = prompt('pull_request_target');
  expect(native).toContain('Review pull request #42.');
  expect(JSON.parse(prompt('workflow_dispatch'))).toMatchObject({
    '~mergecraft': true,
    version: '0.1.0',
    prompt: native,
    event: { trigger: 'workflow_dispatch', issue_number: 42, is_pr: true },
  });
  expect(step('gate').if).toBe("env.HAS_AUTH == 'true'");
});

it('requires complete coverage on precisely the reviewed head', () => {
  const valid = { HEAD_SHA: head, REVIEWED_HEAD_SHA: head, COMPLETE: 'true' };
  expect(run('coverage', valid).status).toBe(0);
  expect(run('coverage', { ...valid, REVIEWED_HEAD_SHA: 'other' }).status).not.toBe(0);
  for (const COMPLETE of ['', 'false', 'null', '"true"'])
    expect(run('coverage', { ...valid, COMPLETE }).status).not.toBe(0);
  expect(step('coverage').env.COMPLETE).toContain("evidence_packet || '{}'");
});

it('rejects a stale head, changed destination or unavailable PR before accepting the review', () => {
  const target = { BASE: 'main', HEAD_SHA: head };
  expect(run('current', target).status).toBe(0);
  for (const change of [
    { head: { sha: 'b'.repeat(40), repo } },
    { base: { ref: 'test', repo } },
    { state: 'closed' },
    { draft: true },
  ]) {
    expect(run('current', { ...target, FIXTURE: JSON.stringify({ ...pull, ...change }) }).status).not.toBe(0);
  }
  expect(run('current', { ...target, FIXTURE: '' }).status).not.toBe(0);
});
