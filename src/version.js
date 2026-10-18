// 构建时由 vite.config.js 的 define 注入；node 单测（无 vite）下回退为 'dev'。
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
export const APP_COMMIT = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : 'dev';
export const APP_BUILD_TIME = typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : 'dev';

// package.json 0.3.4 → 页面显示 v3.4
export const APP_DISPLAY_VERSION = (() => {
  const match = /^0\.(\d+)\.(\d+)$/.exec(APP_VERSION);
  return match ? `v${match[1]}.${match[2]}` : `v${APP_VERSION}`;
})();
