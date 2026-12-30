/* FoodWise UI, Performance & Sage AI Agent Controller */

window.__FW_ITEM_MAP__ = window.__FW_ITEM_MAP__ || new Map();

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('show');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('show');
}

function getLiveItemQuantity(item) {
  if (!item) return 0;
  const el = document.querySelector(`[data-item-id="${item.id}"]`);
  if (el && el.dataset && el.dataset.qty !== undefined && el.dataset.qty !== '') {
    const parsed = Number(el.dataset.qty);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return item.quantity;
}

function editItem(item) {
  const form = document.getElementById('editForm');
  if (!form || !item) return;
  form.action = `/inventory/${item.id}/edit`;
  document.getElementById('e-name').value = item.name;
  document.getElementById('e-category').value = item.category;
  document.getElementById('e-quantity').value = formatQty(getLiveItemQuantity(item));
  document.getElementById('e-unit').value = item.unit;
  document.getElementById('e-purchase').value = item.purchase_date;
  document.getElementById('e-expiry').value = item.expiry_date;
  const timeEl = document.getElementById('e-time');
  if (timeEl) timeEl.value = (item.use_before_time || '20:00').slice(0, 5);
  document.getElementById('e-notes').value = item.notes || '';
  openModal('editModal');
}

document.addEventListener('click', (event) => {
  if (event.target.classList.contains('modal-backdrop')) {
    event.target.classList.remove('show');
  }
});

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openCmdPalette();
    return;
  }
  if (event.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop.show').forEach((m) => m.classList.remove('show'));
    const drawer = document.getElementById('sageDrawer');
    if (drawer) drawer.classList.remove('open');
  }
});

function toggleTheme() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const next = isDark ? 'light' : 'dark';
  if (next === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  try { localStorage.setItem('fw_theme', next); } catch {}
  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.textContent = next === 'dark' ? '☀️ Light' : '🌙 Dark';
}

function initThemeIcon() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.textContent = isDark ? '☀️ Light' : '🌙 Dark';
}

function openCmdPalette() {
  openModal('cmdPaletteModal');
  const inp = document.getElementById('cmdSearchInput');
  if (inp) {
    inp.value = '';
    filterCmdPalette();
    setTimeout(() => inp.focus(), 40);
  }
}

