// 统一测试入口（npm test）：node 单测 + insert-point → vite build → vite preview（空闲端口）→ templates_test.py
// 环境变量：SKIP_BUILD=1 跳过构建；CHROME_PATH 指定浏览器（templates_test.py 读取）。
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { listTestFiles } from './node-test-files.mjs';

// 直接用 node 跑 vite CLI（不经 npx），这样拿到的 pid 就是 vite 本身
const viteCli = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
// 正在运行的前台子进程（node --test / build / python），收到信号时一并结束
const children = new Set();

function run(cmd, args, { env = process.env, capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env, stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' });
    children.add(child);
    child.on('exit', () => children.delete(child));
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

const testFiles = listTestFiles(['tests/unit', 'tests/insert-point']);

let preview;
// preview 用 detached 启动，自成进程组；结束时对整个进程组发信号，vite 派生的子进程也一起退出。
const killPreview = signal => {
  if (!preview || preview.exitCode !== null || preview.signalCode !== null) return;
  try {
    process.kill(-preview.pid, signal);
  } catch {
    try { preview.kill(signal); } catch {}
  }
};
// 先 SIGTERM，最多等 3 秒，还没退出就 SIGKILL。
const stopPreview = () =>
  new Promise(resolve => {
    if (!preview || preview.exitCode !== null || preview.signalCode !== null) return resolve();
    const timer = setTimeout(() => {
      killPreview('SIGKILL');
      resolve();
    }, 3000);
    preview.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    killPreview('SIGTERM');
  });
// 兜底：无论从哪条路径退出（含未捕获异常），同步杀掉 preview 进程组
process.on('exit', () => killPreview('SIGKILL'));

let stopping = false;
const handleSignal = async (signal, code) => {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    try { c.kill(signal); } catch {}
  }
  await stopPreview();
  process.exit(code);
};
process.on('SIGINT', () => handleSignal('SIGINT', 130));
process.on('SIGTERM', () => handleSignal('SIGTERM', 143));
process.on('SIGHUP', () => handleSignal('SIGHUP', 129));

let failed = false;
try {
  console.log('\n== node --test (unit + insert-point) ==');
  if ((await run(process.execPath, ['--test', ...testFiles])).code) throw new Error('node tests failed');

  if (process.env.SKIP_BUILD !== '1') {
    console.log('\n== vite build ==');
    if ((await run(process.execPath, [viteCli, 'build'])).code) throw new Error('vite build failed');
  }

  const port = await freePort();
  const base = `http://localhost:${port}/`;
  console.log(`\n== vite preview on ${base} ==`);
  preview = spawn(process.execPath, [viteCli, 'preview', '--port', String(port), '--strictPort'], {
    stdio: 'inherit',
    detached: true,
  });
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
  await stopPreview();
}
process.exit(failed ? 1 : 0);
