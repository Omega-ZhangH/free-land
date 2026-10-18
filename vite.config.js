import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import pkg from './package.json' with { type: 'json' };

function gitInfo() {
  try {
    const commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    const dirty = execSync('git status --porcelain --untracked-files=no', { encoding: 'utf8' }).trim();
    return `${commit}${dirty ? '-dirty' : ''}`;
  } catch {
    return process.env.GIT_COMMIT || 'unknown';
  }
}

function versionAsset(info) {
  return {
    name: 'version-asset',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(info) });
    },
  };
}
// v3.4 首屏拆包：
// - three 核心单独成 vendor chunk（与 app 并行下载；app 改动时可单独缓存）
// - 花材库（程序建模 + 照片模板）单独成 chunk
// - 后处理（EffectComposer / GTAO / Bokeh / SMAA …）在 src/stage/post.js，只有展台高档才动态加载
// - 扫描花加载器（GLTF / KTX2 / meshopt）仍在 loadScanStem 懒 chunk
// - 意向卡、?fps 统计角标都是点击 / 带参数时才动态加载
const commit = gitInfo();
const buildTime = new Date().toISOString();

export default defineConfig({
  base: './',
  define: {
    __APP_COMMIT__: JSON.stringify(commit),
    __APP_BUILD_TIME__: JSON.stringify(buildTime),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [versionAsset({ version: pkg.version, commit, buildTime })],
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/')) return 'three';
          if (/\/src\/(flowers-next|plants|geom|photo-templates|templates|texgen|textures)\.js$/.test(id))
            return 'flowers';
          return undefined;
        },
      },
    },
  },
});
