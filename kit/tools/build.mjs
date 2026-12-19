// Match the emulator's interpreter choice on Windows and Unix.
import { execFileSync } from 'node:child_process';

const python = process.platform === 'win32' ? 'python' : 'python3';
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--preview-only') args.push('redline');
execFileSync(python, ['kit/tools/build.py', ...args], {
  stdio: 'inherit',
});
