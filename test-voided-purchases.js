#!/usr/bin/env node
const { google } = require('googleapis');
const path = require('path');

// ============================================
// CẤU HÌNH - THAY ĐỔI THEO PROJECT CỦA BẠN
// ============================================
const serviceKeyPath = path.join(__dirname, 'service-account.json');
const packageName = process.argv[2] || 'tho.san.sieu.cap';

// Bảng mã voidedReason
const VOIDED_REASONS = {
  0: 'OTHER (Lý do khác)',
  1: 'REMORSE (Đổi ý, hối hận)',
  2: 'NOT_RECEIVED (Không nhận được sản phẩm)',
  3: 'DEFECTIVE (Sản phẩm lỗi)',
  4: 'ACCIDENTAL_PURCHASE (Mua nhầm)',
  5: 'FRAUD (Gian lận)',
  6: 'FRIENDLY_FRAUD (Gian lận từ người quen)',
  7: 'CHARGEBACK (Hoàn tiền qua ngân hàng)',
  8: 'UNACKNOWLEDGED_PURCHASE (Không xác nhận mua hàng)',
};

// Bảng mã voidedSource
const VOIDED_SOURCES = {
  0: 'USER (Người dùng tự hủy)',
  1: 'DEVELOPER (Developer hủy qua API)',
  2: 'GOOGLE (Google tự động hủy)',
};

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║       GOOGLE PLAY ANDROID DEVELOPER API - VOIDED PURCHASES TEST      ║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log('🚀 Bắt đầu test Google Play Android Developer API...\n');

  try {
    // ============================================
    // BƯỚC 1: XÁC THỰC
    // ============================================
    console.log('📝 Bước 1: Đang xác thực với Google...');
    const auth = new google.auth.GoogleAuth({
      keyFile: serviceKeyPath,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });

    const authClient = await auth.getClient();
    console.log('✅ Xác thực thành công!\n');

    // ============================================
    // BƯỚC 2: KHỞI TẠO API CLIENT
    // ============================================
    console.log('📝 Bước 2: Khởi tạo Android Publisher API client...');
    const androidpublisher = google.androidpublisher({
      version: 'v3',
      auth: authClient,
    });
    console.log('✅ API client đã sẵn sàng!\n');

    // ============================================
    // BƯỚC 3: TÍNH TOÁN THỜI GIAN
    // ============================================
    const nowMs = Date.now();
    const startMs = nowMs - 29 * 24 * 60 * 60 * 1000; // 29 ngày trước (giới hạn API: 30 ngày)

    console.log('📝 Bước 3: Chuẩn bị parameters...');
    console.log(`📦 Package Name: ${packageName}`);
    console.log(`⏰ Start Time: ${new Date(startMs).toISOString()} (${startMs})`);
    console.log(`⏰ End Time: ${new Date(nowMs).toISOString()} (${nowMs})`);
    console.log('');

    // ============================================
    // BƯỚC 4: GỌI API VOIDED PURCHASES
    // ============================================
    console.log('📝 Bước 4: Đang gọi API Voided Purchases...');
    console.log('⏳ Đợi response từ Google...\n');

    let allVoidedPurchases = [];
    let nextPageToken = null;
    let pageCount = 0;

    do {
      pageCount++;
      const params = {
        packageName: packageName,
        startTime: String(startMs),
        endTime: String(nowMs),
        maxResults: 1000,
        includeQuantityBasedPartialRefund: true,
        type: 0, // 0 = In-app products
      };

      if (nextPageToken) {
        params.token = nextPageToken;
      }

      console.log(`📄 Đang lấy trang ${pageCount}...`);

      const response = await androidpublisher.purchases.voidedpurchases.list(params);

      const data = response.data;

      if (data.voidedPurchases && data.voidedPurchases.length > 0) {
        allVoidedPurchases = allVoidedPurchases.concat(data.voidedPurchases);
        console.log(`   ✅ Tìm thấy ${data.voidedPurchases.length} giao dịch bị hủy ở trang ${pageCount}`);
      } else {
        console.log(`   ℹ️  Không có giao dịch bị hủy ở trang ${pageCount}`);
      }

      // Kiểm tra phân trang
      nextPageToken = data.tokenPagination?.nextPageToken || null;

      if (nextPageToken) {
        console.log(`   📌 Có trang tiếp theo, tiếp tục lấy dữ liệu...`);
      }
    } while (nextPageToken);

    // ============================================
    // BƯỚC 5: HIỂN THỊ KẾT QUẢ
    // ============================================
    console.log('\n' + '═'.repeat(70));
    console.log('📊 KẾT QUẢ TỔNG HỢP');
    console.log('═'.repeat(70));
    console.log(`📦 Package: ${packageName}`);
    console.log(`📅 Khoảng thời gian: ${new Date(startMs).toLocaleDateString('vi-VN')} → ${new Date(nowMs).toLocaleDateString('vi-VN')}`);
    console.log(`📑 Tổng số trang: ${pageCount}`);
    console.log(`🔢 Tổng số giao dịch bị hủy/refund: ${allVoidedPurchases.length}`);
    console.log('═'.repeat(70));

    if (allVoidedPurchases.length === 0) {
      console.log('\n✅ Không có giao dịch nào bị hủy/refund trong 30 ngày qua.');
      console.log('   Đây là tin tốt! 🎉');
    } else {
      console.log('\n📋 CHI TIẾT CÁC GIAO DỊCH BỊ HỦY/REFUND:');
      console.log('─'.repeat(70));

      allVoidedPurchases.forEach((purchase, index) => {
        const purchaseTime = purchase.purchaseTimeMillis
          ? new Date(parseInt(purchase.purchaseTimeMillis)).toLocaleString('vi-VN')
          : 'N/A';
        const voidedTime = purchase.voidedTimeMillis
          ? new Date(parseInt(purchase.voidedTimeMillis)).toLocaleString('vi-VN')
          : 'N/A';

        console.log(`\n  #${index + 1}`);
        console.log(`  ├─ Order ID     : ${purchase.orderId || 'N/A'}`);
        console.log(`  ├─ Purchase Time: ${purchaseTime}`);
        console.log(`  ├─ Voided Time  : ${voidedTime}`);
        console.log(`  ├─ Reason       : ${VOIDED_REASONS[purchase.voidedReason] || `Unknown (${purchase.voidedReason})`}`);
        console.log(`  ├─ Source       : ${VOIDED_SOURCES[purchase.voidedSource] || `Unknown (${purchase.voidedSource})`}`);
        console.log(`  ├─ Quantity     : ${purchase.voidedQuantity || 1}`);
        console.log(`  └─ Token        : ${purchase.purchaseToken ? purchase.purchaseToken.substring(0, 40) + '...' : 'N/A'}`);
      });

      console.log('\n' + '─'.repeat(70));

      // Thống kê theo lý do
      console.log('\n📊 THỐNG KÊ THEO LÝ DO HỦY:');
      const reasonCount = {};
      allVoidedPurchases.forEach((p) => {
        const reason = VOIDED_REASONS[p.voidedReason] || `Unknown (${p.voidedReason})`;
        reasonCount[reason] = (reasonCount[reason] || 0) + 1;
      });
      Object.entries(reasonCount)
        .sort((a, b) => b[1] - a[1])
        .forEach(([reason, count]) => {
          console.log(`   ${reason}: ${count} giao dịch`);
        });

      // Thống kê theo nguồn
      console.log('\n📊 THỐNG KÊ THEO NGUỒN HỦY:');
      const sourceCount = {};
      allVoidedPurchases.forEach((p) => {
        const source = VOIDED_SOURCES[p.voidedSource] || `Unknown (${p.voidedSource})`;
        sourceCount[source] = (sourceCount[source] || 0) + 1;
      });
      Object.entries(sourceCount)
        .sort((a, b) => b[1] - a[1])
        .forEach(([source, count]) => {
          console.log(`   ${source}: ${count} giao dịch`);
        });
    }

    // ============================================
    // XUẤT FILE JSON
    // ============================================
    if (allVoidedPurchases.length > 0) {
      const fs = require('fs');
      const outputFile = path.join(__dirname, `voided-purchases-${new Date().toISOString().slice(0, 10)}.json`);
      fs.writeFileSync(outputFile, JSON.stringify({
        packageName,
        queryTime: new Date().toISOString(),
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(nowMs).toISOString(),
        totalCount: allVoidedPurchases.length,
        voidedPurchases: allVoidedPurchases,
      }, null, 2), 'utf8');
      console.log(`\n💾 Đã xuất kết quả ra file: ${outputFile}`);
    }

    console.log('\n✅ Test hoàn tất thành công!');

  } catch (error) {
    console.error('\n❌ LỖI XẢY RA:');
    console.error('─'.repeat(70));

    if (error.code === 403) {
      console.error('🔒 Lỗi 403 - Forbidden');
      console.error('   Nguyên nhân có thể:');
      console.error('   1. Service Account chưa được cấp quyền trên Google Play Console');
      console.error('   2. Quyền chưa đồng bộ (đợi 30 phút - 24 giờ)');
      console.error('   3. Package name không đúng');
      console.error('   Giải pháp: Kiểm tra lại quyền trên Play Console và đợi đồng bộ');
    } else if (error.code === 401) {
      console.error('🔑 Lỗi 401 - Unauthorized');
      console.error('   Nguyên nhân: Service Account key không hợp lệ');
      console.error('   Giải pháp: Kiểm tra lại file service-account.json');
    } else if (error.code === 400) {
      console.error('⚠️  Lỗi 400 - Bad Request');
      console.error('   Nguyên nhân: Package name sai hoặc parameters không hợp lệ');
      console.error('   Giải pháp: Kiểm tra packageName chính xác trên Play Console');
    } else if (error.code === 404) {
      console.error('🔍 Lỗi 404 - Not Found');
      console.error('   Nguyên nhân: Package name không tồn tại trên Google Play');
      console.error(`   Package hiện tại: ${packageName}`);
      console.error('   Giải pháp: Kiểm tra lại package name trên Play Console');
    } else {
      console.error(`   Error Code: ${error.code || 'N/A'}`);
      console.error(`   Message: ${error.message}`);
    }

    if (error.response?.data) {
      console.error('\n📝 Chi tiết lỗi từ Google:');
      console.error(JSON.stringify(error.response.data, null, 2));
    }

    process.exit(1);
  }
}

main();
