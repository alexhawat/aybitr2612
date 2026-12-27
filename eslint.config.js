// Lint rules, size limits and import boundaries. See CONTRIBUTING.md.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import comments from '@eslint-community/eslint-plugin-eslint-comments';

/** Size and complexity limits for source files. */
const limits = {
  'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
  'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
  complexity: ['error', 12],
  'max-depth': ['error', 3],
  'max-params': ['error', 4],
  'max-nested-callbacks': ['error', 3],
};

/** Modules that pure code in src/lib must not import. */
const impure = [
  { group: ['@mastra/*', 'mastra'], message: 'src/lib stays free of Mastra.' },
  { group: ['ai', '@ai-sdk/*'], message: 'src/lib makes no model calls.' },
  {
    group: ['node:http', 'node:https', 'node:child_process', 'http', 'https', 'child_process'],
    message: 'src/lib makes no network or process calls.',
  },
  { group: ['**/mastra/**'], message: 'src/lib does not depend on the Mastra layer.' },
  { group: ['**/local/**'], message: 'src/local is for local testing only.' },
];

export default tseslint.config(
  { ignores: ['node_modules/', 'out/', 'coverage/', '.mastra/', 'dist/', 'tests/fixtures/lint/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { '@eslint-community/eslint-comments': comments },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // A disable comment must say why: `-- reason`.
      '@eslint-community/eslint-comments/require-description': 'error',
      '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
    },
  },
  { files: ['src/**/*.ts', 'scripts/**/*.ts'], rules: limits },
  // Pure modules. kb.ts and kb-server.ts are the two files allowed to do I/O.
  {
    files: ['src/lib/**/*.ts'],
    ignores: ['src/lib/kb.ts', 'src/lib/kb-server.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: impure }] },
  },
  // The resolver never imports the local-only transport statically.
  {
    files: ['src/mastra/**/*.ts', 'src/cli/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [{ group: ['**/local/**'], message: 'Load src/local only through a local entry point.' }],
        },
      ],
    },
  },
  // Exemptions, each with its reason.
  {
    // One file holds every data contract by design.
    files: ['src/lib/schemas.ts'],
    rules: { 'max-lines': 'off' },
  },
  {
    // The rule table is data.
    files: ['src/lib/rules.ts'],
    rules: { 'max-lines': 'off' },
  },
);
