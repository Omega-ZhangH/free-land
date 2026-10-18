import { readdirSync } from 'node:fs';

// 枚举目录中的 Node 测试文件，并保持稳定顺序。
export function listTestFiles(dirs) {
  return dirs.flatMap(dir =>
    readdirSync(dir)
      .filter(file => file.endsWith('.mjs'))
      .sort()
      .map(file => `${dir}/${file}`),
  );
}
