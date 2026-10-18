// Node 22 的测试 glob 不会展开目录：`node --test tests/insert-point/` 会把目录本身当成入口文件。
// 本文件是该目录的入口，按文件隔离再跑一遍 *.test.mjs，退出码与单独运行一致。
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => dir + f);
const env = { ...process.env };
delete env.NODE_TEST_CONTEXT;
const result = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit', env });
process.exit(result.status ?? 1);