function filterCmdPalette() {
  const q = (document.getElementById('cmdSearchInput')?.value || '').trim().toLowerCase();
  document.querySelectorAll('#cmdList .cmd-item').forEach((el) => {
    const txt = (el.textContent || '').toLowerCase();
    el.style.display = !q || txt.includes(q) ? 'flex' : 'none';
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatQty(val) {
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

function setExpiryOffset(inputId, days) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const target = new Date();
  target.setDate(target.getDate() + Number(days));
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  el.value = `${y}-${m}-${d}`;
}

/* Toast Notifications with Undo */
function ensureToastStack() {
  let stack = document.getElementById('toastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toastStack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  return stack;
}

function showToast(message, opts = {}) {
  const stack = ensureToastStack();
  const toast = document.createElement('div');
  toast.className = `toast${opts.isError ? ' error' : ''}`;

  const msgSpan = document.createElement('span');
  msgSpan.textContent = message;
  toast.appendChild(msgSpan);

  if (opts.undoToken) {
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'toast-undo';
    undoBtn.textContent = 'Undo';
    undoBtn.addEventListener('click', async () => {
      undoBtn.disabled = true;
      undoBtn.textContent = '...';
      await undoAction(opts.undoToken);
      toast.remove();
    });
    toast.appendChild(undoBtn);
  }

  stack.appendChild(toast);
  setTimeout(() => {
    if (toast.isConnected) toast.remove();
  }, opts.undoToken ? 6500 : 3800);
}

async function apiPost(url, payload, method = 'POST') {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(payload || {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    throw new Error(`Request failed (${res.status} ${res.statusText || 'Invalid response'})`);
  }
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function undoAction(undoToken) {
  try {
    const res = await apiPost('/api/activity/undo', { undo_token: undoToken });
    showToast(res.message || 'Action undone.');
    if (window.__FW_DASHBOARD__ && res.dashboard) {
      renderDashboard(res.dashboard);
    } else {
      window.location.reload();
    }
  } catch (err) {
    showToast(err.message, { isError: true });
  }
}

/* Shared Item Lifecycle Actions */
async function stepItemQuantity(itemId, delta) {
  try {
    const mapped = window.__FW_ITEM_MAP__.get(Number(itemId));
    let actualDelta = Number(delta);
    if (mapped && (mapped.unit === 'g' || mapped.unit === 'ml') && Number(mapped.quantity) >= 50) {
      actualDelta = delta * 50;
    }
    const res = await apiPost(`/api/items/${itemId}/quantity`, { delta: actualDelta }, 'PATCH');
    if (res.min_reached) {
      showToast(res.message || 'Minimum quantity reached.');
      return;
    }
    if (window.__FW_DASHBOARD__ && res.dashboard) {
      renderDashboard(res.dashboard);
    } else {
      const span = document.querySelector(`[data-qty-display="${itemId}"]`);
      if (span) span.textContent = formatQty(res.quantity);
      const row = document.querySelector(`[data-item-id="${itemId}"]`);
      if (row) row.dataset.qty = res.quantity;
      if (mapped) mapped.quantity = res.quantity;
    }
  } catch (err) {
    showToast(err.message, { isError: true });
  }
}

async function publishToSurplusHub(itemId) {
  try {
    const res = await apiPost(`/api/items/${itemId}/publish-surplus`, {});
    showToast(res.message || 'Published to Restaurants & Marts Surplus Hub!');
  } catch (err) {
    showToast(err.message, { isError: true });
  }
}

function applyOutcomeToPage(res) {
  showToast(res.message, { undoToken: res.undo_token });
  if (window.__FW_DASHBOARD__ && res.dashboard) {
    renderDashboard(res.dashboard);
    return;
  }
  const el = document.querySelector(`[data-item-id="${res.item_id}"]`);
  if (el) {
    if (res.remaining > 0.001) {
      const span = document.querySelector(`[data-qty-display="${res.item_id}"]`);
      if (span) span.textContent = formatQty(res.remaining);
      if (el.dataset) el.dataset.qty = res.remaining;
      const mapped = window.__FW_ITEM_MAP__.get(Number(res.item_id));
      if (mapped) mapped.quantity = res.remaining;
    } else {
      el.style.transition = 'opacity .2s ease, transform .2s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateX(10px)';
      setTimeout(() => {
        el.remove();
        if (document.getElementById('inventoryTbody')) filterInventoryTable();
      }, 210);
    }
  }
  refreshSageStatus();
}

async function consumeItem(itemId, qty = null) {
  try {
    const hasQty = qty !== null && qty !== undefined && qty !== '';
    const res = await apiPost(`/api/items/${itemId}/consume`, hasQty ? { quantity: qty } : {});
    applyOutcomeToPage(res);
  } catch (err) {
    showToast(err.message, { isError: true });
  }
}

function resolveItemArg(itemOrId) {
  if (itemOrId && typeof itemOrId === 'object') return itemOrId;
  return window.__FW_ITEM_MAP__.get(Number(itemOrId)) || null;
}

function openDonateModal(itemOrId) {
  const item = resolveItemArg(itemOrId);
  const modal = document.getElementById('quickDonateModal');
  if (!modal || !item) return;
  const liveQty = getLiveItemQuantity(item);
  document.getElementById('qd-item-id').value = item.id;
  document.getElementById('qd-item-label').textContent = `${item.name} (${formatQty(liveQty)} ${item.unit} available)`;
  const qtyInput = document.getElementById('qd-qty');
  qtyInput.value = formatQty(liveQty);
  qtyInput.max = liveQty;
  openModal('quickDonateModal');
}

function openWasteModal(itemOrId) {
  const item = resolveItemArg(itemOrId);
  const modal = document.getElementById('quickWasteModal');
  if (!modal || !item) return;
  const liveQty = getLiveItemQuantity(item);
  document.getElementById('qw-item-id').value = item.id;
  document.getElementById('qw-item-label').textContent = `${item.name} (${formatQty(liveQty)} ${item.unit})`;
  const qtyInput = document.getElementById('qw-qty');
  qtyInput.value = formatQty(liveQty);
  qtyInput.max = liveQty;
  openModal('quickWasteModal');
}

/* Dashboard Renderer */
function renderFoodRow(item) {
  const ubText = item.use_before_display ? ` · ${escapeHtml(item.use_before_display)}` : '';
  const noteText = item.notes ? ` · ${escapeHtml(item.notes)}` : '';
  return `
    <div class="food-row" data-item-id="${item.id}">
      <div class="food-thumb">${escapeHtml(item.icon || '🧺')}</div>
      <div class="food-info">
        <strong>${escapeHtml(item.name)}</strong>
        <small>${escapeHtml(item.category)} · Use before ${escapeHtml(item.expiry_date)}${ubText}${noteText}</small>
      </div>
      <div class="row-controls">
        <div class="qty-stepper" title="Adjust quantity">
          <button type="button" onclick="stepItemQuantity(${item.id}, -1)" aria-label="Decrease quantity">-</button>
          <span data-qty-display="${item.id}">${formatQty(item.quantity)} ${escapeHtml(item.unit)}</span>
          <button type="button" onclick="stepItemQuantity(${item.id}, 1)" aria-label="Increase quantity">+</button>
        </div>
        <span class="status ${escapeHtml(item.status_class)}">${escapeHtml(item.urgency_label)}</span>
        <div class="row-actions">
          <button type="button" class="action-chip chip-use" onclick="consumeItem(${item.id})" title="Mark as used">✓ Use</button>
          <button type="button" class="action-chip chip-donate" onclick="openDonateModal(${item.id})" title="Donate surplus">♡</button>
          <button type="button" class="action-chip chip-waste" onclick="openWasteModal(${item.id})" title="Log as waste">↘</button>
        </div>
      </div>
    </div>`;
}

function renderActivityRow(act) {
  const symbolMap = {
    consumed: '✓',
    donated: '♡',
    wasted: '↘',
    added: '+',
    updated: '✎',
    goal_updated: '★',
  };
  const labelMap = {
    consumed: 'Used',
    donated: 'Donated',
    wasted: 'Logged waste',
    added: 'Added',
    updated: 'Updated',
    goal_updated: 'Updated goal',
  };
  const sym = symbolMap[act.action_type] || '•';
  const verb = labelMap[act.action_type] || act.action_type;
  const qtyText = act.quantity ? ` (${formatQty(act.quantity)} ${escapeHtml(act.unit)})` : '';
  return `
    <div class="activity-row">
      <div class="activity-dot ${escapeHtml(act.action_type)}">${sym}</div>
      <div class="activity-text">
        <strong>${escapeHtml(verb)}: ${escapeHtml(act.item_name)}${qtyText}</strong>
        <small>${escapeHtml(act.detail || act.category || '')}</small>
      </div>
      <span class="activity-time">${escapeHtml(act.created_at || '')}</span>
    </div>`;
}

let queueCategoryFilter = '';
let queueFilterTimer = null;

function setQueueCategory(category, btn) {
  queueCategoryFilter = category;
  document.querySelectorAll('.qcat-pill').forEach((p) => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if (window.__FW_DASHBOARD__) renderDashboard(window.__FW_DASHBOARD__);
}

function debouncedQueueFilter() {
  clearTimeout(queueFilterTimer);
  queueFilterTimer = setTimeout(() => {
    if (window.__FW_DASHBOARD__) renderDashboard(window.__FW_DASHBOARD__);
  }, 60);
}

function matchesQueueFilter(item) {
  const q = (document.getElementById('dashQueueSearch')?.value || '').trim().toLowerCase();
  const matchQ = !q || (item.name || '').toLowerCase().includes(q) || (item.notes || '').toLowerCase().includes(q);
  const matchCat = !queueCategoryFilter || item.category === queueCategoryFilter;
  return matchQ && matchCat;
}

function renderDashboard(data) {
  window.__FW_DASHBOARD__ = data;
  window.__FW_INSIGHTS__ = data.insights || [];

  window.__FW_ITEM_MAP__.clear();
  const items = data.items || [];
  items.forEach((it) => window.__FW_ITEM_MAP__.set(Number(it.id), it));

  const alertDays = Number(data.settings?.expiry_alert_days || 3);
  const soonAll = data.soon || items.filter((i) => i.days_left >= 0 && i.days_left <= alertDays);
  const expiredAll = data.expired || items.filter((i) => i.days_left < 0);
  const freshAll = data.fresh || items.filter((i) => i.days_left > alertDays);

  const soon = soonAll.filter(matchesQueueFilter);
  const expired = expiredAll.filter(matchesQueueFilter);
  const fresh = freshAll.filter(matchesQueueFilter);

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('kpi-total', data.total);
  setText('kpi-soon', String(data.soon_count).padStart(2, '0'));
  setText('kpi-expired', String(data.expired_count).padStart(2, '0'));
  setText('kpi-waste', formatQty(data.waste_total));
  setText('kpi-soon-foot', `Within the next ${alertDays} days`);
  setText('heroRescueChip', `${data.rescue_rate}%`);
  setText('heroAlertChip', (data.sage?.reminders || []).length);
  setText('heroGoalChip', `${data.goal_pct}%`);
  if (data.est_rupees_saved !== undefined) setText('heroMoneyChip', `₹${data.est_rupees_saved}`);
  if (data.est_co2_saved !== undefined) setText('heroCo2Chip', `${data.est_co2_saved} kg`);

  const pulse = document.getElementById('urgencyPulse');
  if (pulse) {
    const attention = data.soon_count + data.expired_count;
    pulse.className = `pulse-chip${attention > 0 ? ' is-alert' : ''}`;
    pulse.innerHTML = `<span class="pulse-dot"></span> ${
      attention > 0 ? `${attention} item${attention === 1 ? '' : 's'} need attention` : 'Kitchen in great shape'
    }`;
  }

  const shortArea = (data.settings.area || 'Bangalore').split('(')[0].trim();
  setText('householdSub', `${data.settings.account_type || 'Household'} · ${data.settings.household_name} · ${shortArea}`);
  setText('tab-count-soon', soon.length);
  setText('tab-count-expired', expired.length);
  setText('tab-count-fresh', fresh.length);
  setText('tab-count-activity', (data.recent_activity || []).length);

  const soonPane = document.getElementById('pane-soon');
  if (soonPane) {
    soonPane.innerHTML = soon.length
      ? `<div class="item-list">${soon.slice(0, 6).map(renderFoodRow).join('')}</div>`
      : `<div class="empty-state"><span>✓</span><strong>Nothing expiring soon</strong><p>All active groceries have more than ${alertDays} days left.</p></div>`;
  }

  const expPane = document.getElementById('pane-expired');
  if (expPane) {
    expPane.innerHTML = expired.length
      ? `<div class="item-list">${expired.slice(0, 6).map(renderFoodRow).join('')}</div>`
      : `<div class="empty-state"><span>✓</span><strong>No expired items</strong><p>Nothing past its expiry date right now.</p></div>`;
  }

  const freshPane = document.getElementById('pane-fresh');
  if (freshPane) {
    freshPane.innerHTML = fresh.length
      ? `<div class="item-list">${fresh.slice(0, 6).map(renderFoodRow).join('')}</div>`
      : `<div class="empty-state"><span>▤</span><strong>No fresh stock yet</strong><p>Use Quick Add above to stock your kitchen.</p></div>`;
  }

  const actPane = document.getElementById('pane-activity');
  if (actPane) {
    const acts = data.recent_activity || [];
    actPane.innerHTML = acts.length
      ? `<div class="activity-feed">${acts.map(renderActivityRow).join('')}</div>`
      : `<div class="empty-state"><span>✦</span><strong>No activity logged yet</strong><p>Use, donate, or add items to build your live feed.</p></div>`;
  }

  setText('rescueRateText', `${data.rescue_rate}%`);
  const ring = document.getElementById('rescueRingCircle');
  if (ring) {
    const circumference = 2 * Math.PI * 38;
    ring.style.strokeDasharray = `${circumference}`;
    ring.style.strokeDashoffset = `${circumference * (1 - data.rescue_rate / 100)}`;
  }

  const savedEl = document.getElementById('impactSavedNum');
  if (savedEl) savedEl.innerHTML = `${formatQty(data.saved)}<small> units usable</small>`;
  const goalBar = document.getElementById('goalProgressBar');
  if (goalBar) goalBar.style.width = `${data.goal_pct}%`;
  setText(
    'goalCaptionLeft',
    `Weekly rescue: ${formatQty(data.weekly_rescued)} / ${formatQty(data.settings.weekly_save_goal)} units (${data.goal_pct}%)`
  );
  setText('goalCaptionRight', `${data.donation_total} active donations`);

  const trendChart = document.getElementById('trendChart');
  if (trendChart && data.trend_7d) {
    trendChart.innerHTML = data.trend_7d
      .map(
        (d) => `
      <div class="trend-col" title="${escapeHtml(d.date)}: Used ${d.consumed}, Donated ${d.donated}, Wasted ${d.wasted}">
        <div class="trend-bars">
          <span class="trend-bar used" style="height:${Math.max(6, d.consumed_pct)}%"></span>
          <span class="trend-bar donated" style="height:${Math.max(6, d.donated_pct)}%"></span>
          <span class="trend-bar wasted" style="height:${Math.max(6, d.wasted_pct)}%"></span>
        </div>
        <span>${escapeHtml(d.label)}</span>
      </div>`
      )
      .join('');
  }

  if (data.sage) {
    renderSageState(data.sage);
  }
  renderInsightAt(window.__FW_INSIGHT_INDEX__ || 0);
}

function renderInsightAt(idx) {
  const list = window.__FW_INSIGHTS__ || [];
  if (!list.length) return;
  const safeIdx = ((idx % list.length) + list.length) % list.length;
  window.__FW_INSIGHT_INDEX__ = safeIdx;
  const tip = list[safeIdx];
  const badge = document.getElementById('insightBadge');
  const title = document.getElementById('insightTitle');
  const body = document.getElementById('insightBody');
  const link = document.getElementById('insightAction');
  if (badge) badge.textContent = tip.badge;
  if (title) title.textContent = tip.title;
  if (body) body.textContent = tip.body;
  if (link) {
    link.textContent = `${tip.action_label} →`;
    link.href = tip.action_url;
  }
}

function nextInsight() {
  renderInsightAt((window.__FW_INSIGHT_INDEX__ || 0) + 1);
}

function switchDashboardTab(tabKey) {
  document.querySelectorAll('[data-dash-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.dashTab === tabKey);
  });
  document.querySelectorAll('[data-dash-pane]').forEach((pane) => {
    pane.classList.toggle('active', pane.dataset.dashPane === tabKey);
  });
}

function initGreeting() {
  const el = document.getElementById('dynamicGreeting');
  if (!el) return;
  const h = new Date().getHours();
  if (h < 12) el.textContent = 'Good morning!';
  else if (h < 17) el.textContent = 'Good afternoon!';
  else el.textContent = 'Good evening!';
}

function bindSharedActionModals() {
  const donateForm = document.getElementById('quickDonateForm');
  if (donateForm) {
    donateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const itemId = document.getElementById('qd-item-id').value;
      const qty = document.getElementById('qd-qty').value;
      const ngoSel = document.getElementById('qd-ngo');
      const customRec = document.getElementById('qd-recipient').value.trim();
      const recipient = customRec || (ngoSel ? ngoSel.value : '');
      try {
        const res = await apiPost(`/api/items/${itemId}/donate`, { quantity: qty, recipient });
        closeModal('quickDonateModal');
        donateForm.reset();
        applyOutcomeToPage(res);
      } catch (err) {
        showToast(err.message, { isError: true });
      }
    });
  }

  const wasteForm = document.getElementById('quickWasteForm');
  if (wasteForm) {
    wasteForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const itemId = document.getElementById('qw-item-id').value;
      const qty = document.getElementById('qw-qty').value;
      const reason = document.getElementById('qw-reason').value;
      try {
        const res = await apiPost(`/api/items/${itemId}/waste`, { quantity: qty, reason });
        closeModal('quickWasteModal');
        wasteForm.reset();
        applyOutcomeToPage(res);
      } catch (err) {
        showToast(err.message, { isError: true });
      }
    });
  }
}

function initDashboard() {
  initGreeting();
  if (window.__FW_DASHBOARD__) {
    renderDashboard(window.__FW_DASHBOARD__);
  }
  refreshSageStatus();

  const quickAddForm = document.getElementById('quickAddForm');
  if (quickAddForm) {
    quickAddForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(quickAddForm);
      const payload = Object.fromEntries(fd.entries());
      try {
        const res = await apiPost('/api/items', payload);
        closeModal('quickAddModal');
        quickAddForm.reset();
        const purchaseInput = quickAddForm.querySelector('[name="purchase_date"]');
        if (purchaseInput && purchaseInput.dataset.today) {
          purchaseInput.value = purchaseInput.dataset.today;
        }
        setExpiryOffset('qa-expiry', 4);
        showToast(res.message);
        if (res.dashboard) renderDashboard(res.dashboard);
      } catch (err) {
        showToast(err.message, { isError: true });
      }
    });
  }

  const settingsForm = document.getElementById('settingsForm');
  if (settingsForm) {
    settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(settingsForm);
      const payload = Object.fromEntries(fd.entries());
      try {
        const res = await apiPost('/api/settings', payload);
        closeModal('settingsModal');
        showToast(res.message);
        if (res.dashboard) renderDashboard(res.dashboard);
      } catch (err) {
        showToast(err.message, { isError: true });
      }
    });
  }
}

