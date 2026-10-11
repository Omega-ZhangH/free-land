// 演示用花色预设。宿主应按花材类型自己传入；面板不内置这些表。

export const ROSE_PRESETS = [
  { id: 'red', label: '红', color: '#c23b3b', default: true },
  { id: 'pink', label: '粉', color: '#e7a0b4' },
  { id: 'white', label: '白', color: '#f6f3ec' },
  { id: 'champagne', label: '香槟', color: '#e4d0a8' },
  { id: 'yellow', label: '黄', color: '#e3c04a' },
  { id: 'orange', label: '橙', color: '#e07a34' },
  { id: 'purple', label: '紫', color: '#8a5a96' },
  { id: 'bicolor', label: '双色', color: ['#c23b3b', '#f6f3ec'] },
];

export const CALLA_PRESETS = [
  { id: 'white', label: '白', color: '#f7f4ee', default: true },
  { id: 'yellow', label: '黄', color: '#f0d35a' },
  { id: 'pink', label: '粉', color: '#f3b7c6' },
  { id: 'purple', label: '紫', color: '#7d62a8' },
  { id: 'wine', label: '酒红', color: '#7a2740' },
];

export function getDemoPresets(type) {
  if (type === 'rose') return ROSE_PRESETS;
  if (type === 'calla') return CALLA_PRESETS;
  return [];
}