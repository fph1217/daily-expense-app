import { STORAGE_KEY, SCHEMA_VERSION, CURRENCY } from './constants.js';
import {
  generateId,
  normalizeExpenseRecord,
  mergeExpenses,
  toCents,
  centsToAmount
} from './utils.js';

function readRawState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { schemaVersion: SCHEMA_VERSION, currency: CURRENCY, expenses: [] };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.expenses)) {
      return { schemaVersion: SCHEMA_VERSION, currency: CURRENCY, expenses: [] };
    }
    const expenses = parsed.expenses
      .map((item) => normalizeExpenseRecord(item))
      .filter(Boolean);
    return {
      schemaVersion: SCHEMA_VERSION,
      currency: CURRENCY,
      expenses
    };
  } catch (err) {
    console.warn('讀取本機記帳資料失敗，將使用空清單：', err);
    return { schemaVersion: SCHEMA_VERSION, currency: CURRENCY, expenses: [] };
  }
}

function writeState(expenses) {
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    currency: CURRENCY,
    updatedAt: new Date().toISOString(),
    expenses
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    console.error('儲存至本機失敗：', err);
    return {
      ok: false,
      error: '本機儲存空間已滿或被瀏覽器限制，請先匯出 JSON 備份。'
    };
  }
}

export function loadExpenses() {
  return readRawState().expenses;
}

export function addExpense(input) {
  const now = Date.now();
  const cents = toCents(input.amount);
  const record = normalizeExpenseRecord({
    id: generateId(),
    amount: centsToAmount(cents),
    category: input.category,
    paymentMethod: input.paymentMethod,
    date: input.date,
    note: input.note,
    createdAt: now,
    updatedAt: now
  });

  if (!record) {
    return { ok: false, error: '請輸入有效金額與日期。' };
  }

  const current = loadExpenses();
  const next = [record, ...current];
  const saved = writeState(next);
  if (!saved.ok) return saved;
  return { ok: true, record, expenses: next };
}

export function restoreExpense(record) {
  const normalized = normalizeExpenseRecord(record);
  if (!normalized) return { ok: false, error: '無法復原此筆紀錄。' };
  const current = loadExpenses();
  if (current.some((e) => e.id === normalized.id)) {
    return { ok: true, expenses: current };
  }
  const next = [normalized, ...current];
  const saved = writeState(next);
  if (!saved.ok) return saved;
  return { ok: true, expenses: next };
}

export function updateExpense(id, updates) {
  const current = loadExpenses();
  const idx = current.findIndex((item) => item.id === id);
  if (idx === -1) {
    return { ok: false, error: '找不到要編輯的紀錄。' };
  }

  const existing = current[idx];
  const cents = toCents(updates.amount);
  const updated = normalizeExpenseRecord({
    ...existing,
    ...updates,
    id: existing.id,
    amount: centsToAmount(cents),
    createdAt: existing.createdAt,
    updatedAt: Date.now()
  });

  if (!updated) {
    return { ok: false, error: '請輸入有效金額與日期。' };
  }

  const next = [...current];
  next[idx] = updated;
  const saved = writeState(next);
  if (!saved.ok) return saved;
  return { ok: true, record: updated, expenses: next };
}

export function deleteExpense(id) {
  const current = loadExpenses();
  const target = current.find((item) => item.id === id);
  if (!target) {
    return { ok: false, error: '找不到要刪除的紀錄。' };
  }
  const next = current.filter((item) => item.id !== id);
  const saved = writeState(next);
  if (!saved.ok) return saved;
  return { ok: true, deleted: target, expenses: next };
}

export function importExpenses(incoming, mode = 'merge') {
  const current = loadExpenses();
  if (mode === 'replace') {
    const saved = writeState(incoming);
    if (!saved.ok) return saved;
    return {
      ok: true,
      expenses: incoming,
      addedCount: incoming.length,
      duplicateCount: 0
    };
  }

  const { merged, addedCount, duplicateCount } = mergeExpenses(current, incoming);
  const saved = writeState(merged);
  if (!saved.ok) return saved;
  return {
    ok: true,
    expenses: merged,
    addedCount,
    duplicateCount
  };
}

export function clearAllExpenses() {
  const saved = writeState([]);
  if (!saved.ok) return saved;
  return { ok: true, expenses: [] };
}

export function getStorageStats() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || '';
    const bytes = new Blob([raw]).size;
    const state = readRawState();
    return {
      count: state.expenses.length,
      bytes,
      kbLabel: bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`
    };
  } catch {
    const state = readRawState();
    return { count: state.expenses.length, bytes: 0, kbLabel: '0 B' };
  }
}

export function requestPersistentStorage() {
  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persist().catch(() => {});
  }
}