/* Inventory Live Filtering & Sorting (debounced + DocumentFragment) */
let activeStatusFilter = 'all';
let invFilterTimer = null;

function setInventoryStatusFilter(status, btn) {
  activeStatusFilter = status;
  document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
  if (btn) btn.classList.add('active');
  filterInventoryTable();
}

function debouncedFilterInventory() {
  clearTimeout(invFilterTimer);
  invFilterTimer = setTimeout(filterInventoryTable, 60);
}

function filterInventoryTable() {
  const tbody = document.getElementById('inventoryTbody');
  if (!tbody) return;
  const q = (document.getElementById('invSearch')?.value || '').trim().toLowerCase();
  const cat = document.getElementById('invCategory')?.value || '';
  const sortBy = document.getElementById('invSort')?.value || 'expiry';

  const rows = Array.from(tbody.querySelectorAll('tr[data-name]'));
  const allChip = document.getElementById('invAllChip');
  if (allChip) allChip.textContent = `All (${rows.length})`;

  const visible = [];
  rows.forEach((tr) => {
    const name = tr.dataset.name || '';
    const rCat = tr.dataset.category || '';
    const rStatus = tr.dataset.status || '';
    const show =
      (!q || name.includes(q)) &&
      (!cat || rCat === cat) &&
      (activeStatusFilter === 'all' || rStatus === activeStatusFilter);
    tr.style.display = show ? '' : 'none';
    if (show) visible.push(tr);
  });

  visible.sort((a, b) => {
    if (sortBy === 'name') return (a.dataset.name || '').localeCompare(b.dataset.name || '');
    if (sortBy === 'qty') return Number(b.dataset.qty || 0) - Number(a.dataset.qty || 0);
    return Number(a.dataset.days || 0) - Number(b.dataset.days || 0);
  });
  const frag = document.createDocumentFragment();
  visible.forEach((tr) => frag.appendChild(tr));
  tbody.appendChild(frag);

  const countEl = document.getElementById('invResultCount');
  if (countEl) countEl.textContent = `${visible.length} item${visible.length === 1 ? '' : 's'}`;
}

