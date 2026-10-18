// 统一测试入口（npm test）：node 单测 + insert-point → vite build → vite preview（空闲端口）→ templates_test.py
// 环境变量：SKIP_BUILD=1 跳过构建；CHROME_PATH 指定浏览器（templates_test.py 读取）。
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { readdirSync } from 'node:fs';

function run(cmd, args, { env = process.env, capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env, stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' });
    let out = '';
    if (capture) {
      child.stdout.on('data', chunk => {
        process.stdout.write(chunk);
        out += chunk;
      });
    }
    child.on('error', reject);
    child.on('exit', code => resolve({ code: code ?? 1, out }));
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function waitHttp(url, timeoutMs = 60000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const retry = () => {
      if (Date.now() - start > timeoutMs) reject(new Error(`preview did not answer at ${url}`));
      else setTimeout(poll, 250);
    };
    const poll = () => {
      request(url, res => {
        res.resume();
        if (res.statusCode === 200) resolve();
        else retry();
      })
        .on('error', retry)
        .end();
    };
    poll();
  });
}

const testFiles = ['tests/unit', 'tests/insert-point'].flatMap(dir =>
  readdirSync(dir)
    .filter(f => f.endsWith('.mjs'))
    .sort()
    .map(f => `${dir}/${f}`),
);

let preview;
const stopPreview = () => {
  if (preview && preview.exitCode === null) preview.kill('SIGTERM');
};
process.on('SIGINT', () => {
  stopPreview();
  process.exit(130);
});

let failed = false;
try {
  console.log('\n== node --test (unit + insert-point) ==');
  if ((await run('node', ['--test', ...testFiles])).code) throw new Error('node tests failed');

  if (process.env.SKIP_BUILD !== '1') {
    console.log('\n== vite build ==');
    if ((await run('npx', ['vite', 'build'])).code) throw new Error('vite build failed');
  }

  const port = await freePort();
  const base = `http://localhost:${port}/`;
  console.log(`\n== vite preview on ${base} ==`);
  preview = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'inherit' });
  await waitHttp(base);

  console.log('\n== tests/templates_test.py ==');
  const tpl = await run('python3', ['tests/templates_test.py'], {
    env: { ...process.env, IKB_BASE: base },
    capture: true,
  });
  const total = /TOTAL\s+(\d+)\s+FAIL\s+(\d+)/.exec(tpl.out);
  if (tpl.code) throw new Error(`templates_test.py exited ${tpl.code}`);
  if (!total) throw new Error('templates_test.py printed no TOTAL line');
  if (Number(total[2]) > 0) throw new Error(`templates_test.py: ${total[2]} of ${total[1]} failed`);
  console.log('\nall tests passed');
} catch (err) {
  failed = true;
  console.error(`\nFAILED: ${err.message}`);
} finally {
  stopPreview();
}
process.exit(failed ? 1 : 0);
