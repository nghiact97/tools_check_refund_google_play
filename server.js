const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { google } = require('googleapis');

const app = express();
const PORT = 3000;

// Detect if running inside pkg executable
const isPkg = typeof process.pkg !== 'undefined';

// Static files: inside pkg snapshot or normal __dirname
const publicPath = path.join(__dirname, 'public');

// Uploads: use OS temp dir (writable) when running as .exe
const uploadsDir = isPkg
  ? path.join(os.tmpdir(), 'gplay-refund-uploads')
  : path.join(__dirname, 'uploads');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const upload = multer({ dest: uploadsDir });

app.use(express.json());
app.use(express.static(publicPath));

// Bảng mã voidedReason
const VOIDED_REASONS = {
  0: { code: 'OTHER', label: 'Lý do khác', color: '#94a3b8' },
  1: { code: 'REMORSE', label: 'Đổi ý, hối hận', color: '#f59e0b' },
  2: { code: 'NOT_RECEIVED', label: 'Không nhận được sản phẩm', color: '#ef4444' },
  3: { code: 'DEFECTIVE', label: 'Sản phẩm lỗi', color: '#f97316' },
  4: { code: 'ACCIDENTAL_PURCHASE', label: 'Mua nhầm', color: '#8b5cf6' },
  5: { code: 'FRAUD', label: 'Gian lận', color: '#dc2626' },
  6: { code: 'FRIENDLY_FRAUD', label: 'Gian lận từ người quen', color: '#be123c' },
  7: { code: 'CHARGEBACK', label: 'Hoàn tiền qua ngân hàng', color: '#0ea5e9' },
  8: { code: 'UNACKNOWLEDGED_PURCHASE', label: 'Không xác nhận mua', color: '#6366f1' },
};

const VOIDED_SOURCES = {
  0: { code: 'USER', label: 'Người dùng tự hủy' },
  1: { code: 'DEVELOPER', label: 'Developer hủy qua API' },
  2: { code: 'GOOGLE', label: 'Google tự động hủy' },
};

