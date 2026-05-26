# Google Play Voided Purchases Checker (Desktop Tool)

Một ứng dụng desktop gọn nhẹ, trực quan viết bằng **Python (CustomTkinter)** giúp các nhà phát triển game/ứng dụng nhanh chóng kiểm tra và thống kê các giao dịch bị hủy hoặc hoàn tiền (refund) trên Google Play Store trong vòng 29 ngày gần nhất.

---

## ✨ Tính năng nổi bật

* **Giao diện hiện đại (Google Play Theme)**: Dark-mode tối giản thiết kế theo phong cách Google Play Console.
* **Bố cục TabView thông minh**: Tách biệt rõ ràng giữa danh sách thẻ giao dịch và console nhật ký chi tiết.
* **Thời gian quét linh hoạt**: Hỗ trợ quét 7 ngày, 14 ngày, 29 ngày (Tối đa từ Google API) hoặc tự nhập số ngày mong muốn.
* **Dashboard thống kê**: Hiển thị tổng số giao dịch, lý do hủy phổ biến nhất và nguồn hủy chủ yếu.
* **Xuất dữ liệu JSON**: Lưu trữ bản ghi các giao dịch bị hủy phục vụ cho việc đối soát dữ liệu.
* **Chẩn đoán lỗi tự động**: Cung cấp hướng dẫn chi tiết bằng tiếng Việt ngay trên ứng dụng khi gặp lỗi API từ Google (Lỗi 401, 403, 400, 404).

---

## 📁 Cấu trúc thư mục dự án

```text
tools_check_refund_google_play/
├── GooglePlayRefundChecker.exe    # File chạy chính (.exe độc lập ~30MB)
├── build-python-exe.bat           # Script tự động đóng gói ứng dụng
├── README.md                      # Hướng dẫn sử dụng này
└── ui/
    ├── main.py                    # Mã nguồn chính của giao diện & logic API
    ├── GooglePlayRefundChecker.spec # File cấu hình đóng gói PyInstaller
    ├── requirements.txt           # Danh sách thư viện Python cần thiết
    └── venv/                      # Môi trường ảo Python (được tạo tự động)
```

---

## 🛠️ Hướng dẫn cài đặt & Chạy từ mã nguồn

### 1. Yêu cầu hệ thống
* Đã cài đặt **Python 3.10+** trên Windows.

### 2. Cài đặt thư viện & Khởi chạy
Mở Terminal tại thư mục dự án và thực hiện các lệnh sau:
```bash
# Di chuyển vào thư mục ui
cd ui

# Tạo môi trường ảo Python
python -m venv venv

# Kích hoạt môi trường ảo (Windows CMD)
venv\Scripts\activate

# Cài đặt các thư viện cần thiết
pip install -r requirements.txt

# Khởi chạy ứng dụng
python main.py
```

### 3. Đóng gói thành file `.exe` chạy độc lập
Nếu bạn muốn tự đóng gói lại ứng dụng sau khi thay đổi mã nguồn:
1. Đảm bảo đã đóng ứng dụng `GooglePlayRefundChecker.exe` đang chạy.
2. Double-click vào file **`build-python-exe.bat`** tại thư mục gốc của dự án.
3. Tiến trình sẽ tự động thiết lập và biên dịch file `.exe` mới đè lên thư mục gốc.

---

## 🔑 Hướng dẫn lấy File Service Account & Cấp quyền trên Google Play Console

Để ứng dụng có thể kết nối được với Google Play Store API, bạn cần tạo khóa Service Account và cấp quyền:

### Bước 1: Tạo khóa Service Account (JSON)
1. Truy cập **Google Cloud Console** ➔ chọn dự án liên kết với Google Play Console của bạn.
2. Vào mục **IAM & Admin** ➔ **Service Accounts**.
3. Tạo mới một Service Account (hoặc chọn tài khoản có sẵn).
4. Chọn Service Account vừa tạo ➔ Nhấp vào tab **KEYS** ➔ Chọn **ADD KEY** ➔ **Create new key** ➔ Chọn định dạng **JSON** ➔ Tải file xuống máy tính.

### Bước 2: Cấp quyền trên Google Play Console
> [!IMPORTANT]
> Đây là bước quan trọng nhất để tránh lỗi **401 (Insufficient Permissions)**.
1. Truy cập **Google Play Console** ➔ Vào mục **Users and permissions**.
2. Nhấn **Invite new users** ➔ Nhập địa chỉ email của Service Account bạn vừa tạo ở Bước 1.
3. Trong phần **Account permissions**, bắt buộc tích chọn 2 quyền sau:
   * **View financial data, orders, and cancellation survey responses** (Xem dữ liệu tài chính, đơn hàng và phản hồi khảo sát hủy).
   * **Manage orders and subscriptions** (Quản lý đơn hàng và đăng ký thuê bao).
4. Trong phần **App permissions** ➔ Chọn **Add app** ➔ Tích chọn ứng dụng của bạn ➔ Nhấn **Apply**.
5. Nhấn **Save changes** để lưu lại.

> [!NOTE]
> Sau khi phân quyền thành công, Google API cần **từ 30 phút đến 24 giờ** để đồng bộ khóa. Trong thời gian này, ứng dụng có thể vẫn báo lỗi 401. Bạn hãy kiên nhẫn thử lại sau mốc thời gian này nhé.