/* --------------------------------------------------------------------------
   Sage AI Guide & 5-Day Expiry Reminder Widget
   -------------------------------------------------------------------------- */
function ensureSageWidget() {
  if (document.getElementById('sageFab')) return;

  const fab = document.createElement('button');
  fab.id = 'sageFab';
  fab.type = 'button';
  fab.className = 'sage-fab';
  fab.setAttribute('aria-label', 'Open Sage AI Kitchen Guide');
  fab.innerHTML = `<span>✦ Sage</span><span class="sage-fab-badge" id="sageBadge" style="display:none">0</span>`;
  fab.addEventListener('click', toggleSageDrawer);
  document.body.appendChild(fab);

  const drawer = document.createElement('aside');
  drawer.id = 'sageDrawer';
  drawer.className = 'sage-drawer';
  drawer.setAttribute('aria-label', 'Sage Kitchen AI Guide');
  drawer.innerHTML = `
    <div class="sage-drawer-head">
      <div class="sage-drawer-title">
        <div class="sage-avatar" style="background:rgba(255,255,255,.18);box-shadow:none;">✦</div>
        <div>
          <strong>Sage · Kitchen AI Guide</strong>
          <small>5-day expiry reminders &amp; zero-waste coaching</small>
        </div>
      </div>
      <button type="button" class="close-btn" style="background:rgba(255,255,255,.2);color:#fff;" onclick="toggleSageDrawer(false)">×</button>
    </div>
    <div class="sage-drawer-tabs">
      <button type="button" class="tab-btn active" data-sage-tab="reminders" onclick="switchSageTab('reminders')">
        5-Day Alerts <span class="tab-badge warn" id="sageTabCount">0</span>
      </button>
      <button type="button" class="tab-btn" data-sage-tab="guide" onclick="switchSageTab('guide')">
        Ask Sage
      </button>
      <a href="/assistant" class="text-link" style="margin-left:auto;align-self:center;">Full view ↗</a>
    </div>
    <div class="sage-drawer-body" id="sageRemindersPane"></div>
    <div class="sage-drawer-body" id="sageGuidePane" style="display:none;">
      <div class="prompt-chips">
        <button type="button" class="preset-chip" onclick="askSageInDrawer('What recipes can I cook with my available foods?')">🍳 Recipes</button>
        <button type="button" class="preset-chip" onclick="askSageInDrawer('Before what time should I use my items?')">⏰ Use-before</button>
        <button type="button" class="preset-chip" onclick="askSageInDrawer('Which NGOs are nearest to me in Bangalore?')">♡ Nearby NGOs</button>
        <button type="button" class="preset-chip" onclick="askSageInDrawer('Show active restaurant and shopping mart surplus')">🏪 Mart surplus</button>
      </div>
      <div class="chat-messages" id="sageDrawerMessages" style="min-height:190px;max-height:280px;"></div>
    </div>
    <div class="sage-drawer-foot" id="sageDrawerFoot" style="display:none;">
      <form id="sageDrawerForm" class="chat-form" style="margin-top:0;">
        <input id="sageDrawerInput" placeholder="Ask Sage about expiry, recipes, or tips..." required>
        <button type="submit" class="btn primary tiny">Send</button>
      </form>
    </div>
  `;
  document.body.appendChild(drawer);

  document.getElementById('sageDrawerForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('sageDrawerInput');
    if (input && input.value.trim()) {
      askSageInDrawer(input.value.trim());
      input.value = '';
    }
  });
}

