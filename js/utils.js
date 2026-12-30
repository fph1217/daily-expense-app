import {
  CURRENCY,
  CURRENCY_SYMBOL,
  CATEGORY_MAP,
  PAYMENT_MAP,
  DEFAULT_CATEGORY_ID,
  DEFAULT_PAYMENT_ID,
  MAX_AMOUNT_CENTS,
  SCHEMA_VERSION,
  getCategory,
  getPaymentMethod
} from './constants.js';

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

/**
 * 將金額轉換為整數「分」（cents），避免浮點數誤差
 */
export function toCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    return Math.round((value + Number.EPSILON) * 100);
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/,/g, '');
    if (!cleaned || !/^\d+(\.\d{0,2})?$/.test(cleaned)) return 0;
    const [wholePart, fracPart = ''] = cleaned.split('.');
    const paddedFrac = (fracPart + '00').slice(0, 2);
    return Number(wholePart) * 100 + Number(paddedFrac);
  }
  return 0;
}

/**
 * 將整數「分」轉換為兩位小數金額數字
 */
export function centsToAmount(cents) {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  return safe / 100;
}

/**
 * 格式化顯示金額（例：$1,234.50 或 HK$ 1,234.50）
 */
export function formatCurrencyFromCents(cents, { withCode = false, trimZeroDecimals = false } = {}) {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const formattedWhole = whole.toLocaleString('en-US');
  const numberStr = trimZeroDecimals && frac === '00'
    ? formattedWhole
    : `${formattedWhole}.${frac}`;
  const sign = safe < 0 ? '-' : '';
  return withCode
    ? `${sign}HK$ ${numberStr}`
    : `${sign}${CURRENCY_SYMBOL}${numberStr}`;
}

/**
 * 以本地時區產生 YYYY-MM-DD（避免 UTC 時差造成日期錯誤）
 */
export function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalMonth(date = new Date()) {
  return formatLocalDate(date).slice(0, 7);
}

