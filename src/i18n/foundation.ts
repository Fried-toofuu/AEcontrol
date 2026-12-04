import { locale } from './locale';

const messages = {
  keyboard: ['Keyboard', 'Bàn phím'],
  settings: ['Settings', 'Cài đặt'],
  help: ['Help', 'Trợ giúp'],
  quick: ['Quick Settings', 'Cài đặt nhanh'],
  profiles: ['My Profiles', 'Profile của tôi'],
  actuation: ['Actuation Point', 'Điểm kích hoạt'],
  rapid: ['Rapid Trigger', 'Rapid Trigger'],
  rgb: ['RGB Settings', 'Cài đặt RGB'],
  remap: ['Remap', 'Gán phím'],
  advanced: ['Advanced Keys', 'Phím nâng cao'],
  tools: ['Keyboard tools', 'Công cụ bàn phím'],
  general: ['General Settings', 'Cài đặt chung'],
  switches: ['Switch Selector', 'Chọn switch'],
  device: ['Device controls', 'Điều khiển thiết bị'],
  pending: ['Changes pending', 'Đang chờ đồng bộ'],
  writing: ['Writing and verifying', 'Đang ghi và xác minh'],
  demo: ['Demo · simulated synchronization', 'Demo · đồng bộ mô phỏng'],
} as const;

/** Presentation copy shares the existing reactive locale and never changes stored preferences. */
export function foundationText(key: keyof typeof messages): string {
  return messages[key][locale.value === 'vi' ? 1 : 0];
}
