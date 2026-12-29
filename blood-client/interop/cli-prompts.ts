// Test-only probe of the pinned oracle's public non-secret prompt helpers.
import { acknowledge, choose, CliError, interactive, text } from '../../packages/cli/src/prompts.ts';
import { CliOutput, withOutput } from '../../packages/cli/src/output.ts';

const [mode, ...flags] = process.argv.slice(2);
const presentation = new CliOutput(flags.includes('--json'));
await withOutput(presentation, async () => {
  try {
    const allowed = interactive(flags.includes('--non-interactive'));
    let result: string | boolean;
    if (mode === 'confirm') result = await acknowledge('Continue?', allowed);
    else if (mode === 'choose' || mode === 'empty') {
      const choices = mode === 'empty' ? [] : [
        { name: 'Alpha', value: 'alpha' }, { name: 'Beta', value: 'beta' },
      ];
      result = await choose('Choose item', choices, allowed, 'No fixture choices');
    } else result = await text('Fixture text', allowed, mode === 'default' ? 'fallback' : undefined);
    console.log(`RESULT ${JSON.stringify(result)}`);
  } catch (error) {
    const interrupted = error instanceof Error && error.name === 'ExitPromptError';
    const code = error instanceof CliError ? error.code : (interrupted ? 'INTERRUPTED' : 'OPERATION_FAILED');
    const exitCode = error instanceof CliError ? error.exitCode : (interrupted ? 130 : 2);
    presentation.error(code, error instanceof Error ? error.message : String(error), exitCode);
    process.exitCode = exitCode;
  }
});
