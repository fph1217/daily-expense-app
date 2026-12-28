export const APP_NAME = '每日記帳';
export const CURRENCY = 'HKD';
export const CURRENCY_SYMBOL = '$';
export const STORAGE_KEY = 'daily_expense_ledger_v1';
export const SCHEMA_VERSION = 1;
export const MAX_AMOUNT_CENTS = 999999999; // HK$ 9,999,999.99

export const CATEGORIES = [
  {
    id: 'food',
    label: '餐飲',
    color: '#C86D3B',
    bg: '#F8ECE5',
    icon: `<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M18 3c-2.2 0-4 2.7-4 6 0 2.5 1.1 4.6 2.7 5.5V21h2.6v-6.5C20.9 13.6 22 11.5 22 9c0-3.3-1.8-6-4-6Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
  },
  {
    id: 'transport',
    label: '交通',
    color: '#2F6F8F',
    bg: '#E8F2F7',
    icon: `<rect x="5" y="3" width="14" height="14" rx="3" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M5 10h14M8 21l2-4M16 21l-2-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="8.5" cy="13.5" r="1" fill="currentColor"/><circle cx="15.5" cy="13.5" r="1" fill="currentColor"/>`
  },
  {
    id: 'shopping',
    label: '購物',
    color: '#9C526B',
    bg: '#F6EBF0',
    icon: `<path d="M6 8h12l1 12H5L6 8Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M9 8V6a3 3 0 0 1 6 0v2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>`
  },
  {
    id: 'daily',
    label: '日用品',
    color: '#4F775A',
    bg: '#EAF2EC',
    icon: `<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M4 7.5 12 12l8-4.5M12 12v9" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`
  },
  {
    id: 'entertainment',
    label: '娛樂',
    color: '#7B618C',
    bg: '#F1ECF5',
    icon: `<rect x="3" y="6" width="18" height="12" rx="2.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="m10 9.5 5 2.5-5 2.5v-5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`
  },
  {
    id: 'housing',
    label: '居住水電',
    color: '#8C6B43',
    bg: '#F4EFE8',
    icon: `<path d="M3 10.5 12 3l9 7.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M5 9.5V20h14V9.5M9.5 20v-5.5h5V20" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`
  },
  {
    id: 'health',
    label: '醫療',
    color: '#B84A4A',
    bg: '#F7EAEA',
    icon: `<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M12 9.5v5M9.5 12h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
  },
  {
    id: 'other',
    label: '其他',
    color: '#5E6870',
    bg: '#EEF0F2',
    icon: `<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="8.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="15.5" cy="12" r="1.2" fill="currentColor"/>`
  }
];

export const PAYMENT_METHODS = [
  { id: 'octopus', label: '八達通' },
  { id: 'credit', label: '信用卡' },
  { id: 'cash', label: '現金' },
  { id: 'fps', label: '轉數快 FPS' },
  { id: 'ewallet', label: '電子錢包' }
];

export const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));
export const PAYMENT_MAP = new Map(PAYMENT_METHODS.map((p) => [p.id, p]));

export const DEFAULT_CATEGORY_ID = 'food';
export const DEFAULT_PAYMENT_ID = 'octopus';

export function getCategory(id) {
  return CATEGORY_MAP.get(id) || CATEGORY_MAP.get('other');
}

export function getPaymentMethod(id) {
  return PAYMENT_MAP.get(id) || { id: 'other', label: '其他方式' };
}
