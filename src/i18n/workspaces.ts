import { locale } from './locale';

const labels = {
  application: ['Application appearance', 'Giao diện ứng dụng'],
  device: ['Device settings', 'Cài đặt bàn phím'],
  connection: ['Connection and capabilities', 'Kết nối và khả năng hỗ trợ'],
  localData: ['Configuration and local data', 'Cấu hình và dữ liệu cục bộ'],
  draftDirty: ['Unsaved draft', 'Bản nháp chưa lưu'],
  draftClean: ['Draft · not saved', 'Bản nháp · chưa lưu'],
} as const;

/** Presentation labels share the existing locale preference; they own no settings state. */
export function workspaceText(key: keyof typeof labels): string {
  return labels[key][locale.value === 'en' ? 0 : 1];
}