function toggleSageDrawer(forceState) {
  ensureSageWidget();
  const drawer = document.getElementById('sageDrawer');
  if (!drawer) return;
  const open = typeof forceState === 'boolean' ? forceState : !drawer.classList.contains('open');
  drawer.classList.toggle('open', open);
  if (open) {
    apiPost('/api/agent/reminders/read-all', {}).then((res) => {
      if (res.agent) renderSageState(res.agent);
    }).catch(() => {});
  }
}

function switchSageTab(tab) {
  document.querySelectorAll('[data-sage-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.sageTab === tab);
  });
  const remPane = document.getElementById('sageRemindersPane');
  const guidePane = document.getElementById('sageGuidePane');
  const foot = document.getElementById('sageDrawerFoot');
  if (remPane) remPane.style.display = tab === 'reminders' ? 'flex' : 'none';
  if (guidePane) guidePane.style.display = tab === 'guide' ? 'flex' : 'none';
  if (foot) foot.style.display = tab === 'guide' ? 'block' : 'none';
}

function renderSageState(agent) {
  ensureSageWidget();
  const reminders = agent.reminders || [];
  const badge = document.getElementById('sageBadge');
  const tabCount = document.getElementById('sageTabCount');
  if (badge) {
    badge.textContent = reminders.length;
    badge.style.display = reminders.length > 0 ? 'inline-block' : 'none';
  }
  if (tabCount) tabCount.textContent = reminders.length;

  const bannerText = document.getElementById('sageBannerText');
  if (bannerText) {
    bannerText.textContent = reminders.length
      ? `${reminders.length} item${reminders.length === 1 ? '' : 's'} within Sage's 5-day expiry reminder window — ${reminders[0].message}`
      : 'All clear! Sage found zero items expiring in the next 5 days.';
  }

  const pane = document.getElementById('sageRemindersPane');
  if (pane) {
    if (!reminders.length) {
      pane.innerHTML = `<div class="empty-state"><span>✦</span><strong>No 5-day expiry alerts</strong><p>Sage is watching your inventory and will alert you 5 days before anything expires.</p></div>`;
    } else {
      const notifBtn =
        'Notification' in window && Notification.permission === 'default'
          ? `<button type="button" class="btn tiny secondary" onclick="enableBrowserExpiryAlerts()" style="align-self:flex-start;">🔔 Enable browser alerts</button>`
          : '';
      pane.innerHTML =
        notifBtn +
        reminders
          .map((r) => {
            const cls = r.reminder_type === 'expired' ? 'is-expired' : r.reminder_type === 'urgent_today' ? 'is-urgent' : '';
            const statusCls = r.reminder_type === 'expired' ? 'danger' : r.reminder_type === 'urgent_today' ? 'warning' : 'info';
            const badgeText =
              r.days_left < 0
                ? `${Math.abs(r.days_left)}d overdue`
                : r.days_left === 0
                ? 'Today'
                : `${r.days_left}d left`;
            return `
              <div class="sage-rem-card ${cls}">
                <div class="sage-rem-top">
                  <strong>${escapeHtml(r.item_name)}</strong>
                  <span class="status ${statusCls}">${escapeHtml(badgeText)}</span>
                </div>
                <p>${escapeHtml(r.message)}</p>
                <div class="row-actions">
                  <button type="button" class="action-chip chip-use" onclick="consumeItem(${r.item_id})">✓ Used</button>
                  <button type="button" class="action-chip" data-recipe-item="${escapeHtml(r.item_name)}" onclick="switchSageTab('guide'); askSageInDrawer('Give me a quick recipe using ' + this.dataset.recipeItem)">🍳 Recipe</button>
                  <button type="button" class="action-chip" onclick="dismissSageReminder(${r.id})">Dismiss</button>
                </div>
              </div>`;
          })
          .join('');
    }
  }

  const msgs = document.getElementById('sageDrawerMessages');
  if (msgs) {
    const welcome = `<div class="chat-bubble assistant">Hi, I'm Sage! I send 5-day expiry reminders and guide you on recipes, storage, and zero-waste habits.</div>`;
    if (agent.history) {
      const histHtml = agent.history
        .map(
          (m) =>
            `<div class="chat-bubble ${m.role === 'user' ? 'user' : 'assistant'}">${escapeHtml(m.content)}</div>`
        )
        .join('');
      msgs.innerHTML = welcome + histHtml;
      msgs.scrollTop = msgs.scrollHeight;
    } else if (!msgs.children.length) {
      msgs.innerHTML = welcome;
    }
  }
}

async function refreshSageStatus() {
  try {
    const res = await fetch('/api/agent/status');
    const data = await res.json();
    if (data.ok && data.agent) renderSageState(data.agent);
  } catch {
    // Non-fatal background sync
  }
}

async function dismissSageReminder(reminderId) {
  try {
    const res = await apiPost(`/api/agent/reminders/${reminderId}/dismiss`, {});
    if (res.agent) renderSageState(res.agent);
    showToast('Reminder dismissed.');
  } catch (err) {
    showToast(err.message, { isError: true });
  }
}

