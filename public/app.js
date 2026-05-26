// ═══════════════════════════════════════════
// Google Play Refund Checker — Frontend JS
// ═══════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  initParticles();
  initFileUpload();
  initForm();
  loadSavedPackageName();
});

// ═══ Particles Background ═══
function initParticles() {
  const container = document.getElementById('particles');
  for (let i = 0; i < 30; i++) {
    const particle = document.createElement('div');
    particle.className = 'particle';
    particle.style.left = Math.random() * 100 + '%';
    particle.style.animationDuration = (8 + Math.random() * 12) + 's';
    particle.style.animationDelay = Math.random() * 10 + 's';
    particle.style.width = (1 + Math.random() * 2) + 'px';
    particle.style.height = particle.style.width;
    particle.style.opacity = 0.1 + Math.random() * 0.3;
    container.appendChild(particle);
  }
}

// ═══ File Upload ═══
let selectedFile = null;

function initFileUpload() {
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('serviceAccount');
  const uploadContent = document.getElementById('uploadContent');
  const fileSelected = document.getElementById('fileSelected');
  const removeBtn = document.getElementById('removeFile');

  // Click to open file dialog
  dropZone.addEventListener('click', (e) => {
    if (e.target === removeBtn || removeBtn.contains(e.target)) return;
    fileInput.click();
  });

  // File selected via dialog
  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFileSelect(e.target.files[0]);
    }
  });

  // Drag & drop
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  });

  // Remove file
  removeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    selectedFile = null;
    fileInput.value = '';
    uploadContent.style.display = '';
    fileSelected.style.display = 'none';
    dropZone.style.borderColor = '';
  });
}

