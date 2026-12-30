import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toCents,
  centsToAmount,
  formatCurrencyFromCents,
  isValidDateString,
  shiftDate,
  formatFullDateLabel,
  shiftMonth,
  formatMonthLabel,
  formatDateHeading,
  computeMonthSummary,
  filterExpenses,
  groupExpensesByDate,
  applyKeypadInput,
  escapeCsvCell,
  buildCsvContent,
  parseBackupJson,
  mergeExpenses
} from '../js/utils.js';

test('toCents 與金額加法避免浮點數誤差', () => {
  assert.equal(toCents('0.1') + toCents('0.2'), 30);
  assert.equal(centsToAmount(toCents(0.1) + toCents(0.2)), 0.3);
  assert.equal(toCents('128.5'), 12850);
  assert.equal(toCents('1,234.56'), 123456);
  assert.equal(toCents('abc'), 0);
  assert.equal(formatCurrencyFromCents(123456), '$1,234.56');
  assert.equal(formatCurrencyFromCents(123456, { withCode: true }), 'HK$ 1,234.56');
});

test('日期驗證與月份切換正確', () => {
  assert.equal(isValidDateString('2026-12-27'), true);
  assert.equal(isValidDateString('2026-02-29'), false); // 非閏年
  assert.equal(isValidDateString('2024-02-29'), true);  // 閏年
  assert.equal(isValidDateString('2026-13-01'), false);
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDate('2027-01-01', -1), '2026-12-31');
  assert.equal(shiftDate('2024-03-01', -1), '2024-02-29'); // 閏年
  assert.equal(formatFullDateLabel('2026-12-28'), '2026年12月28日（週一）');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(formatMonthLabel('2026-12'), '2026年12月');
  assert.equal(formatDateHeading('2026-12-27', '2026-12-27').primary, '今天');
  assert.equal(formatDateHeading('2026-12-26', '2026-12-27').primary, '昨天');
});

test('月份總覽計算（含當月、過去月、未來月與日均）', () => {
  const sample = [
    { id: '1', amount: 0.1, category: 'food', paymentMethod: 'octopus', date: '2026-12-27', note: '', createdAt: 1 },
    { id: '2', amount: 0.2, category: 'transport', paymentMethod: 'octopus', date: '2026-12-27', note: '', createdAt: 2 },
    { id: '3', amount: 269.7, category: 'shopping', paymentMethod: 'credit', date: '2026-12-10', note: '外套', createdAt: 3 },
    { id: '4', amount: 300, category: 'food', paymentMethod: 'cash', date: '2026-11-15', note: '晚餐', createdAt: 4 }
  ];

  const dec = computeMonthSummary(sample, '2026-12', '2026-12-27');
  assert.equal(dec.monthTotalCents, 27000);
  assert.equal(dec.todayTotalCents, 30);
  assert.equal(dec.monthCount, 3);
  assert.equal(dec.elapsedDays, 27);
  assert.equal(dec.dailyAverageCents, 1000);

  const nov = computeMonthSummary(sample, '2026-11', '2026-12-27');
  assert.equal(nov.monthTotalCents, 30000);
  assert.equal(nov.elapsedDays, 30);
  assert.equal(nov.dailyAverageCents, 1000);

  const jan = computeMonthSummary(sample, '2027-01', '2026-12-27');
  assert.equal(jan.elapsedDays, 0);
  assert.equal(jan.dailyAverageCents, 0);
});

test('篩選與每日分組排序正確', () => {
  const sample = [
    { id: 'a', amount: 45, category: 'food', paymentMethod: 'octopus', date: '2026-12-27', note: '茶餐廳午餐', createdAt: 100 },
    { id: 'b', amount: 12.5, category: 'transport', paymentMethod: 'octopus', date: '2026-12-27', note: '港鐵', createdAt: 200 },
    { id: 'c', amount: 88, category: 'food', paymentMethod: 'credit', date: '2026-12-26', note: '拉麵', createdAt: 150 }
  ];

  const byQuery = filterExpenses(sample, { monthKey: '2026-12', query: '港鐵' });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, 'b');

  const byPay = filterExpenses(sample, { monthKey: '2026-12', paymentMethod: 'credit' });
  assert.equal(byPay.length, 1);
  assert.equal(byPay[0].id, 'c');

  const groups = groupExpensesByDate(sample);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].date, '2026-12-27');
  assert.equal(groups[0].totalCents, 5750);
  assert.equal(groups[0].items[0].id, 'b'); // 同日較新排前面
});

test('數字鍵盤輸入規則正確', () => {
  let val = '0';
  val = applyKeypadInput(val, '0');
  assert.equal(val, '0');
  val = applyKeypadInput(val, '3');
  assert.equal(val, '3');
  val = applyKeypadInput(val, '8');
  val = applyKeypadInput(val, '.');
  val = applyKeypadInput(val, '.'); // 忽略重複小數點
  val = applyKeypadInput(val, '5');
  val = applyKeypadInput(val, '9');
  val = applyKeypadInput(val, '1'); // 最多兩位小數
  assert.equal(val, '38.59');
  val = applyKeypadInput(val, 'backspace');
  assert.equal(val, '38.5');
  val = applyKeypadInput(val, 'clear');
  assert.equal(val, '0');
});

test('CSV 匯出包含 UTF-8 BOM 與公式注入跳脫保護', () => {
  assert.equal(escapeCsvCell('普通文字'), '普通文字');
  assert.equal(escapeCsvCell('午餐,飲品'), '"午餐,飲品"');
  assert.equal(escapeCsvCell('=SUM(A1:A2)', { neutralizeFormula: true }), "'=SUM(A1:A2)");

  const csv = buildCsvContent([
    { id: '1', amount: 52.5, category: 'food', paymentMethod: 'octopus', date: '2026-12-27', note: '=cmd', createdAt: 1766820600000 }
  ]);
  assert.equal(csv.startsWith('\uFEFF日期,金額(HKD),分類,付款方式,備註,建立時間'), true);
  assert.match(csv, /52\.50,餐飲,八達通,'=cmd/);
});

test('JSON 備份解析驗證與合併去重', () => {
  assert.equal(parseBackupJson('not json').ok, false);
  assert.equal(parseBackupJson('{"foo":1}').ok, false);

  const parsed = parseBackupJson(JSON.stringify({
    schemaVersion: 1,
    expenses: [
      { id: 'x1', amount: 40, category: 'food', paymentMethod: 'cash', date: '2026-12-27', note: '早餐' },
      { id: 'x1', amount: 99, category: 'food', paymentMethod: 'cash', date: '2026-12-27', note: '重複ID' },
      { id: 'bad', amount: -5, category: 'food', paymentMethod: 'cash', date: '2026-12-27' },
      { id: 'x2', amount: 22.8, category: 'unknown_cat', paymentMethod: 'unknown_pay', date: '2026-12-26', note: '未知分類回退' }
    ]
  }));

  assert.equal(parsed.ok, true);
  assert.equal(parsed.expenses.length, 2);
  assert.equal(parsed.skipped, 2);
  assert.equal(parsed.expenses[1].category, 'food');

  const merged = mergeExpenses(
    [{ id: 'x1', amount: 40, category: 'food', paymentMethod: 'cash', date: '2026-12-27', note: '既有' }],
    parsed.expenses
  );
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.duplicateCount, 1);
  assert.equal(merged.merged.length, 2);
});
