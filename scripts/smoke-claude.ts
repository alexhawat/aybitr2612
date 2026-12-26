import { cases, checkRole } from './claude-cases.js';

if (!process.env.ANTHROPIC_API_KEY?.trim()) {
  console.error('Export ANTHROPIC_API_KEY to run four billable Claude smoke tests.');
  process.exitCode = 1;
} else {
  for (const test of cases) {
    const label = test.id + ' ' + test.role;
    try {
      await checkRole(test);
      console.log('PASS', label);
    } catch (error) {
      console.error('FAIL', label, error instanceof Error ? error.name : 'unknown error');
      process.exitCode = 1;
    }
  }
}