function handleFileSelect(file) {
  if (!file.name.endsWith('.json')) {
    showToast('Vui lòng chọn file .json', 'error');
    return;
  }

  selectedFile = file;
  const uploadContent = document.getElementById('uploadContent');
  const fileSelected = document.getElementById('fileSelected');
  const dropZone = document.getElementById('dropZone');

  document.getElementById('fileName').textContent = file.name;
  document.getElementById('fileSize').textContent = formatFileSize(file.size);

  uploadContent.style.display = 'none';
  fileSelected.style.display = 'flex';
  dropZone.style.borderColor = 'rgba(34, 197, 94, 0.4)';
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// ═══ Form Submission ═══
function initForm() {
  const form = document.getElementById('refundForm');
  const clearBtn = document.getElementById('clearLogs');
  const exportBtn = document.getElementById('exportBtn');

  form.addEventListener('submit', handleSubmit);
  clearBtn.addEventListener('click', clearLogs);
  exportBtn.addEventListener('click', exportJSON);
}

let lastResultData = null;

async function handleSubmit(e) {
  e.preventDefault();

  const packageName = document.getElementById('packageName').value.trim();
  const submitBtn = document.getElementById('submitBtn');
  const btnText = submitBtn.querySelector('.btn-text');
  const btnIcon = submitBtn.querySelector('.btn-icon');
  const btnLoading = submitBtn.querySelector('.btn-loading');

  // Validate
  if (!packageName) {
    showToast('Vui lòng nhập Package Name!', 'error');
    document.getElementById('packageName').focus();
    return;
  }

  if (!selectedFile) {
    showToast('Vui lòng upload file Service Account JSON!', 'error');
    return;
  }

  // Save package name
  localStorage.setItem('lastPackageName', packageName);

  // UI loading state
  submitBtn.disabled = true;
  btnText.style.display = 'none';
  btnIcon.style.display = 'none';
  btnLoading.style.display = 'inline-flex';

  // Reset panels
  hidePanel('errorPanel');
  hidePanel('resultsPanel');
  showPanel('logsPanel');
  clearLogs();

  addLog('info', `🚀 Bắt đầu kiểm tra refund cho: ${packageName}`);

  try {
    const formData = new FormData();
    formData.append('packageName', packageName);
    formData.append('serviceAccount', selectedFile);

    addLog('info', '📡 Đang gửi request đến server...');

    const response = await fetch('/api/check-refund', {
      method: 'POST',
      body: formData,
    });

    const result = await response.json();

    // Display server logs
    if (result.logs) {
      result.logs.forEach((log) => addLog(log.type, log.message));
    }

    if (result.success) {
      lastResultData = result.data;
      displayResults(result.data);
      showPanel('resultsPanel');
      addLog('success', '🎉 Hoàn tất kiểm tra!');
    } else {
      displayError(result.error);
      showPanel('errorPanel');
    }
  } catch (err) {
    addLog('error', `❌ Lỗi kết nối: ${err.message}`);
    displayError({
      code: 'NETWORK',
      title: '❌ Lỗi kết nối',
      message: 'Không thể kết nối đến server.',
      solutions: [
        'Kiểm tra server đang chạy (node server.js)',
        'Kiểm tra port 3000 không bị chặn',
        'Thử refresh trang và thử lại',
      ],
    });
    showPanel('errorPanel');
  } finally {
    submitBtn.disabled = false;
    btnText.style.display = '';
    btnIcon.style.display = '';
    btnLoading.style.display = 'none';
  }
}

// ═══ Logs ═══
function addLog(type, message) {
  const container = document.getElementById('logsContainer');
  const entry = document.createElement('div');
  entry.className = `log-entry log-${type}`;

  const time = new Date().toLocaleTimeString('vi-VN');
  entry.innerHTML = `
    <span class="log-time">${time}</span>
    <span class="log-message">${escapeHtml(message)}</span>
  `;

  container.appendChild(entry);
  container.scrollTop = container.scrollHeight;
}

function clearLogs() {
  document.getElementById('logsContainer').innerHTML = '';
}

// ═══ Error Display ═══
function displayError(error) {
  if (!error) return;
  document.getElementById('errorTitle').textContent = error.title || 'Lỗi không xác định';
  document.getElementById('errorMessage').textContent = error.message || '';

  const solutionsList = document.getElementById('errorSolutions');
  solutionsList.innerHTML = '';
  if (error.solutions) {
    error.solutions.forEach((sol) => {
      const li = document.createElement('li');
      li.textContent = sol;
      solutionsList.appendChild(li);
    });
  }
}

// ═══ Results Display ═══
function displayResults(data) {
  // Stats
  document.getElementById('statTotal').textContent = data.totalCount;
  document.getElementById('statPages').textContent = data.pageCount;
  document.getElementById('statRange').textContent = `${data.timeRange.start} → ${data.timeRange.end}`;

  if (data.totalCount === 0) {
    showPanel('emptyState');
    hidePanel('tableSection');
    hidePanel('reasonStatsSection');
    hidePanel('sourceStatsSection');
    return;
  }

  hidePanel('emptyState');

  // Reason stats chart
  if (Object.keys(data.reasonStats).length > 0) {
    showPanel('reasonStatsSection');
    renderChart('reasonChart', data.reasonStats, data.totalCount, getReasonColors());
  }

  // Source stats chart
  if (Object.keys(data.sourceStats).length > 0) {
    showPanel('sourceStatsSection');
    renderChart('sourceChart', data.sourceStats, data.totalCount, {
      USER: '#f59e0b',
      DEVELOPER: '#6366f1',
      GOOGLE: '#ef4444',
    });
  }

  // Table
  showPanel('tableSection');
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = '';

  data.purchases.forEach((p, i) => {
    const tr = document.createElement('tr');
    const reasonColor = p.reason.color || '#94a3b8';
    tr.innerHTML = `
      <td style="color:var(--text-muted); font-weight:600">${i + 1}</td>
      <td style="font-family:monospace; font-size:12px; color:var(--accent-light)">${escapeHtml(p.orderId)}</td>
      <td>${escapeHtml(p.purchaseTime)}</td>
      <td>${escapeHtml(p.voidedTime)}</td>
      <td><span class="reason-badge" style="background:${reasonColor}18; color:${reasonColor}; border:1px solid ${reasonColor}33">${escapeHtml(p.reason.label)}</span></td>
      <td><span class="source-badge">${escapeHtml(p.source.label)}</span></td>
      <td style="text-align:center; font-weight:600">${p.quantity}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderChart(containerId, stats, total, colors) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';

  const entries = Object.entries(stats).sort((a, b) => b[1] - a[1]);
  const max = entries[0]?.[1] || 1;

  entries.forEach(([key, count]) => {
    const pct = (count / max) * 100;
    const color = colors[key] || '#6366f1';
    const item = document.createElement('div');
    item.className = 'chart-bar-item';
    item.innerHTML = `
      <div class="chart-bar-label">
        <span class="chart-bar-name">${escapeHtml(key)}</span>
        <span class="chart-bar-count">${count}</span>
      </div>
      <div class="chart-bar-track">
        <div class="chart-bar-fill" style="width:0%; background:${color}"></div>
      </div>
    `;
    container.appendChild(item);

    // Animate bar
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        item.querySelector('.chart-bar-fill').style.width = pct + '%';
      });
    });
  });
}

function getReasonColors() {
  return {
    OTHER: '#94a3b8',
    REMORSE: '#f59e0b',
    NOT_RECEIVED: '#ef4444',
    DEFECTIVE: '#f97316',
    ACCIDENTAL_PURCHASE: '#8b5cf6',
    FRAUD: '#dc2626',
    FRIENDLY_FRAUD: '#be123c',
    CHARGEBACK: '#0ea5e9',
    UNACKNOWLEDGED_PURCHASE: '#6366f1',
    UNKNOWN: '#64748b',
  };
}

// ═══ Export JSON ═══
function exportJSON() {
  if (!lastResultData) return;

  const blob = new Blob([JSON.stringify(lastResultData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `voided-purchases-${lastResultData.packageName}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Đã xuất file JSON thành công!', 'success');
}

// ═══ Utilities ═══
function showPanel(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = '';
}

function hidePanel(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function loadSavedPackageName() {
  const saved = localStorage.getItem('lastPackageName');
  if (saved) {
    document.getElementById('packageName').value = saved;
  }
}

// ═══ Toast Notification ═══
function showToast(message, type = 'info') {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 14px 22px;
    border-radius: 12px;
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    font-weight: 600;
    z-index: 9999;
    animation: toastIn 0.3s ease-out;
    backdrop-filter: blur(12px);
    border: 1px solid;
    max-width: 360px;
  `;

  if (type === 'error') {
    toast.style.background = 'rgba(239, 68, 68, 0.15)';
    toast.style.color = '#fca5a5';
    toast.style.borderColor = 'rgba(239, 68, 68, 0.3)';
  } else if (type === 'success') {
    toast.style.background = 'rgba(34, 197, 94, 0.15)';
    toast.style.color = '#86efac';
    toast.style.borderColor = 'rgba(34, 197, 94, 0.3)';
  } else {
    toast.style.background = 'rgba(59, 130, 246, 0.15)';
    toast.style.color = '#93c5fd';
    toast.style.borderColor = 'rgba(59, 130, 246, 0.3)';
  }

  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease-in forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);

  // Add animation keyframes if not exists
  if (!document.getElementById('toastStyles')) {
    const style = document.createElement('style');
    style.id = 'toastStyles';
    style.textContent = `
      @keyframes toastIn { from { opacity:0; transform:translateX(30px); } to { opacity:1; transform:translateX(0); } }
      @keyframes toastOut { from { opacity:1; transform:translateX(0); } to { opacity:0; transform:translateX(30px); } }
    `;
    document.head.appendChild(style);
  }
}