async function askSageInDrawer(text) {
  ensureSageWidget();
  switchSageTab('guide');
  const msgs = document.getElementById('sageDrawerMessages');
  if (!msgs || !text.trim()) return;

  const u = document.createElement('div');
  u.className = 'chat-bubble user';
  u.textContent = text;
  msgs.appendChild(u);

  const a = document.createElement('div');
  a.className = 'chat-bubble assistant';
  a.textContent = 'Sage is thinking...';
  msgs.appendChild(a);
  msgs.scrollTop = msgs.scrollHeight;

  try {
    const res = await apiPost('/api/agent/chat', { question: text });
    a.textContent = res.answer;
  } catch (err) {
    a.textContent = 'Could not reach Sage: ' + err.message;
  }
  msgs.scrollTop = msgs.scrollHeight;
}

async function enableBrowserExpiryAlerts() {
  if (!('Notification' in window)) return;
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      showToast('Browser 5-day expiry alerts enabled!');
      const res = await fetch('/api/agent/status').then((r) => r.json());
      const first = res?.agent?.reminders?.[0];
      if (first) {
        new Notification(`Sage · ${first.item_name}`, { body: first.message });
      }
      refreshSageStatus();
    } else if (perm === 'denied') {
      showToast('Browser notifications are blocked in your browser settings.', { isError: true });
    }
  } catch (err) {
    showToast(err.message || 'Could not enable browser alerts.', { isError: true });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initThemeIcon();
  bindSharedActionModals();
  ensureSageWidget();
  if (document.getElementById('dashboardRoot')) {
    initDashboard();
  } else {
    refreshSageStatus();
  }
  if (document.getElementById('inventoryTbody')) {
    filterInventoryTable();
  }
});

// ---------------------------------------------------------------------------
// Web Multilingual Voice Assistant (EN / HI / KN + Gemini Audio/Intent)
// ---------------------------------------------------------------------------
const fwVoiceState = {
  recorder: null,
  stream: null,
  chunks: [],
  listening: false,
  ttsEnabled: true,
  history: [],
};

function _fwSetVoiceError(msg) {
  const el = document.getElementById('webVoiceError');
  if (!el) return;
  if (!msg) {
    el.style.display = 'none';
    el.textContent = '';
  } else {
    el.style.display = 'block';
    el.textContent = msg;
  }
}

function _fwSetVoiceStatus(text, waveActive = false, listening = false) {
  const st = document.getElementById('webVoiceStatus');
  const wave = document.getElementById('webVoiceWave');
  const btn = document.getElementById('webVoiceMicBtn');
  const cancel = document.getElementById('webVoiceCancelBtn');
  const rec = document.getElementById('webVoiceRecLabel');
  if (st) st.textContent = text;
  if (wave) wave.classList.toggle('active', waveActive);
  if (btn) {
    btn.classList.toggle('listening', listening);
    btn.textContent = listening ? '■' : '🎤';
  }
  if (cancel) cancel.style.visibility = listening ? 'visible' : 'hidden';
  if (rec) rec.textContent = listening ? 'STOP' : '';
}

function openWebVoiceModal() {
  const modal = document.getElementById('webVoiceModal');
  if (!modal) return;
  if (modal.classList.contains('show')) {
    closeWebVoiceModal();
    return;
  }
  closeWebCameraModal();
  if (typeof toggleSageDrawer === 'function') toggleSageDrawer(false);
  modal.classList.add('show');
  _fwSetVoiceError('');
}

function closeWebVoiceModal() {
  cancelWebVoiceRecording();
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  const modal = document.getElementById('webVoiceModal');
  if (modal) modal.classList.remove('show');
}

function toggleWebVoiceTts() {
  fwVoiceState.ttsEnabled = !fwVoiceState.ttsEnabled;
  const btn = document.getElementById('webVoiceTtsBtn');
  if (btn) btn.textContent = fwVoiceState.ttsEnabled ? '🔊' : '🔇';
  if (!fwVoiceState.ttsEnabled && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function clearWebVoiceChat() {
  fwVoiceState.history = [];
  const chat = document.getElementById('webVoiceChat');
  if (chat) chat.innerHTML = '';
}

function _fwAppendVoiceBubble(role, text, meta = '', badge = '', pendingIntent = null) {
  const chat = document.getElementById('webVoiceChat');
  if (!chat) return null;
  const samples = chat.querySelector('.fw-voice-samples');
  if (samples) samples.remove();

  const wrap = document.createElement('div');
  wrap.className = `fw-v-bubble ${role}`;
  if (meta) {
    const m = document.createElement('div');
    m.className = 'fw-v-meta';
    m.textContent = meta;
    wrap.appendChild(m);
  }
  const body = document.createElement('div');
  body.textContent = text;
  wrap.appendChild(body);
  if (badge) {
    const b = document.createElement('div');
    b.className = 'fw-v-badge';
    b.textContent = badge;
    wrap.appendChild(b);
  }
  if (pendingIntent) {
    const row = document.createElement('div');
    row.className = 'fw-v-confirm';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.onclick = () => row.remove();
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'danger';
    okBtn.textContent = pendingIntent.confirm_label || 'Confirm';
    okBtn.onclick = async () => {
      row.remove();
      await _fwExecuteWebIntent(pendingIntent);
    };
    row.appendChild(cancelBtn);
    row.appendChild(okBtn);
    wrap.appendChild(row);
  }
  chat.appendChild(wrap);
  chat.scrollTop = chat.scrollHeight;
  return wrap;
}

function _fwSpeakText(text, locale) {
  if (!fwVoiceState.ttsEnabled || !('speechSynthesis' in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = locale || 'en-IN';
    u.rate = 0.98;
    _fwSetVoiceStatus('Speaking response…', true, false);
    u.onend = () => _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
    u.onerror = () => _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
    window.speechSynthesis.speak(u);
  } catch {
    _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
  }
}

async function _fwExecuteWebIntent(intent) {
  const p = intent.params || {};
  const screenMap = {
    dashboard: '/',
    inventory: '/inventory',
    surplus: '/surplus-hub',
    ngos: '/donations',
    donations: '/donations',
    sage: '/assistant',
    at_risk: '/at-risk',
    analytics: '/analytics',
    notifications: '/at-risk',
    profile: '/',
    settings: '/',
  };
  try {
    if (intent.action === 'NAVIGATE') {
      if (p.screen === 'camera') {
        closeWebVoiceModal();
        openWebCameraModal();
        return;
      }
      const target = screenMap[p.screen] || '/';
      setTimeout(() => { window.location.href = target; }, 750);
    } else if (intent.action === 'ADD_ITEM') {
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: p.name || 'Grocery Item',
          category: p.category || 'Other',
          quantity: Number(p.quantity) || 1,
          unit: p.unit || 'pcs',
          expiry_date: p.expiry_date || new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
        }),
      }).then((r) => r.json());
      if (res.ok) {
        showToast(res.message || 'Item added to inventory!');
        setTimeout(() => { window.location.href = '/inventory'; }, 850);
      }
    } else if (intent.action === 'CONSUME_ITEM' && p.item_id) {
      await fetch(`/api/items/${p.item_id}/consume`, { method: 'POST' });
      showToast(`Marked ${p.name || 'item'} as used.`);
      setTimeout(() => window.location.reload(), 700);
    } else if (intent.action === 'DONATE_ITEM' && p.item_id) {
      await fetch(`/api/items/${p.item_id}/donate`, { method: 'POST' });
      showToast(`Moved ${p.name || 'item'} to donations.`);
      setTimeout(() => window.location.reload(), 700);
    } else if (intent.action === 'WASTE_ITEM' && p.item_id) {
      await fetch(`/api/items/${p.item_id}/waste`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: p.reason || 'Spoiled' }),
      });
      showToast(`Logged ${p.name || 'item'} as waste.`);
      setTimeout(() => window.location.reload(), 700);
    } else if (intent.action === 'DELETE_ITEM' && p.item_id) {
      await fetch(`/api/items/${p.item_id}`, { method: 'DELETE' });
      showToast(`Deleted ${p.name || 'item'}.`);
      setTimeout(() => window.location.reload(), 700);
    } else if (intent.action === 'SEARCH_INVENTORY' || intent.action === 'FILTER_INVENTORY') {
      const q = p.query || p.category || '';
      setTimeout(() => {
        window.location.href = '/inventory' + (q ? `?q=${encodeURIComponent(q)}` : '');
      }, 750);
    } else if (intent.action === 'GET_NGOS') {
      setTimeout(() => { window.location.href = '/donations'; }, 850);
    } else if (intent.action === 'GET_RECIPES') {
      setTimeout(() => { window.location.href = '/at-risk?recipes=1'; }, 850);
    } else if (intent.action === 'SET_THEME') {
      if (p.mode === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('fw_theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('fw_theme', 'light');
      }
      initThemeIcon();
    } else if (intent.action === 'LOGOUT') {
      window.location.href = '/logout';
    }
  } catch (err) {
    _fwSetVoiceError(err.message || 'Could not execute action.');
  }
}

