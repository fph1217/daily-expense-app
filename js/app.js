import {
  CATEGORIES,
  PAYMENT_METHODS,
  DEFAULT_CATEGORY_ID,
  DEFAULT_PAYMENT_ID,
  getCategory,
  getPaymentMethod
} from './constants.js';
import {
  toCents,
  formatCurrencyFromCents,
  formatLocalDate,
  formatLocalMonth,
  isValidDateString,
  shiftDate,
  formatFullDateLabel,
  formatMonthLabel,
  formatDateHeading,
  escapeHtml,
  computeMonthSummary,
  filterExpenses,
  groupExpensesByDate,
  applyKeypadInput,
  buildCsvContent,
  buildBackupPayload,
  parseBackupJson
} from './utils.js';
import {
  loadExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
  restoreExpense,
  importExpenses,
  clearAllExpenses,
  getStorageStats,
  requestPersistentStorage
} from './storage.js';

const state = {
  expenses: [],
  activeView: 'ledger', // 'ledger' | 'settings'
  selectedDate: formatLocalDate(),
  currentMonth: formatLocalMonth(),
  todayStr: formatLocalDate(),
  scope: 'month', // 'month' | 'today'
  categoryFilter: 'all',
  paymentFilter: 'all',
  searchQuery: '',
  sheet: {
    open: false,
    mode: 'add', // 'add' | 'edit'
    editingId: null,
    amountStr: '0',
    category: DEFAULT_CATEGORY_ID,
    paymentMethod: DEFAULT_PAYMENT_ID,
    date: formatLocalDate(),
    note: ''
  },
  toastTimer: null,
  toastActionFn: null
};

const els = {};

function cacheElements() {
  const ids = [
    'pageTitle', 'btnJumpToday',
    'viewLedger', 'viewSettings',
    'btnPrevMonth', 'btnNextMonth', 'currentMonthLabel', 'headerDatePicker',
    'summaryPrimaryLabel', 'monthTotalAmount', 'dayMetricLabel', 'todayTotalAmount', 'dailyAvgAmount', 'monthCountValue',
    'segMonth', 'segToday',
    'searchInput', 'btnClearSearch',
    'categoryFilterStrip', 'paymentFilterStrip',
    'filterStatus', 'filterStatusText', 'btnResetFilters',
    'ledgerGroups', 'emptyState', 'emptyTitle', 'emptyDesc', 'btnEmptyAdd',
    'statRecordCount', 'statStorageSize',
    'btnExportJson', 'btnExportCsv', 'btnImportJson', 'importFileInput', 'btnClearAll',
    'tabLedger', 'tabSettings', 'btnOpenAdd',
    'expenseSheetBackdrop', 'expenseSheet', 'sheetTitle', 'btnCloseSheet', 'btnDeleteInSheet', 'sheetHeaderSpacer',
    'amountDisplayWrap', 'amountDisplay', 'sheetCategoryGrid', 'sheetPaymentStrip',
    'sheetDateInput', 'sheetNoteInput', 'keypad', 'btnSaveExpense',
    'dialogBackdrop', 'dialogTitle', 'dialogDesc', 'dialogActions',
    'toast', 'toastMsg', 'toastAction'
  ];
  for (const id of ids) {
    els[id] = document.getElementById(id);
  }
}

