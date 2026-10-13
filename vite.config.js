import { defineConfig } from 'vite';
// v3.4 首屏拆包：
// - three 核心单独成 vendor chunk（与 app 并行下载；app 改动时可单独缓存）
// - 花材库（程序建模 + 照片模板）单独成 chunk
// - 后处理（EffectComposer / GTAO / Bokeh / SMAA …）在 src/stage/post.js，只有展台高档才动态加载
// - 扫描花加载器（GLTF / KTX2 / meshopt）仍在 loadScanStem 懒 chunk
// - 意向卡、?fps 统计角标都是点击 / 带参数时才动态加载
export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/')) return 'three';
          if (/\/src\/(flowers-next|plants|geom|photo-templates|templates|texgen|textures)\.js$/.test(id)) return 'flowers';
          if (/\/src\/pilot\/photoPlants\.js$/.test(id)) return 'flowers';
          return undefined;
        },
      },
    },
  },
});