async function sendWebVoiceText(rawText) {
  const text = (rawText || '').trim();
  if (!text) return;
  _fwSetVoiceError('');
  _fwSetVoiceStatus('Understanding your command…', false, false);
  const userBubble = _fwAppendVoiceBubble('user', text);
  try {
    const res = await fetch('/api/voice/intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        history: fwVoiceState.history.slice(-6),
        current_screen: window.location.pathname,
      }),
    }).then((r) => r.json());
    if (!res.ok || !res.intent) {
      throw new Error(res.error || 'Could not understand command.');
    }
    const intent = res.intent;
    const badgeEl = document.getElementById('webVoiceLangBadge');
    if (badgeEl) badgeEl.textContent = `${intent.language_label || 'English'} · Auto`;
    if (userBubble) {
      const m = document.createElement('div');
      m.className = 'fw-v-meta';
      m.textContent = (intent.language_label || intent.language) + (intent.mixed ? ' · Mixed' : '');
      userBubble.prepend(m);
    }
    fwVoiceState.history.push({ role: 'user', content: text });
    fwVoiceState.history.push({ role: 'assistant', content: intent.reply });

    _fwAppendVoiceBubble(
      'assistant',
      intent.reply,
      intent.language_label || '',
      intent.requires_confirmation ? 'Confirmation required' : intent.action,
      intent.requires_confirmation ? intent : null
    );
    _fwSpeakText(intent.reply, intent.tts_locale);
    if (!intent.requires_confirmation) {
      await _fwExecuteWebIntent(intent);
    }
    if (!fwVoiceState.ttsEnabled) {
      _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
    }
  } catch (err) {
    _fwSetVoiceError(err.message || 'Voice request failed.');
    _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
  }
}

function submitWebVoiceInput() {
  const inp = document.getElementById('webVoiceTextInput');
  if (!inp || !inp.value.trim()) return;
  const val = inp.value;
  inp.value = '';
  sendWebVoiceText(val);
}

async function toggleWebVoiceRecording() {
  if (fwVoiceState.listening) {
    if (fwVoiceState.recorder && fwVoiceState.recorder.state !== 'inactive') {
      fwVoiceState.recorder.stop();
    }
    return;
  }
  _fwSetVoiceError('');
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    _fwSetVoiceError('Microphone recording is not supported in this browser. Type your command below instead.');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    fwVoiceState.stream = stream;
    fwVoiceState.chunks = [];
    const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
    const rec = new MediaRecorder(stream, { mimeType: mime });
    fwVoiceState.recorder = rec;
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) fwVoiceState.chunks.push(e.data);
    };
    rec.onstop = async () => {
      fwVoiceState.listening = false;
      if (fwVoiceState.stream) {
        fwVoiceState.stream.getTracks().forEach((t) => t.stop());
        fwVoiceState.stream = null;
      }
      if (!fwVoiceState.chunks.length) {
        _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
        return;
      }
      const blob = new Blob(fwVoiceState.chunks, { type: mime });
      _fwSetVoiceStatus('Transcribing speech (auto-detecting EN / HI / KN)…', false, false);
      try {
        const b64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const tr = await fetch('/api/voice/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audio_base64: b64, filename: `speech.${ext}`, mime_type: mime }),
        }).then((r) => r.json());
        if (!tr.ok || !tr.text) {
          throw new Error(tr.error || 'Could not transcribe speech.');
        }
        await sendWebVoiceText(tr.text);
      } catch (err) {
        _fwSetVoiceError(err.message || 'Voice transcription failed.');
        _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
      }
    };
    rec.start();
    fwVoiceState.listening = true;
    _fwSetVoiceStatus('Listening… speak naturally (tap ■ to stop)', true, true);
  } catch (err) {
    _fwSetVoiceError('Microphone permission denied or unavailable. Please allow microphone access.');
    _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
  }
}

