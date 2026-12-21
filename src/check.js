import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

for (const dir of ['src', 'test']) {
  for (const name of readdirSync(dir).filter(name => name.endsWith('.js'))) {
    const file = dir + '/' + name;
    execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
    if (/[ \t]+$/m.test(readFileSync(file, 'utf8'))) throw new Error('Trailing whitespace in ' + file);
  }
}
console.log('JavaScript syntax and whitespace OK');
