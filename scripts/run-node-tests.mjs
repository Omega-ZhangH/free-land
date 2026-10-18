import { spawn } from 'node:child_process';
import { listTestFiles } from './node-test-files.mjs';

const dirs = process.argv.slice(2);
const testDirs = dirs.length ? dirs : ['tests/unit', 'tests/insert-point'];
const files = listTestFiles(testDirs);
const child = spawn(process.execPath, ['--test', ...files], { stdio: 'inherit' });
let stopping = false;
const signalExitCodes = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };

// 将终止信号转发给测试进程，并保留标准的 128 + signal 退出码。
for (const [signal, code] of Object.entries(signalExitCodes)) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    if (child.exitCode === null) child.kill(signal);
    setTimeout(() => process.exit(code), 1000).unref();
  });
}

child.on('error', error => {
  console.error(error);
  process.exit(1);
});
child.on('exit', (code, signal) => {
  if (stopping) process.exit(signal ? signalExitCodes[signal] ?? 128 : code ?? 1);
  process.exit(code ?? (signal ? 128 : 1));
});