function renderIconSvg(category, size = 20) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${category.icon}</svg>`;
}

function formatTypingAmount(raw) {
  if (!raw || raw === '0') return '0';
  const [whole, frac] = raw.split('.');
  const formattedWhole = Number(whole || '0').toLocaleString('en-US');
  return raw.includes('.') ? `${formattedWhole}.${frac ?? ''}` : formattedWhole;
}

function showToast(message, { actionLabel = null, onAction = null, duration = 2600 } = {}) {
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  state.toastActionFn = onAction;
  els.toastMsg.textContent = message;
  if (actionLabel && typeof onAction === 'function') {
    els.toastAction.textContent = actionLabel;
    els.toastAction.classList.remove('hidden');
  } else {
    els.toastAction.classList.add('hidden');
  }
  els.toast.classList.remove('hidden');
  state.toastTimer = setTimeout(() => {
    hideToast();
  }, duration);
}

function hideToast() {
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  state.toastActionFn = null;
  els.toast.classList.add('hidden');
}

function openDialog({ title, desc, actions }) {
  els.dialogTitle.textContent = title;
  els.dialogDesc.textContent = desc;
  els.dialogActions.innerHTML = '';

  for (const action of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dialog-btn';
    if (action.variant === 'primary') btn.classList.add('dialog-btn-primary');
    if (action.variant === 'danger') btn.classList.add('dialog-btn-danger');
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      closeDialog();
      if (typeof action.onClick === 'function') action.onClick();
    });
    els.dialogActions.appendChild(btn);
  }

  els.dialogBackdrop.classList.remove('hidden');
  els.dialogBackdrop.setAttribute('aria-hidden', 'false');
}

function closeDialog() {
  els.dialogBackdrop.classList.add('hidden');
  els.dialogBackdrop.setAttribute('aria-hidden', 'true');
}

function renderFilterStrips() {
  const catButtons = [
    `<button type="button" class="filter-chip ${state.categoryFilter === 'all' ? 'active' : ''}" data-cat="all">全部分類</button>`,
    ...CATEGORIES.map((c) => `
      <button type="button" class="filter-chip ${state.categoryFilter === c.id ? 'active' : ''}" data-cat="${c.id}">
        ${escapeHtml(c.label)}
      </button>
    `)
  ];
  els.categoryFilterStrip.innerHTML = catButtons.join('');

  const payButtons = [
    `<button type="button" class="filter-chip ${state.paymentFilter === 'all' ? 'active' : ''}" data-pay="all">全部方式</button>`,
    ...PAYMENT_METHODS.map((p) => `
      <button type="button" class="filter-chip ${state.paymentFilter === p.id ? 'active' : ''}" data-pay="${p.id}">
        ${escapeHtml(p.label)}
      </button>
    `)
  ];
  els.paymentFilterStrip.innerHTML = payButtons.join('');
}

function renderSheetOptions() {
  els.sheetCategoryGrid.innerHTML = CATEGORIES.map((c) => `
    <button
      type="button"
      class="cat-option ${state.sheet.category === c.id ? 'active' : ''}"
      role="radio"
      aria-checked="${state.sheet.category === c.id}"
      data-sheet-cat="${c.id}"
    >
      <span class="cat-option-icon" style="background:${c.bg}; color:${c.color};">
        ${renderIconSvg(c, 19)}
      </span>
      <span class="cat-option-label">${escapeHtml(c.label)}</span>
    </button>
  `).join('');

  els.sheetPaymentStrip.innerHTML = PAYMENT_METHODS.map((p) => `
    <button
      type="button"
      class="pay-option ${state.sheet.paymentMethod === p.id ? 'active' : ''}"
      role="radio"
      aria-checked="${state.sheet.paymentMethod === p.id}"
      data-sheet-pay="${p.id}"
    >
      ${escapeHtml(p.label)}
    </button>
  `).join('');
}

function renderSummary() {
  const summary = computeMonthSummary(state.expenses, state.currentMonth, state.todayStr);
  const isTodaySelected = state.selectedDate === state.todayStr;
  const selectedDayTotalCents = state.expenses.reduce(
    (sum, item) => (item.date === state.selectedDate ? sum + toCents(item.amount) : sum),
    0
  );

  els.currentMonthLabel.textContent = formatFullDateLabel(state.selectedDate);
  els.headerDatePicker.value = state.selectedDate;
  els.monthTotalAmount.textContent = formatCurrencyFromCents(summary.monthTotalCents, { withCode: true });
  els.dayMetricLabel.textContent = isTodaySelected ? '今日支出' : '當日支出';
  els.todayTotalAmount.textContent = formatCurrencyFromCents(selectedDayTotalCents);
  els.dailyAvgAmount.textContent = summary.elapsedDays > 0
    ? formatCurrencyFromCents(summary.dailyAverageCents)
    : '—';
  els.monthCountValue.textContent = `${summary.monthCount} 筆`;

  const isCurrent = isTodaySelected && state.scope === 'month';
  els.btnJumpToday.classList.toggle('is-current', isCurrent || state.activeView !== 'ledger');
}

function renderLedger() {
  renderSummary();
  renderFilterStrips();

  const isTodaySelected = state.selectedDate === state.todayStr;
  els.segToday.textContent = isTodaySelected ? '今日' : '當日';

  els.segMonth.classList.toggle('active', state.scope === 'month');
  els.segMonth.setAttribute('aria-selected', String(state.scope === 'month'));
  els.segToday.classList.toggle('active', state.scope === 'today');
  els.segToday.setAttribute('aria-selected', String(state.scope === 'today'));
  els.btnClearSearch.classList.toggle('hidden', state.searchQuery.length === 0);

  const filtered = filterExpenses(state.expenses, {
    monthKey: state.currentMonth,
    scope: state.scope,
    todayStr: state.selectedDate,
    category: state.categoryFilter,
    paymentMethod: state.paymentFilter,
    query: state.searchQuery
  });

  const hasActiveFilter =
    state.categoryFilter !== 'all' ||
    state.paymentFilter !== 'all' ||
    state.searchQuery.trim().length > 0;

  if (hasActiveFilter) {
    const filteredCents = filtered.reduce((acc, item) => acc + toCents(item.amount), 0);
    els.filterStatusText.textContent = `篩選結果：${filtered.length} 筆 · 共 ${formatCurrencyFromCents(filteredCents)}`;
    els.filterStatus.classList.remove('hidden');
  } else {
    els.filterStatus.classList.add('hidden');
  }

  if (filtered.length === 0) {
    els.ledgerGroups.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    if (hasActiveFilter) {
      els.emptyTitle.textContent = '找不到符合條件的紀錄';
      els.emptyDesc.textContent = '試試清除搜尋關鍵字或切換其他分類篩選。';
      els.btnEmptyAdd.textContent = '重設篩選條件';
      els.btnEmptyAdd.dataset.action = 'reset';
    } else if (state.scope === 'today') {
      const heading = formatDateHeading(state.selectedDate, state.todayStr);
      const dayLabel = isTodaySelected ? '今天' : `${heading.primary}`;
      els.emptyTitle.textContent = `${dayLabel}還沒有支出紀錄`;
      els.emptyDesc.textContent = `點擊下方「＋」按鈕，快速記下${isTodaySelected ? '今日' : '當日'}花費。`;
      els.btnEmptyAdd.textContent = isTodaySelected ? '新增今日支出' : '新增當日支出';
      els.btnEmptyAdd.dataset.action = 'add';
    } else {
      els.emptyTitle.textContent = `${formatMonthLabel(state.currentMonth)}還沒有支出紀錄`;
      els.emptyDesc.textContent = '點擊下方「＋」按鈕，數秒內記下第一筆花費。';
      els.btnEmptyAdd.textContent = '新增第一筆支出';
      els.btnEmptyAdd.dataset.action = 'add';
    }
    return;
  }

  els.emptyState.classList.add('hidden');
  const groups = groupExpensesByDate(filtered);

  els.ledgerGroups.innerHTML = groups.map((group) => {
    const heading = formatDateHeading(group.date, state.todayStr);
    const rowsHtml = group.items.map((item) => {
      const cat = getCategory(item.category);
      const pay = getPaymentMethod(item.paymentMethod);
      const displayTitle = item.note ? item.note : cat.label;
      const metaSub = item.note
        ? `<span>${escapeHtml(cat.label)}</span><span class="meta-dot"></span><span>${escapeHtml(pay.label)}</span>`
        : `<span>${escapeHtml(pay.label)}</span>`;
      const amountFormatted = formatCurrencyFromCents(toCents(item.amount));

      return `
        <button type="button" class="expense-row" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(displayTitle)} ${escapeHtml(amountFormatted)}">
          <span class="expense-icon" style="background:${cat.bg}; color:${cat.color};">
            ${renderIconSvg(cat, 19)}
          </span>
          <span class="expense-info">
            <span class="expense-title">${escapeHtml(displayTitle)}</span>
            <span class="expense-meta">${metaSub}</span>
          </span>
          <span class="expense-amount">${escapeHtml(amountFormatted)}</span>
        </button>
      `;
    }).join('');

    return `
      <section class="day-group">
        <div class="day-header">
          <div class="day-date-wrap">
            <span class="day-primary">${escapeHtml(heading.primary)}</span>
            <span class="day-secondary">${escapeHtml(heading.secondary)}</span>
          </div>
          <span class="day-total">${escapeHtml(formatCurrencyFromCents(group.totalCents))}</span>
        </div>
        <div class="day-card">${rowsHtml}</div>
      </section>
    `;
  }).join('');
}

function renderSettings() {
  const stats = getStorageStats();
  els.statRecordCount.textContent = `${stats.count} 筆`;
  els.statStorageSize.textContent = stats.kbLabel;
}

function switchView(viewName) {
  state.activeView = viewName;
  const isLedger = viewName === 'ledger';

  els.viewLedger.classList.toggle('active', isLedger);
  els.viewSettings.classList.toggle('active', !isLedger);

  els.tabLedger.classList.toggle('active', isLedger);
  els.tabSettings.classList.toggle('active', !isLedger);
  if (isLedger) {
    els.tabLedger.setAttribute('aria-current', 'page');
    els.tabSettings.removeAttribute('aria-current');
    els.pageTitle.textContent = '每日記帳';
    renderLedger();
  } else {
    els.tabSettings.setAttribute('aria-current', 'page');
    els.tabLedger.removeAttribute('aria-current');
    els.pageTitle.textContent = '設定與備份';
    els.btnJumpToday.classList.add('is-current');
    renderSettings();
  }
}

function updateSheetAmountDisplay() {
  els.amountDisplay.textContent = formatTypingAmount(state.sheet.amountStr);
  const cents = toCents(state.sheet.amountStr);
  els.btnSaveExpense.disabled = cents <= 0;
}

function openAddSheet() {
  const defaultDate = state.selectedDate || state.todayStr;

  state.sheet = {
    open: true,
    mode: 'add',
    editingId: null,
    amountStr: '0',
    category: DEFAULT_CATEGORY_ID,
    paymentMethod: DEFAULT_PAYMENT_ID,
    date: defaultDate,
    note: ''
  };

  els.sheetTitle.textContent = '新增支出';
  els.btnSaveExpense.textContent = '儲存支出';
  els.btnDeleteInSheet.classList.add('hidden');
  els.sheetHeaderSpacer.classList.remove('hidden');
  els.sheetDateInput.value = state.sheet.date;
  els.sheetNoteInput.value = '';

  renderSheetOptions();
  updateSheetAmountDisplay();
  showSheet();
}

function openEditSheet(id) {
  const target = state.expenses.find((item) => item.id === id);
  if (!target) return;

  const amountStr = Number.isInteger(target.amount)
    ? String(target.amount)
    : target.amount.toFixed(2).replace(/0$/, '');

  state.sheet = {
    open: true,
    mode: 'edit',
    editingId: target.id,
    amountStr,
    category: target.category,
    paymentMethod: target.paymentMethod,
    date: target.date,
    note: target.note || ''
  };

  els.sheetTitle.textContent = '編輯支出';
  els.btnSaveExpense.textContent = '儲存修改';
  els.btnDeleteInSheet.classList.remove('hidden');
  els.sheetHeaderSpacer.classList.add('hidden');
  els.sheetDateInput.value = state.sheet.date;
  els.sheetNoteInput.value = state.sheet.note;

  renderSheetOptions();
  updateSheetAmountDisplay();
  showSheet();
}

function showSheet() {
  els.expenseSheetBackdrop.classList.remove('hidden');
  els.expenseSheetBackdrop.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => {
    els.expenseSheetBackdrop.classList.add('open');
  });
}

function closeSheet() {
  state.sheet.open = false;
  els.expenseSheetBackdrop.classList.remove('open');
  els.expenseSheetBackdrop.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  els.sheetNoteInput.blur();
  setTimeout(() => {
    if (!state.sheet.open) {
      els.expenseSheetBackdrop.classList.add('hidden');
    }
  }, 240);
}

function handleSaveExpense() {
  const cents = toCents(state.sheet.amountStr);
  if (cents <= 0) {
    els.amountDisplayWrap.classList.remove('shake');
    void els.amountDisplayWrap.offsetWidth;
    els.amountDisplayWrap.classList.add('shake');
    showToast('請輸入大於 0 的金額');
    return;
  }

  const payload = {
    amount: state.sheet.amountStr,
    category: state.sheet.category,
    paymentMethod: state.sheet.paymentMethod,
    date: els.sheetDateInput.value || state.todayStr,
    note: els.sheetNoteInput.value.trim()
  };

  if (state.sheet.mode === 'edit' && state.sheet.editingId) {
    const res = updateExpense(state.sheet.editingId, payload);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    state.expenses = res.expenses;
    state.selectedDate = res.record.date;
    state.currentMonth = res.record.date.slice(0, 7);
    closeSheet();
    refreshActiveView();
    showToast('已更新支出紀錄');
    return;
  }

  const res = addExpense(payload);
  if (!res.ok) {
    showToast(res.error);
    return;
  }
  state.expenses = res.expenses;
  state.selectedDate = res.record.date;
  state.currentMonth = res.record.date.slice(0, 7);
  closeSheet();
  if (state.activeView !== 'ledger') {
    switchView('ledger');
  } else {
    renderLedger();
  }
  const cat = getCategory(res.record.category);
  showToast(`已記下 ${cat.label} ${formatCurrencyFromCents(toCents(res.record.amount))}`);
}

function handleDeleteCurrent() {
  if (!state.sheet.editingId) return;
  const res = deleteExpense(state.sheet.editingId);
  if (!res.ok) {
    showToast(res.error);
    return;
  }
  const deleted = res.deleted;
  state.expenses = res.expenses;
  closeSheet();
  refreshActiveView();

  showToast('已刪除一筆紀錄', {
    actionLabel: '復原',
    duration: 4200,
    onAction: () => {
      const restored = restoreExpense(deleted);
      if (restored.ok) {
        state.expenses = restored.expenses;
        refreshActiveView();
        showToast('已復原該筆紀錄');
      }
    }
  });
}

function refreshActiveView() {
  if (state.activeView === 'ledger') {
    renderLedger();
  } else {
    renderSettings();
  }
}

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function handleExportJson() {
  if (state.expenses.length === 0) {
    showToast('目前沒有可匯出的紀錄');
    return;
  }
  const payload = buildBackupPayload(state.expenses);
  const filename = `daily-expense-backup-${state.todayStr}.json`;
  triggerDownload(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8');
  showToast(`已匯出 ${state.expenses.length} 筆 JSON 備份`);
}

function handleExportCsv() {
  if (state.expenses.length === 0) {
    showToast('目前沒有可匯出的紀錄');
    return;
  }
  const csv = buildCsvContent(state.expenses);
  const filename = `daily-expense-${state.todayStr}.csv`;
  triggerDownload(csv, filename, 'text/csv;charset=utf-8');
  showToast(`已匯出 ${state.expenses.length} 筆 CSV 試算表`);
}

function handleImportFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const result = parseBackupJson(String(reader.result || ''));
    if (!result.ok) {
      showToast(result.error, { duration: 3600 });
      return;
    }
    if (result.expenses.length === 0) {
      showToast('檔案中沒有有效的記帳紀錄');
      return;
    }

    const skipNote = result.skipped > 0 ? `\n（已自動略過 ${result.skipped} 筆無效或重複項目）` : '';
    openDialog({
      title: `找到 ${result.expenses.length} 筆紀錄`,
      desc: `請選擇匯入方式：${skipNote}\n\n「合併匯入」會保留現有紀錄並跳過相同 ID；「完全覆蓋」會以備份檔取代目前所有資料。`,
      actions: [
        {
          label: '合併匯入（推薦）',
          variant: 'primary',
          onClick: () => {
            const res = importExpenses(result.expenses, 'merge');
            if (!res.ok) {
              showToast(res.error);
              return;
            }
            state.expenses = res.expenses;
            refreshActiveView();
            const dupMsg = res.duplicateCount > 0 ? `，略過重複 ${res.duplicateCount} 筆` : '';
            showToast(`已合併匯入 ${res.addedCount} 筆紀錄${dupMsg}`, { duration: 3500 });
          }
        },
        {
          label: '完全覆蓋現有資料',
          variant: 'danger',
          onClick: () => {
            const res = importExpenses(result.expenses, 'replace');
            if (!res.ok) {
              showToast(res.error);
              return;
            }
            state.expenses = res.expenses;
            refreshActiveView();
            showToast(`已還原並覆蓋為 ${res.addedCount} 筆紀錄`, { duration: 3500 });
          }
        },
        {
          label: '取消'
        }
      ]
    });
  };
  reader.onerror = () => {
    showToast('讀取檔案失敗，請重試');
  };
  reader.readAsText(file, 'utf-8');
}

function handleClearAll() {
  if (state.expenses.length === 0) {
    showToast('目前已經沒有任何紀錄');
    return;
  }
  openDialog({
    title: '確定清除所有記帳資料？',
    desc: `此操作將永久刪除此裝置上的 ${state.expenses.length} 筆紀錄，且無法復原。\n建議先取消並匯出 JSON 備份。`,
    actions: [
      {
        label: '確認全部清除',
        variant: 'danger',
        onClick: () => {
          const res = clearAllExpenses();
          if (!res.ok) {
            showToast(res.error);
            return;
          }
          state.expenses = [];
          refreshActiveView();
          showToast('已清除所有紀錄');
        }
      },
      {
        label: '取消'
      }
    ]
  });
}

function resetFilters() {
  state.categoryFilter = 'all';
  state.paymentFilter = 'all';
  state.searchQuery = '';
  els.searchInput.value = '';
  renderLedger();
}

function bindEvents() {
  els.tabLedger.addEventListener('click', () => switchView('ledger'));
  els.tabSettings.addEventListener('click', () => switchView('settings'));
  els.btnOpenAdd.addEventListener('click', openAddSheet);

  els.btnJumpToday.addEventListener('click', () => {
    state.todayStr = formatLocalDate();
    state.selectedDate = state.todayStr;
    state.currentMonth = state.todayStr.slice(0, 7);
    state.scope = 'month';
    renderLedger();
  });

  els.btnPrevMonth.addEventListener('click', () => {
    state.selectedDate = shiftDate(state.selectedDate, -1);
    state.currentMonth = state.selectedDate.slice(0, 7);
    renderLedger();
  });

  els.btnNextMonth.addEventListener('click', () => {
    state.selectedDate = shiftDate(state.selectedDate, 1);
    state.currentMonth = state.selectedDate.slice(0, 7);
    renderLedger();
  });

  els.headerDatePicker.addEventListener('change', () => {
    const picked = els.headerDatePicker.value;
    if (!isValidDateString(picked)) return;
    state.selectedDate = picked;
    state.currentMonth = picked.slice(0, 7);
    renderLedger();
  });

  els.segMonth.addEventListener('click', () => {
    state.scope = 'month';
    renderLedger();
  });

  els.segToday.addEventListener('click', () => {
    state.scope = 'today';
    renderLedger();
  });

  els.searchInput.addEventListener('input', () => {
    state.searchQuery = els.searchInput.value;
    renderLedger();
  });

  els.btnClearSearch.addEventListener('click', () => {
    state.searchQuery = '';
    els.searchInput.value = '';
    renderLedger();
    els.searchInput.focus();
  });

  els.categoryFilterStrip.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.categoryFilter = btn.dataset.cat;
    renderLedger();
  });

  els.paymentFilterStrip.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pay]');
    if (!btn) return;
    state.paymentFilter = btn.dataset.pay;
    renderLedger();
  });

  els.btnResetFilters.addEventListener('click', resetFilters);

  els.btnEmptyAdd.addEventListener('click', () => {
    if (els.btnEmptyAdd.dataset.action === 'reset') {
      resetFilters();
    } else {
      openAddSheet();
    }
  });

  els.ledgerGroups.addEventListener('click', (e) => {
    const row = e.target.closest('.expense-row');
    if (!row || !row.dataset.id) return;
    openEditSheet(row.dataset.id);
  });

  // Bottom Sheet
  els.btnCloseSheet.addEventListener('click', closeSheet);
  els.expenseSheetBackdrop.addEventListener('click', (e) => {
    if (e.target === els.expenseSheetBackdrop) closeSheet();
  });
  els.btnDeleteInSheet.addEventListener('click', handleDeleteCurrent);
  els.btnSaveExpense.addEventListener('click', handleSaveExpense);

  els.sheetCategoryGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sheet-cat]');
    if (!btn) return;
    state.sheet.category = btn.dataset.sheetCat;
    renderSheetOptions();
  });

  els.sheetPaymentStrip.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sheet-pay]');
    if (!btn) return;
    state.sheet.paymentMethod = btn.dataset.sheetPay;
    renderSheetOptions();
  });

  els.keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-key]');
    if (!btn) return;
    state.sheet.amountStr = applyKeypadInput(state.sheet.amountStr, btn.dataset.key);
    updateSheetAmountDisplay();
  });

  els.sheetNoteInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      els.sheetNoteInput.blur();
    }
  });

  // 桌面鍵盤支援
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.dialogBackdrop.classList.contains('hidden')) {
        closeDialog();
      } else if (state.sheet.open) {
        closeSheet();
      }
      return;
    }

    if (!state.sheet.open) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (/^\d$/.test(e.key) || e.key === '.') {
      e.preventDefault();
      state.sheet.amountStr = applyKeypadInput(state.sheet.amountStr, e.key);
      updateSheetAmountDisplay();
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      state.sheet.amountStr = applyKeypadInput(state.sheet.amountStr, 'backspace');
      updateSheetAmountDisplay();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveExpense();
    }
  });

  // 設定頁
  els.btnExportJson.addEventListener('click', handleExportJson);
  els.btnExportCsv.addEventListener('click', handleExportCsv);
  els.btnImportJson.addEventListener('click', () => {
    els.importFileInput.value = '';
    els.importFileInput.click();
  });
  els.importFileInput.addEventListener('change', () => {
    const file = els.importFileInput.files?.[0];
    if (file) handleImportFile(file);
  });
  els.btnClearAll.addEventListener('click', handleClearAll);

  els.dialogBackdrop.addEventListener('click', (e) => {
    if (e.target === els.dialogBackdrop) closeDialog();
  });

  els.toastAction.addEventListener('click', () => {
    const fn = state.toastActionFn;
    hideToast();
    if (typeof fn === 'function') fn();
  });

  // 若 App 跨午夜仍開啟，切回前景時自動更新「今天」
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const latestToday = formatLocalDate();
      if (latestToday !== state.todayStr) {
        const wasOnToday = state.selectedDate === state.todayStr;
        state.todayStr = latestToday;
        if (wasOnToday) {
          state.selectedDate = latestToday;
          state.currentMonth = latestToday.slice(0, 7);
        }
        refreshActiveView();
      }
    }
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service Worker 註冊失敗：', err);
      });
    });
  }
}

function init() {
  cacheElements();
  state.todayStr = formatLocalDate();
  state.selectedDate = state.todayStr;
  state.currentMonth = state.todayStr.slice(0, 7);
  state.expenses = loadExpenses();

  bindEvents();
  renderLedger();
  renderSettings();
  requestPersistentStorage();
  registerServiceWorker();
}

init();