// API endpoint to check voided purchases
app.post('/api/check-refund', upload.single('serviceAccount'), async (req, res) => {
  const logs = [];
  const addLog = (type, message) => {
    const timestamp = new Date().toLocaleTimeString('vi-VN');
    logs.push({ type, message, timestamp });
  };

  let uploadedFilePath = null;

  try {
    const { packageName } = req.body;
    uploadedFilePath = req.file?.path;

    if (!packageName || !packageName.trim()) {
      addLog('error', 'Package Name không được để trống!');
      return res.json({
        success: false,
        logs,
        error: {
          code: 'MISSING_PACKAGE',
          title: '⚠️ Thiếu Package Name',
          message: 'Vui lòng nhập Package Name của ứng dụng.',
          solutions: [
            'Mở Google Play Console → chọn app → xem Package name',
            'Package name có dạng: com.example.app hoặc vn.company.game',
          ],
        },
      });
    }

    if (!req.file) {
      addLog('error', 'Chưa upload file Service Account JSON!');
      return res.json({
        success: false,
        logs,
        error: {
          code: 'MISSING_FILE',
          title: '⚠️ Thiếu Service Account',
          message: 'Vui lòng upload file service-account.json',
          solutions: [
            'Vào Google Cloud Console → IAM & Admin → Service Accounts',
            'Chọn Service Account → tab KEYS → ADD KEY → Create new key → JSON',
            'Tải file JSON và upload lên đây',
          ],
        },
      });
    }

    // Parse service account JSON
    addLog('info', '📄 Đang đọc file Service Account...');
    let serviceAccountData;
    try {
      const fileContent = fs.readFileSync(uploadedFilePath, 'utf8');
      serviceAccountData = JSON.parse(fileContent);
    } catch (parseErr) {
      addLog('error', 'File Service Account không phải JSON hợp lệ!');
      return res.json({
        success: false,
        logs,
        error: {
          code: 'INVALID_JSON',
          title: '❌ File JSON không hợp lệ',
          message: 'File bạn upload không phải là file JSON hợp lệ.',
          solutions: [
            'Kiểm tra file có đuôi .json',
            'Mở file bằng Notepad kiểm tra nội dung',
            'Tải lại file JSON từ Google Cloud Console',
          ],
        },
      });
    }

    // Validate service account structure
    if (!serviceAccountData.client_email || !serviceAccountData.private_key) {
      addLog('error', 'File Service Account thiếu thông tin cần thiết!');
      return res.json({
        success: false,
        logs,
        error: {
          code: 'INVALID_SERVICE_ACCOUNT',
          title: '❌ Service Account không hợp lệ',
          message: 'File JSON thiếu trường client_email hoặc private_key.',
          solutions: [
            'Đảm bảo file là Service Account key (không phải OAuth client)',
            'File phải chứa: type, project_id, private_key, client_email',
            'Tạo lại key mới từ Google Cloud Console',
          ],
        },
      });
    }

    addLog('success', `✅ Service Account: ${serviceAccountData.client_email}`);
    addLog('info', `📦 Package Name: ${packageName.trim()}`);

    // Authenticate
    addLog('info', '🔑 Đang xác thực với Google...');
    const auth = new google.auth.GoogleAuth({
      credentials: serviceAccountData,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });

    const authClient = await auth.getClient();
    addLog('success', '✅ Xác thực thành công!');

    // Init API client
    addLog('info', '🔧 Khởi tạo Android Publisher API v3...');
    const androidpublisher = google.androidpublisher({
      version: 'v3',
      auth: authClient,
    });
    addLog('success', '✅ API client sẵn sàng!');

    // Calculate time range
    const nowMs = Date.now();
    const startMs = nowMs - 29 * 24 * 60 * 60 * 1000;
    addLog('info', `📅 Khoảng thời gian: ${new Date(startMs).toLocaleDateString('vi-VN')} → ${new Date(nowMs).toLocaleDateString('vi-VN')}`);

    // Call API with pagination
    addLog('info', '📡 Đang gọi API Voided Purchases...');
    let allVoidedPurchases = [];
    let nextPageToken = null;
    let pageCount = 0;

    do {
      pageCount++;
      const params = {
        packageName: packageName.trim(),
        startTime: String(startMs),
        endTime: String(nowMs),
        maxResults: 1000,
        includeQuantityBasedPartialRefund: true,
        type: 0,
      };
      if (nextPageToken) params.token = nextPageToken;

      addLog('info', `📄 Đang lấy trang ${pageCount}...`);
      const response = await androidpublisher.purchases.voidedpurchases.list(params);
      const data = response.data;

      if (data.voidedPurchases && data.voidedPurchases.length > 0) {
        allVoidedPurchases = allVoidedPurchases.concat(data.voidedPurchases);
        addLog('success', `✅ Trang ${pageCount}: tìm thấy ${data.voidedPurchases.length} giao dịch bị hủy`);
      } else {
        addLog('info', `ℹ️ Trang ${pageCount}: không có giao dịch bị hủy`);
      }

      nextPageToken = data.tokenPagination?.nextPageToken || null;
    } while (nextPageToken);

    // Process results
    const purchases = allVoidedPurchases.map((p) => ({
      orderId: p.orderId || 'N/A',
      purchaseTime: p.purchaseTimeMillis
        ? new Date(parseInt(p.purchaseTimeMillis)).toLocaleString('vi-VN')
        : 'N/A',
      voidedTime: p.voidedTimeMillis
        ? new Date(parseInt(p.voidedTimeMillis)).toLocaleString('vi-VN')
        : 'N/A',
      reason: VOIDED_REASONS[p.voidedReason] || { code: 'UNKNOWN', label: `Không xác định (${p.voidedReason})`, color: '#94a3b8' },
      source: VOIDED_SOURCES[p.voidedSource] || { code: 'UNKNOWN', label: `Không xác định (${p.voidedSource})` },
      quantity: p.voidedQuantity || 1,
      purchaseToken: p.purchaseToken ? p.purchaseToken.substring(0, 50) + '...' : 'N/A',
    }));

    // Stats
    const reasonStats = {};
    const sourceStats = {};
    allVoidedPurchases.forEach((p) => {
      const r = VOIDED_REASONS[p.voidedReason] || { code: 'UNKNOWN', label: 'Không xác định' };
      const s = VOIDED_SOURCES[p.voidedSource] || { code: 'UNKNOWN', label: 'Không xác định' };
      reasonStats[r.code] = (reasonStats[r.code] || 0) + 1;
      sourceStats[s.code] = (sourceStats[s.code] || 0) + 1;
    });

    addLog('success', `🎉 Hoàn tất! Tổng cộng ${allVoidedPurchases.length} giao dịch bị hủy/refund.`);

    return res.json({
      success: true,
      logs,
      data: {
        packageName: packageName.trim(),
        totalCount: allVoidedPurchases.length,
        pageCount,
        timeRange: {
          start: new Date(startMs).toLocaleDateString('vi-VN'),
          end: new Date(nowMs).toLocaleDateString('vi-VN'),
        },
        purchases,
        reasonStats,
        sourceStats,
      },
    });
  } catch (error) {
    const errCode = error.code || error.response?.status || 'UNKNOWN';
    const errMessage = error.response?.data?.error?.message || error.message;

    addLog('error', `❌ Lỗi ${errCode}: ${errMessage}`);

    let errorInfo;
    if (errCode === 403 || errMessage?.includes('403')) {
      errorInfo = {
        code: 403,
        title: '🔒 Lỗi 403 — Forbidden',
        message: 'Service Account không có quyền truy cập API cho app này.',
        solutions: [
          'Vào Google Play Console → Users and permissions',
          'Kiểm tra Service Account đã được mời chưa',
          'Cấp quyền: Financial data + Order management',
          'Thêm app vào App permissions',
          '⏳ Đợi 30 phút → 24 giờ để quyền đồng bộ',
        ],
      };
    } else if (errCode === 401 || errMessage?.includes('insufficient permissions')) {
      errorInfo = {
        code: 401,
        title: '🔑 Lỗi 401 — Insufficient Permissions',
        message: 'Service Account chưa được cấp đủ quyền trên Google Play Console.',
        solutions: [
          'Mở Google Play Console → Users and permissions',
          'Click vào email Service Account để xem chi tiết quyền',
          'Cấp quyền Financial data: "View financial data, orders, and cancellation survey responses"',
          'Cấp quyền Order management: "Manage orders and subscriptions"',
          'Thêm app vào phần App permissions → Add app → chọn app → Apply',
          '⏳ Sau khi cấp quyền, đợi 30 phút → 24 giờ rồi thử lại',
        ],
      };
    } else if (errCode === 400) {
      errorInfo = {
        code: 400,
        title: '⚠️ Lỗi 400 — Bad Request',
        message: 'Package Name không đúng hoặc parameters không hợp lệ.',
        solutions: [
          'Kiểm tra Package Name chính xác (phân biệt chữ hoa/thường)',
          'Mở Google Play Console → chọn app → copy Package Name',
          'Đảm bảo app đã được publish trên Google Play',
        ],
      };
    } else if (errCode === 404) {
      errorInfo = {
        code: 404,
        title: '🔍 Lỗi 404 — Not Found',
        message: 'Không tìm thấy ứng dụng với Package Name đã nhập.',
        solutions: [
          'Kiểm tra lại Package Name có chính xác không',
          'App phải đã được publish hoặc có bản beta/alpha trên Google Play',
          'Thử copy Package Name trực tiếp từ Google Play Console',
        ],
      };
    } else {
      errorInfo = {
        code: errCode,
        title: `❌ Lỗi ${errCode}`,
        message: errMessage,
        solutions: [
          'Kiểm tra kết nối internet',
          'Kiểm tra file Service Account JSON hợp lệ',
          'Thử lại sau vài phút',
          'Nếu vẫn lỗi, tạo lại Service Account key mới',
        ],
      };
    }

    return res.json({ success: false, logs, error: errorInfo });
  } finally {
    // Clean up uploaded file
    if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
      try { fs.unlinkSync(uploadedFilePath); } catch (e) { /* ignore */ }
    }
  }
});

// Auto-open browser on Windows
function openBrowser(url) {
  const { exec } = require('child_process');
  exec(`start ${url}`);
}

app.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║   Google Play Refund Checker - UI da san sang!             ║');
  console.log(`║   Trinh duyet: http://localhost:${PORT}                       ║`);
  console.log('║   Nhan Ctrl+C de dung server                              ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log('');

  // Auto open browser if not running in Electron
  if (!process.env.RUNNING_IN_ELECTRON) {
    openBrowser(`http://localhost:${PORT}`);
  }
});