function cancelWebVoiceRecording() {
  fwVoiceState.chunks = [];
  fwVoiceState.listening = false;
  if (fwVoiceState.recorder && fwVoiceState.recorder.state !== 'inactive') {
    fwVoiceState.recorder.onstop = () => {};
    fwVoiceState.recorder.stop();
  }
  if (fwVoiceState.stream) {
    fwVoiceState.stream.getTracks().forEach((t) => t.stop());
    fwVoiceState.stream = null;
  }
  _fwSetVoiceStatus('Tap mic to speak (auto-detects EN / HI / KN)', false, false);
}

// ---------------------------------------------------------------------------
// Web Camera / Photo Food Scanner (Gemini Vision → Inventory)
// ---------------------------------------------------------------------------
let fwCamStream = null;
let fwDetectedItems = [];

function _fwDefaultExpiry(days = 4) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

function openWebCameraModal() {
  const modal = document.getElementById('webCameraModal');
  if (!modal) return;
  if (modal.classList.contains('show')) {
    closeWebCameraModal();
    return;
  }
  closeWebVoiceModal();
  if (typeof toggleSageDrawer === 'function') toggleSageDrawer(false);
  modal.classList.add('show');
  const exp = document.getElementById('webScanExpiry');
  if (exp && !exp.value) exp.value = _fwDefaultExpiry(4);
  document.getElementById('webCamError').style.display = 'none';
  document.getElementById('webCamNotice').style.display = 'none';
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeWebVoiceModal();
    closeWebCameraModal();
  }
});

function closeWebCameraModal() {
  stopWebLiveCamera();
  const modal = document.getElementById('webCameraModal');
  if (modal) modal.classList.remove('show');
}

async function startWebLiveCamera() {
  const errEl = document.getElementById('webCamError');
  errEl.style.display = 'none';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    document.getElementById('webPhotoFileInput').click();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    fwCamStream = stream;
    const video = document.getElementById('webLiveVideo');
    video.srcObject = stream;
    document.getElementById('webLiveCamWrap').style.display = 'block';
  } catch {
    errEl.style.display = 'block';
    errEl.textContent = 'Camera unavailable or permission denied. Try Upload Photo instead.';
  }
}

function stopWebLiveCamera() {
  if (fwCamStream) {
    fwCamStream.getTracks().forEach((t) => t.stop());
    fwCamStream = null;
  }
  const wrap = document.getElementById('webLiveCamWrap');
  if (wrap) wrap.style.display = 'none';
}

function captureWebLivePhoto() {
  const video = document.getElementById('webLiveVideo');
  if (!video || !video.videoWidth) return;
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  stopWebLiveCamera();
  _fwScanDataUrl(dataUrl, 'image/jpeg');
}

function handleWebPhotoFile(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onloadend = () => {
    _fwScanDataUrl(String(reader.result || ''), file.type || 'image/jpeg');
  };
  reader.readAsDataURL(file);
  input.value = '';
}

async function _fwScanDataUrl(dataUrl, mimeType) {
  const prevWrap = document.getElementById('webCamPreviewWrap');
  const prevImg = document.getElementById('webCamPreviewImg');
  const overlay = document.getElementById('webCamOverlay');
  const notice = document.getElementById('webCamNotice');
  const errEl = document.getElementById('webCamError');
  const results = document.getElementById('webCamResults');
  const list = document.getElementById('webCamItemsList');

  prevImg.src = dataUrl;
  prevWrap.style.display = 'block';
  overlay.style.display = 'flex';
  notice.style.display = 'none';
  errEl.style.display = 'none';
  results.style.display = 'none';
  fwDetectedItems = [];

  try {
    const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const res = await fetch('/api/inventory/scan-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_base64: b64, mime_type: mimeType }),
    }).then((r) => r.json());

    if (res.ok && res.vision_configured && Array.isArray(res.items) && res.items.length) {
      fwDetectedItems = res.items;
      list.innerHTML = '';
      res.items.forEach((it, idx) => {
        const row = document.createElement('label');
        row.className = 'fw-det-row';
        row.innerHTML = `<input type="checkbox" checked data-idx="${idx}"><div><strong></strong><br><small></small></div>`;
        row.querySelector('strong').textContent = it.name;
        row.querySelector('small').textContent = `${it.quantity} ${it.unit} · ${it.category} · Exp ${it.expiry_date}`;
        list.appendChild(row);
      });
      results.style.display = 'block';
      notice.style.display = 'block';
      notice.textContent = `Detected ${res.items.length} item(s) via ${res.provider || 'Vision AI'}. Confirm below to add to Inventory.`;
    } else {
      notice.style.display = 'block';
      notice.textContent = res.message || 'No items clearly detected — confirm or type the item below to add it.';
    }
  } catch (err) {
    errEl.style.display = 'block';
    errEl.textContent = err.message || 'Could not analyze image.';
  } finally {
    overlay.style.display = 'none';
  }
}

async function saveScannedWebItems() {
  const checked = Array.from(document.querySelectorAll('#webCamItemsList input[type="checkbox"]:checked'))
    .map((el) => fwDetectedItems[Number(el.dataset.idx)])
    .filter(Boolean);
  if (!checked.length) {
    showToast('Select at least one detected item.', { isError: true });
    return;
  }
  const btn = document.getElementById('webCamAddBtn');
  if (btn) btn.disabled = true;
  try {
    for (const it of checked) {
      await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: it.name,
          category: it.category,
          quantity: it.quantity,
          unit: it.unit,
          expiry_date: it.expiry_date,
          notes: it.notes || 'Added via web camera scan',
        }),
      });
    }
    showToast(`Added ${checked.length} item(s) to inventory!`);
    closeWebCameraModal();
    setTimeout(() => { window.location.href = '/inventory'; }, 550);
  } catch (err) {
    showToast(err.message || 'Failed to save items.', { isError: true });
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function saveManualWebScanItem() {
  const name = document.getElementById('webScanName').value.trim();
  const qty = Number(document.getElementById('webScanQty').value) || 1;
  const unit = document.getElementById('webScanUnit').value || 'pcs';
  const category = document.getElementById('webScanCategory').value || 'Vegetables';
  const expiry = document.getElementById('webScanExpiry').value || _fwDefaultExpiry(4);
  if (!name) {
    showToast('Enter an item name first.', { isError: true });
    return;
  }
  try {
    const res = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, category, quantity: qty, unit, expiry_date: expiry, notes: 'Added via FoodWise Camera' }),
    }).then((r) => r.json());
    if (!res.ok) throw new Error(res.error || 'Could not add item.');
    showToast(`Added ${name} to inventory!`);
    closeWebCameraModal();
    setTimeout(() => { window.location.href = '/inventory'; }, 550);
  } catch (err) {
    showToast(err.message || 'Failed to add item.', { isError: true });
  }
}