export function isValidDateString(str) {
  if (typeof str !== 'string') return false;
  const match = DATE_RE.exec(str);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidMonthString(str) {
  if (typeof str !== 'string') return false;
  const match = MONTH_RE.exec(str);
  if (!match) return false;
  const m = Number(match[2]);
  return m >= 1 && m <= 12;
}

export function parseLocalDate(dateStr) {
  if (!isValidDateString(dateStr)) return new Date();
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function shiftMonth(monthKey, delta) {
  if (!isValidMonthString(monthKey)) return formatLocalMonth();
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return formatLocalMonth(dt);
}

export function formatMonthLabel(monthKey) {
  if (!isValidMonthString(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  return `${y}年${m}月`;
}

export function shiftDate(dateStr, deltaDays) {
  if (!isValidDateString(dateStr)) return formatLocalDate();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return formatLocalDate(dt);
}

export function formatFullDateLabel(dateStr) {
  if (!isValidDateString(dateStr)) return dateStr;
  const dt = parseLocalDate(dateStr);
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const weekday = WEEKDAYS_ZH[dt.getDay()];
  return `${y}年${m}月${d}日（週${weekday}）`;
}

export function getDaysInMonth(monthKey) {
  if (!isValidMonthString(monthKey)) return 30;
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function formatDateHeading(dateStr, todayStr = formatLocalDate()) {
  const dt = parseLocalDate(dateStr);
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const weekday = WEEKDAYS_ZH[dt.getDay()];

  const today = parseLocalDate(todayStr);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const yesterdayStr = formatLocalDate(yesterday);

  if (dateStr === todayStr) {
    return { primary: '今天', secondary: `${m}月${d}日（週${weekday}）` };
  }
  if (dateStr === yesterdayStr) {
    return { primary: '昨天', secondary: `${m}月${d}日（週${weekday}）` };
  }
  return { primary: `${m}月${d}日`, secondary: `週${weekday}` };
}

export function generateId() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `exp_${Date.now()}_${rand}`;
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 計算指定月份統計資訊（全部以整數分計算）
 */
export function computeMonthSummary(expenses, monthKey, todayStr = formatLocalDate()) {
  let monthTotalCents = 0;
  let monthCount = 0;
  let todayTotalCents = 0;
  let todayCount = 0;

  for (const item of expenses) {
    const cents = toCents(item.amount);
    if (item.date && item.date.startsWith(monthKey)) {
      monthTotalCents += cents;
      monthCount += 1;
    }
    if (item.date === todayStr) {
      todayTotalCents += cents;
      todayCount += 1;
    }
  }

  const currentMonth = todayStr.slice(0, 7);
  let elapsedDays = getDaysInMonth(monthKey);
  if (monthKey === currentMonth) {
    elapsedDays = Math.max(1, Number(todayStr.slice(8, 10)));
  } else if (monthKey > currentMonth) {
    elapsedDays = 0;
  }

  const dailyAverageCents = elapsedDays > 0 ? Math.round(monthTotalCents / elapsedDays) : 0;

  return {
    monthTotalCents,
    monthCount,
    todayTotalCents,
    todayCount,
    dailyAverageCents,
    elapsedDays
  };
}

/**
 * 按篩選條件過濾紀錄
 */
export function filterExpenses(expenses, {
  monthKey,
  scope = 'month',
  todayStr = formatLocalDate(),
  category = 'all',
  paymentMethod = 'all',
  query = ''
} = {}) {
  const q = query.trim().toLowerCase();

  return expenses.filter((item) => {
    if (scope === 'today') {
      if (item.date !== todayStr) return false;
    } else if (monthKey) {
      if (!item.date || !item.date.startsWith(monthKey)) return false;
    }

    if (category && category !== 'all' && item.category !== category) {
      return false;
    }

    if (paymentMethod && paymentMethod !== 'all' && item.paymentMethod !== paymentMethod) {
      return false;
    }

    if (q) {
      const catLabel = getCategory(item.category).label.toLowerCase();
      const payLabel = getPaymentMethod(item.paymentMethod).label.toLowerCase();
      const note = (item.note || '').toLowerCase();
      const amountText = String(item.amount);
      if (
        !note.includes(q) &&
        !catLabel.includes(q) &&
        !payLabel.includes(q) &&
        !amountText.includes(q)
      ) {
        return false;
      }
    }

    return true;
  });
}

/**
 * 依日期由新到舊分組，同一日按建立時間由新到舊排序
 */
export function groupExpensesByDate(expenses) {
  const map = new Map();

  for (const item of expenses) {
    const key = item.date;
    if (!map.has(key)) {
      map.set(key, { date: key, totalCents: 0, items: [] });
    }
    const group = map.get(key);
    group.items.push(item);
    group.totalCents += toCents(item.amount);
  }

  const groups = Array.from(map.values());
  groups.sort((a, b) => b.date.localeCompare(a.date));
  for (const group of groups) {
    group.items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
  return groups;
}

/**
 * 數字鍵盤輸入狀態更新
 */
export function applyKeypadInput(current, key) {
  const cur = typeof current === 'string' && current.length > 0 ? current : '0';

  if (key === 'clear') return '0';
  if (key === 'backspace') {
    if (cur.length <= 1) return '0';
    const next = cur.slice(0, -1);
    return next === '' ? '0' : next;
  }

  if (key === '.') {
    if (cur.includes('.')) return cur;
    return `${cur}.`;
  }

  if (!/^\d$/.test(key)) return cur;

  if (cur.includes('.')) {
    const [, frac] = cur.split('.');
    if (frac.length >= 2) return cur;
  }

  const next = cur === '0' ? key : `${cur}${key}`;
  if (toCents(next) > MAX_AMOUNT_CENTS) return cur;
  return next;
}

/**
 * CSV 安全欄位跳脫與公式注入防禦
 */
export function escapeCsvCell(value, { neutralizeFormula = false } = {}) {
  let str = value === null || value === undefined ? '' : String(value);
  if (neutralizeFormula && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * 產生含 UTF-8 BOM 的 CSV（確保 Excel／Numbers 正確顯示繁體中文）
 */
export function buildCsvContent(expenses) {
  const sorted = [...expenses].sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  const header = ['日期', '金額(HKD)', '分類', '付款方式', '備註', '建立時間'].join(',');
  const rows = sorted.map((item) => {
    const amountStr = centsToAmount(toCents(item.amount)).toFixed(2);
    const catLabel = getCategory(item.category).label;
    const payLabel = getPaymentMethod(item.paymentMethod).label;
    const createdStr = item.createdAt ? new Date(item.createdAt).toLocaleString('zh-HK', { hour12: false }) : '';
    return [
      escapeCsvCell(item.date),
      escapeCsvCell(amountStr),
      escapeCsvCell(catLabel),
      escapeCsvCell(payLabel),
      escapeCsvCell(item.note || '', { neutralizeFormula: true }),
      escapeCsvCell(createdStr)
    ].join(',');
  });

  return `\uFEFF${[header, ...rows].join('\r\n')}`;
}

/**
 * 建立標準 JSON 備份物件
 */
export function buildBackupPayload(expenses) {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    currency: CURRENCY,
    expenses: [...expenses]
  };
}

/**
 * 驗證並正規化單筆紀錄
 */
export function normalizeExpenseRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const cents = toCents(raw.amount);
  if (!Number.isFinite(cents) || cents <= 0 || cents > MAX_AMOUNT_CENTS) {
    return null;
  }

  const date = isValidDateString(raw.date) ? raw.date : null;
  if (!date) return null;

  const category = CATEGORY_MAP.has(raw.category) ? raw.category : DEFAULT_CATEGORY_ID;
  const paymentMethod = PAYMENT_MAP.has(raw.paymentMethod) ? raw.paymentMethod : DEFAULT_PAYMENT_ID;
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 80) : '';
  const createdAt = Number.isFinite(Number(raw.createdAt)) && Number(raw.createdAt) > 0
    ? Number(raw.createdAt)
    : Date.now();
  const updatedAt = Number.isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) > 0
    ? Number(raw.updatedAt)
    : createdAt;
  const id = typeof raw.id === 'string' && raw.id.trim().length > 0
    ? raw.id.trim().slice(0, 80)
    : generateId();

  return {
    id,
    amount: centsToAmount(cents),
    category,
    paymentMethod,
    date,
    note,
    createdAt,
    updatedAt
  };
}

/**
 * 解析並驗證 JSON 備份檔案內容
 */
export function parseBackupJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: '檔案格式錯誤，無法讀取 JSON 內容。' };
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.expenses)
      ? parsed.expenses
      : null;

  if (!rawList) {
    return { ok: false, error: '找不到有效的記帳資料清單（expenses）。' };
  }

  const valid = [];
  let skipped = 0;
  const seenIds = new Set();

  for (const item of rawList) {
    const normalized = normalizeExpenseRecord(item);
    if (!normalized) {
      skipped += 1;
      continue;
    }
    if (seenIds.has(normalized.id)) {
      skipped += 1;
      continue;
    }
    seenIds.add(normalized.id);
    valid.push(normalized);
  }

  return {
    ok: true,
    expenses: valid,
    skipped,
    schemaVersion: parsed?.schemaVersion ?? 1,
    exportedAt: parsed?.exportedAt ?? null
  };
}

/**
 * 合併現有與匯入紀錄（以 ID 去重）
 */
export function mergeExpenses(existing, incoming) {
  const existingIds = new Set(existing.map((e) => e.id));
  const added = [];
  let duplicates = 0;

  for (const item of incoming) {
    if (existingIds.has(item.id)) {
      duplicates += 1;
      continue;
    }
    existingIds.add(item.id);
    added.push(item);
  }

  return {
    merged: [...existing, ...added],
    addedCount: added.length,
    duplicateCount: duplicates
  };
}
