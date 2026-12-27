# Contributing

How changes reach `main`, and the checks they pass on the way.

## Branch flow

```
work branch  --pull request, squash-->  test  --pull request, merge commit-->  main
```

- **`main`** is what gets submitted. Nothing is pushed to it directly.
- **`test`** is the integration branch. Every work pull request targets `test`.
- **Only `test` may be merged into `main`.** A pull request into `main` from any other branch fails the `Merge source (test only)` check.
- Into `test`, squash. From `test` into `main`, use a merge commit: a squash would make the two branches diverge after every promotion.
- After a promotion, `main` has one merge commit that `test` does not. That is expected. The `main` ruleset therefore does not require the pull request to be up to date with `main`; the `test` ruleset does require work branches to be up to date with `test`.

## Checks

Run everything locally with one command. It needs no network and no credentials.

```bash
npm run ci
```

It runs, in order: `lint`, `format:check`, `typecheck`, `coverage` (which runs the tests), `check:markers` and `check:coverage`.

| Pull request into | Workflow | Jobs | Required checks |
| --- | --- | --- | --- |
| `test` | `.github/workflows/ci-test.yml` | checks, workflow lint | `CI gate`, `mergeCraft review` |
| `main` | `.github/workflows/ci-main.yml` | the above plus secret scan, fresh clone, docs links, dependency audit | `Release gate`, `Merge source (test only)` |

The required checks are enforced by the rulesets in `.github/rulesets/`, which an administrator applies through the GitHub API.

```bash
gh api -X POST repos/alexhawat/aybitr2612/rulesets --input .github/rulesets/protect-main.json
```

```bash
gh api -X POST repos/alexhawat/aybitr2612/rulesets --input .github/rulesets/protect-test.json
```

Apply `protect-test` only once `mergeCraft review` has passed on a pull request, because it makes that check required.

## Review

Pull requests into `test` and `main` trigger mergeCraft automatically when opened, reopened, marked ready or updated. Wait for the review and CI before merging. Only `test` currently requires the review in branch protection. The repository's **Owner-only mergeCraft reviews** Actions policy permits only `alexhawat` to trigger `.github/workflows/mergecraft.yml` through `pull_request_target` or `workflow_dispatch`. The policy leaves other workflows unchanged.

On a pull request, mergeCraft waits for the CI jobs, posts inline comments and a summary, and fails when it would not approve.

- **Into `main`** the workflow pins `opencode-go/deepseek-v4.1-flash` with `OPENCODE_GO_API_KEY`. It withholds the Anthropic key and disables the SDK fallback. Missing credentials fail the run. The main review token target is 3 million including cached context. Test retains the action default of 2 million. Both keep the existing cost and timeout limits.
- **Into `test`** Claude Sonnet 5.5 runs first. DeepSeek Flash is the backup for a missing Anthropic key or retryable failure. Automatic reviews can also use the optional OpenAI SDK backup on infrastructure failure.
- Keep the `opencode-go` provider at `envIndex: 9` in `.mergecraft/config.yaml`. The workflow maps the Go secret to `LLM_PROVIDER_9_API_KEY`.
- GitHub loads the automatic workflow from `main`. To review the promotion that introduces this workflow, dispatch the reviewed version from `test`.
- Its settings are in `.mergecraft/config.yaml`, also read from `main`. `trust.selfReview: full` lets a same-repository pull request reach a passing verdict; without it every run ends `neutral`, which blocks. The reviewer cannot push, run commands, approve or merge.

### Request a manual review

In **Actions → mergeCraft → Run workflow**, select `main` and enter the PR number. The equivalent CLI command for an example PR is:

```sh
gh workflow run mergecraft.yml --ref main -f pr_number=123
```

Only the owner can dispatch from `main` or `test`. The destination of the open, ready, same-repository PR selects the model. The workflow loads the current head from GitHub and supplies the structured PR event to mergeCraft. The evidence packet and approval check must agree for that run and commit. Missing approval evidence, incomplete coverage or a changed target blocks approval. Re-run against the latest PR number after updates.

## Size and complexity limits

These are lint errors in `src/` and `scripts/`.

| Rule | Limit |
| --- | --- |
| Lines per file | 300 |
| Lines per function | 60 |
| Cyclomatic complexity | 12 |
| Nesting depth | 3 |
| Parameters | 4 |
| Nested callbacks | 3 |

Blank lines and comments do not count. Test files are not limited.

When a limit is hit, split the function or the file. A limit is a prompt to look, not a target to game.

### Exemptions

Exemptions live in `eslint.config.js`, each with its reason. There are two:

| File | Exempt from | Reason |
| --- | --- | --- |
| `src/lib/schemas.ts` | lines per file | One file holds every data contract by design |
| `src/lib/rules.ts` | lines per file | The rule table is data |

To add one, add it to `eslint.config.js` with a reason and add a row here. Do not turn a rule off globally.

A single line can be exempted with a reason in the same comment:

```ts
// eslint-disable-next-line complexity -- one branch per rule reason, clearer in one place
```

A disable comment without a reason is itself an error.

## Import boundaries

- Code in `src/lib` is pure. It may not import Mastra, a model SDK, the network, child processes, `src/mastra/` or `src/local/`. The two exceptions are `src/lib/kb.ts` and `src/lib/kb-server.ts`, which do I/O.
- `src/local/` holds the local-testing-only subscription transport. The resolver (`src/mastra/`, `src/cli/`) may not import it statically.

## Coverage

The fresh-clone job runs `npm ci`, `npm test` and `npm run resolve -- data/tickets.json --tiers 1 --offline-kb`. Both the tests and the resolver run without credentials. Use `npm audit --omit=dev` for production dependencies and `npm audit` to include tooling. The scoped override for `readdir-glob@3.0.1` reuses the patched minimatch already in the development tree. Recheck it when upgrading Archiver.

Run `npm run coverage:all` for a separate whole-source report in `coverage/all/`. It does not update the baseline.

Coverage of `src/lib` is a ratchet: it may rise, never fall. The baseline is in `coverage-baseline.json`.

After adding tests, raise the baseline:

```bash
npm run coverage
```

```bash
npx tsx scripts/ci/check-coverage-ratchet.ts --update
```

## Tests first

Wave plans write the failing tests before the code, as `it.fails('name [green after Wn]')`. `npm run check:markers` fails if such a marker is left, so none can reach a pull request.

## Tooling notes

- TypeScript is pinned to 6.0, because `typescript-eslint` does not support TypeScript 7 yet.
- Third-party actions in the workflows are pinned by commit SHA. `actionlint` and `zizmor` check the workflows in CI.
