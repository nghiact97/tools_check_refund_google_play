import customtkinter as ctk
import tkinter as tk
from tkinter import filedialog, messagebox
import os
import sys
import json
import time
import threading
from datetime import datetime
from google.oauth2 import service_account
from googleapiclient.discovery import build

# ==========================================
# CONSTANTS & CONFIGURATIONS (Google Play Brand colors)
# ==========================================
ctk.set_appearance_mode("dark")

# Google Play Console Dark Theme Palette
BG_COLOR = "#131924"          # Deep Google Play dark blue background
CARD_BG = "#222c3c"           # Google Play Console dark card background
CARD_BORDER = "#2d3d52"       # Slate border
INPUT_BG = "#0b1017"          # Google Play dark input background
TEXT_MAIN = "#f8fafc"         # White-slate
TEXT_MUTED = "#9aa0a6"        # Google Console gray text

# Google Brand Colors
COLOR_GOOGLE_BLUE = "#1a73e8"      # Google Blue
COLOR_GOOGLE_LIGHT_BLUE = "#8ab4f8" # Google Console Accent Blue
COLOR_PLAY_GREEN = "#01875f"       # Google Play Green
COLOR_PLAY_LIGHT_GREEN = "#00e676"  # Google Play light accent green
COLOR_GOOGLE_RED = "#d93025"       # Google Red
COLOR_GOOGLE_LIGHT_RED = "#f28b82"  # Google light red
COLOR_GOOGLE_YELLOW = "#fbbf24"    # Amber
COLOR_GOOGLE_LIGHT_YELLOW = "#fde293"# Google light yellow

# Determine Base Directory
if getattr(sys, 'frozen', False):
    BASE_DIR = os.path.dirname(sys.executable)
else:
    BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CONFIG_PATH = os.path.join(BASE_DIR, "config.json")

# Voided Purchase Maps (Vietnamese)
VOIDED_REASONS = {
    0: {"code": "OTHER", "label": "Lý do khác", "color": "#64748b"},
    1: {"code": "REMORSE", "label": "Đổi ý, hối hận", "color": "#d97706"},
    2: {"code": "NOT_RECEIVED", "label": "Không nhận được sản phẩm", "color": COLOR_GOOGLE_RED},
    3: {"code": "DEFECTIVE", "label": "Sản phẩm lỗi", "color": "#ea580c"},
    4: {"code": "ACCIDENTAL_PURCHASE", "label": "Mua nhầm", "color": "#7c3aed"},
    5: {"code": "FRAUD", "label": "Gian lận", "color": "#b91c1c"},
    6: {"code": "FRIENDLY_FRAUD", "label": "Gian lận người quen", "color": "#9f1239"},
    7: {"code": "CHARGEBACK", "label": "Hoàn tiền ngân hàng", "color": "#2563eb"},
    8: {"code": "UNACKNOWLEDGED_PURCHASE", "label": "Không xác nhận mua", "color": "#4f46e5"},
}

VOIDED_SOURCES = {
    0: {"code": "USER", "label": "Người dùng tự hủy"},
    1: {"code": "DEVELOPER", "label": "Developer hủy qua API"},
    2: {"code": "GOOGLE", "label": "Google tự động hủy"},
}

# ==========================================
# MAIN APPLICATION CLASS
# ==========================================
class RefundCheckerApp(ctk.CTk):
    def __init__(self):
        super().__init__()

        self.title("Google Play Voided Purchases Checker")
        
        # Center the window on the screen upon startup
        self.center_window(1150, 830)
        self.minsize(1050, 750)
        self.configure(fg_color=BG_COLOR)

        # Main layout weights
        self.grid_columnconfigure(0, weight=1)
        self.grid_rowconfigure(2, weight=1)  # Tabview in Row 2 takes all remaining space

        # State Variables
        self.package_name_var = tk.StringVar()
        self.service_account_path_var = tk.StringVar()
        self.range_option_var = tk.StringVar(value="29 ngày gần nhất (Tối đa)")
        self.custom_days_var = tk.StringVar(value="29")
        self.is_running = False
        self.last_results = None

        # Build GUI
        self.create_widgets()
        self.load_config()

    def center_window(self, width, height):
        self.update_idletasks()
        screen_width = self.winfo_screenwidth()
        screen_height = self.winfo_screenheight()
        
        x = (screen_width - width) // 2
        y = (screen_height - height) // 2
        
        self.geometry(f"{width}x{height}+{x}+{y}")

    def create_widgets(self):
        # ------------------------------------------
        # 1. Configuration Frame (Row 0)
        # ------------------------------------------
        config_frame = ctk.CTkFrame(self, fg_color=CARD_BG, border_color=CARD_BORDER, border_width=1, corner_radius=12)
        config_frame.grid(row=0, column=0, padx=20, pady=(20, 10), sticky="ew")
        config_frame.grid_columnconfigure(1, weight=1)

        # Header Title
        title_lbl = ctk.CTkLabel(
            config_frame, 
            text="🔑  CẤU HÌNH KẾT NỐI GOOGLE PLAY CONSOLE", 
            font=("Arial", 12, "bold"), 
            text_color=COLOR_GOOGLE_LIGHT_BLUE
        )
        title_lbl.grid(row=0, column=0, columnspan=4, padx=15, pady=(15, 10), sticky="w")

        # Package Name Row
        pkg_lbl = ctk.CTkLabel(config_frame, text="Package Name:", font=("Arial", 11, "bold"), text_color=TEXT_MAIN)
        pkg_lbl.grid(row=1, column=0, padx=(20, 10), pady=6, sticky="w")
        
        self.pkg_entry = ctk.CTkEntry(
            config_frame, 
            textvariable=self.package_name_var, 
            placeholder_text="Ví dụ: com.example.app hoặc vn.company.game",
            fg_color=INPUT_BG,
            border_color=CARD_BORDER,
            text_color=TEXT_MAIN,
            height=32
        )
        self.pkg_entry.grid(row=1, column=1, columnspan=3, padx=(0, 20), pady=6, sticky="ew")

        # Service Account Row
        sa_lbl = ctk.CTkLabel(config_frame, text="Service Account:", font=("Arial", 11, "bold"), text_color=TEXT_MAIN)
        sa_lbl.grid(row=2, column=0, padx=(20, 10), pady=6, sticky="w")

        self.sa_entry = ctk.CTkEntry(
            config_frame, 
            textvariable=self.service_account_path_var, 
            placeholder_text="Đường dẫn tới file service-account.json trên máy tính",
            fg_color=INPUT_BG,
            border_color=CARD_BORDER,
            text_color=TEXT_MAIN,
            height=32
        )
        self.sa_entry.grid(row=2, column=1, columnspan=2, padx=(0, 10), pady=6, sticky="ew")

        self.browse_btn = ctk.CTkButton(
            config_frame, 
            text="Chọn File JSON", 
            width=120, 
            height=32,
            command=self.browse_service_account,
            fg_color=COLOR_GOOGLE_BLUE,
            hover_color="#1557b0",
            font=("Arial", 11, "bold")
        )
        self.browse_btn.grid(row=2, column=3, padx=(0, 20), pady=6)

        # Time Range Row
        time_lbl = ctk.CTkLabel(config_frame, text="Thời gian quét:", font=("Arial", 11, "bold"), text_color=TEXT_MAIN)
        time_lbl.grid(row=3, column=0, padx=(20, 10), pady=(6, 18), sticky="w")

        time_subframe = ctk.CTkFrame(config_frame, fg_color="transparent")
        time_subframe.grid(row=3, column=1, columnspan=3, padx=(0, 20), pady=(6, 18), sticky="w")

        self.range_option = ctk.CTkOptionMenu(
            time_subframe, 
            values=["7 ngày gần nhất", "14 ngày gần nhất", "29 ngày gần nhất (Tối đa)", "Tự nhập số ngày (tối đa 29)..."],
            variable=self.range_option_var,
            command=self.on_range_change,
            fg_color=INPUT_BG,
            button_color=CARD_BG,
            button_hover_color=CARD_BORDER,
            dropdown_fg_color=CARD_BG,
            dropdown_text_color=TEXT_MAIN,
            dropdown_hover_color=CARD_BORDER,
            text_color=TEXT_MAIN,
            width=240,
            height=32
        )
        self.range_option.pack(side="left", padx=(0, 15))

        self.custom_days_label = ctk.CTkLabel(time_subframe, text="Số ngày quét (1-29):", font=("Arial", 11), text_color=TEXT_MUTED)
        self.custom_days_entry = ctk.CTkEntry(
            time_subframe, 
            textvariable=self.custom_days_var, 
            width=80, 
            height=32,
            placeholder_text="Số ngày",
            fg_color=INPUT_BG,
            border_color=CARD_BORDER,
            text_color=TEXT_MAIN
        )

        # ------------------------------------------
        # 2. Operations & Dashboard (Row 1)
        # ------------------------------------------
        ops_frame = ctk.CTkFrame(self, fg_color="transparent")
        ops_frame.grid(row=1, column=0, padx=20, pady=5, sticky="ew")
        ops_frame.grid_columnconfigure((0, 1, 2), weight=1)

        # Buttons Subframe
        btns_subframe = ctk.CTkFrame(ops_frame, fg_color="transparent")
        btns_subframe.grid(row=0, column=0, columnspan=3, pady=(0, 10), sticky="ew")
        btns_subframe.grid_columnconfigure((0, 1), weight=1)

        # Button 1: Check Refund (Google Play Green brand color)
        self.check_btn = ctk.CTkButton(
            btns_subframe, 
            text="🚀  BẮT ĐẦU KIỂM TRA REFUND", 
            height=48, 
            font=("Arial", 13, "bold"), 
            command=self.start_check_thread,
            fg_color=COLOR_PLAY_GREEN,
            hover_color="#006f4e",
            corner_radius=8
        )
        self.check_btn.grid(row=0, column=0, padx=(0, 8), pady=5, sticky="ew")

        # Button 2: Export JSON (Google Blue brand color)
        self.export_btn = ctk.CTkButton(
            btns_subframe, 
            text="📥  XUẤT BẢN GHI KẾT QUẢ (JSON)", 
            height=48, 
            font=("Arial", 13, "bold"), 
            fg_color=COLOR_GOOGLE_BLUE, 
            hover_color="#1557b0", 
            state="disabled", 
            command=self.export_json,
            corner_radius=8
        )
        self.export_btn.grid(row=0, column=1, padx=(8, 0), pady=5, sticky="ew")

        # Stats Cards (Dashboard Style)
        # Stat Card 1: Total Refund
        self.stat_count = ctk.CTkFrame(ops_frame, fg_color=CARD_BG, border_color=CARD_BORDER, border_width=1, corner_radius=12, height=95)
        self.stat_count.grid(row=1, column=0, padx=(0, 8), pady=5, sticky="nsew")
        self.stat_count.grid_propagate(False)
        ctk.CTkLabel(self.stat_count, text="Tổng Số Giao Dịch Hủy", font=("Arial", 11, "bold"), text_color=TEXT_MUTED).pack(pady=(15, 2))
        self.lbl_total_refund = ctk.CTkLabel(self.stat_count, text="-", font=("Arial", 28, "bold"), text_color=COLOR_GOOGLE_LIGHT_BLUE)
        self.lbl_total_refund.pack()

        # Stat Card 2: Top Reason
        self.stat_reason = ctk.CTkFrame(ops_frame, fg_color=CARD_BG, border_color=CARD_BORDER, border_width=1, corner_radius=12, height=95)
        self.stat_reason.grid(row=1, column=1, padx=4, pady=5, sticky="nsew")
        self.stat_reason.grid_propagate(False)
        ctk.CTkLabel(self.stat_reason, text="Lý Do Hủy Phổ Biến Nhất", font=("Arial", 11, "bold"), text_color=TEXT_MUTED).pack(pady=(15, 2))
        self.lbl_top_reason = ctk.CTkLabel(self.stat_reason, text="-", font=("Arial", 13, "bold"), text_color=TEXT_MUTED, wraplength=280)
        self.lbl_top_reason.pack(padx=10)

        # Stat Card 3: Top Source
        self.stat_source = ctk.CTkFrame(ops_frame, fg_color=CARD_BG, border_color=CARD_BORDER, border_width=1, corner_radius=12, height=95)
        self.stat_source.grid(row=1, column=2, padx=(8, 0), pady=5, sticky="nsew")
        self.stat_source.grid_propagate(False)
        ctk.CTkLabel(self.stat_source, text="Nguồn Hủy Chủ Yếu", font=("Arial", 11, "bold"), text_color=TEXT_MUTED).pack(pady=(15, 2))
        self.lbl_top_source = ctk.CTkLabel(self.stat_source, text="-", font=("Arial", 13, "bold"), text_color=TEXT_MUTED, wraplength=280)
        self.lbl_top_source.pack(padx=10)

        # ------------------------------------------
        # 3. TabView Container (Row 2) - Expands
        # ------------------------------------------
        self.tabview = ctk.CTkTabview(
            self, 
            fg_color=CARD_BG,
            border_color=CARD_BORDER,
            border_width=1,
            corner_radius=12,
            segmented_button_fg_color=INPUT_BG,
            segmented_button_selected_color=COLOR_GOOGLE_BLUE,
            segmented_button_selected_hover_color="#1557b0",
            segmented_button_unselected_color=INPUT_BG,
            segmented_button_unselected_hover_color=CARD_BORDER,
            text_color=TEXT_MAIN
        )
        self.tabview.grid(row=2, column=0, padx=20, pady=(15, 20), sticky="nsew")

        # Configure Tab Headers
        self.tabview.add("Danh sách giao dịch bị hủy")
        self.tabview.add("Nhật ký & Chẩn đoán lỗi")

        # Get Tab Frames
        tab_list = self.tabview.tab("Danh sách giao dịch bị hủy")
        tab_logs = self.tabview.tab("Nhật ký & Chẩn đoán lỗi")

        # Configure grids inside Tabs
        tab_list.grid_columnconfigure(0, weight=1)
        tab_list.grid_rowconfigure(0, weight=1)
        tab_logs.grid_columnconfigure(0, weight=1)
        tab_logs.grid_rowconfigure(0, weight=1)

        # ➔ Tab 1: Scrollable Transaction List Frame
        self.scroll_frame = ctk.CTkScrollableFrame(tab_list, fg_color="transparent", label_text="")
        self.scroll_frame.grid(row=0, column=0, sticky="nsew", padx=10, pady=10)
        
        self.empty_lbl = ctk.CTkLabel(self.scroll_frame, text="Chưa có dữ liệu. Nhấn 'Bắt Đầu Kiểm Tra' để chạy chẩn đoán.", font=("Arial", 12, "italic"), text_color=TEXT_MUTED)
        self.empty_lbl.pack(pady=100)

        # ➔ Tab 2: Terminal Console Log Box
        self.log_textbox = ctk.CTkTextbox(
            tab_logs, 
            fg_color=INPUT_BG, 
            text_color="#38bdf8", 
            font=("Consolas", 11), 
            border_color=CARD_BORDER, 
            border_width=1
        )
        self.log_textbox.grid(row=0, column=0, sticky="nsew", padx=10, pady=10)
        self.log_textbox.insert("0.0", "[HỆ THỐNG] Đang chờ cấu hình...\n")
        self.log_textbox.configure(state="disabled")

    # Show/Hide custom days configurations
    def on_range_change(self, selected_value):
        if selected_value.startswith("Tự nhập"):
            self.custom_days_label.pack(side="left", padx=(10, 5))
            self.custom_days_entry.pack(side="left")
        else:
            self.custom_days_label.pack_forget()
            self.custom_days_entry.pack_forget()

    # Load / Save configurations
    def load_config(self):
        if os.path.exists(CONFIG_PATH):
            try:
                with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                    cfg = json.load(f)
                    self.package_name_var.set(cfg.get("packageName", ""))
                    self.service_account_path_var.set(cfg.get("serviceAccountPath", ""))
                    saved_range = cfg.get("rangeOption", "29 ngày gần nhất (Tối đa)")
                    self.range_option_var.set(saved_range)
                    self.custom_days_var.set(cfg.get("customDays", "29"))
                    self.on_range_change(saved_range)
            except Exception as e:
                self.log_error(f"Lỗi đọc config.json: {str(e)}")

    def save_config(self):
        try:
            cfg = {
                "packageName": self.package_name_var.get().strip(),
                "serviceAccountPath": self.service_account_path_var.get().strip(),
                "rangeOption": self.range_option_var.get(),
                "customDays": self.custom_days_var.get().strip()
            }
            with open(CONFIG_PATH, "w", encoding="utf-8") as f:
                json.dump(cfg, f, ensure_ascii=False, indent=2)
        except Exception as e:
            self.log_error(f"Lưu config.json thất bại: {str(e)}")

    def browse_service_account(self):
        file_path = filedialog.askopenfilename(filetypes=[("JSON files", "*.json")])
        if file_path:
            self.service_account_path_var.set(file_path)
            self.save_config()
            self.log_info(f"Đã nạp file Service Account: {os.path.basename(file_path)}")

    # Thread-Safe Logging Helpers
    def log_info(self, message):
        self.after(0, self._write_log, "INFO", message)

    def log_success(self, message):
        self.after(0, self._write_log, "SUCCESS", message)

    def log_error(self, message):
        self.after(0, self._write_log, "ERROR", message)

    def _write_log(self, level, message):
        timestamp = datetime.now().strftime("%H:%M:%S")
        prefix = {
            "INFO": "[INFO]   ",
            "SUCCESS": "[SUCCESS]",
            "ERROR": "[ERROR]  "
        }.get(level, "[LOG]    ")
        
        self.log_textbox.configure(state="normal")
        self.log_textbox.insert(tk.END, f"[{timestamp}] {prefix} {message}\n")
        self.log_textbox.see(tk.END)
        self.log_textbox.configure(state="disabled")

    def clear_log(self):
        self.log_textbox.configure(state="normal")
        self.log_textbox.delete("1.0", tk.END)
        self.log_textbox.configure(state="disabled")

    # Start API call thread safely
    def start_check_thread(self):
        if self.is_running:
            return
        
        pkg_name = self.package_name_var.get().strip()
        sa_path = self.service_account_path_var.get().strip()

        if not pkg_name:
            messagebox.showerror("Thiếu thông tin", "Vui lòng điền Package Name!")
            return
        if not sa_path:
            messagebox.showerror("Thiếu thông tin", "Vui lòng chọn đường dẫn tới file Service Account JSON!")
            return
        if not os.path.exists(sa_path):
            messagebox.showerror("Lỗi tệp tin", "Không tìm thấy file Service Account JSON ở đường dẫn đã chọn!")
            return

        # Days validation (Max 29)
        selected_range = self.range_option_var.get()
        if selected_range == "7 ngày gần nhất":
            total_days = 7
        elif selected_range == "14 ngày gần nhất":
            total_days = 14
        elif selected_range == "29 ngày gần nhất (Tối đa)":
            total_days = 29
        else: # Custom days selection
            try:
                total_days = int(self.custom_days_var.get().strip())
                if total_days <= 0 or total_days > 29:
                    raise ValueError
            except ValueError:
                messagebox.showerror("Thông số lỗi", "Số ngày quét tự nhập phải nằm trong khoảng từ 1 đến 29 ngày!")
                return

        self.save_config()
        self.is_running = True
        self.check_btn.configure(state="disabled", text="⏳  Đang kết nối API Google...")
        self.export_btn.configure(state="disabled")
        self.clear_log()
        
        # Switch to Logs Tab so user can see step-by-step progress
        self.tabview.set("Nhật ký & Chẩn đoán lỗi")
        
        # Clear transaction scroll list
        for child in self.scroll_frame.winfo_children():
            child.destroy()
        
        # Run background thread
        threading.Thread(target=self.check_refund_task, args=(pkg_name, sa_path, total_days), daemon=True).start()

    # Worker Thread API Method
    def check_refund_task(self, package_name, sa_path, total_days):
        try:
            self.log_info("Đọc cấu trúc file Service Account...")
            with open(sa_path, "r", encoding="utf-8") as f:
                sa_data = json.load(f)
            
            if "client_email" not in sa_data or "private_key" not in sa_data:
                self.log_error("Dữ liệu Service Account thiếu các trường cốt lõi (client_email, private_key).")
                self.after(0, self.show_error_instruction, "INVALID_SA", "Service Account không hợp lệ")
                return

            self.log_info(f"Service Account: {sa_data['client_email']}")
            self.log_info(f"Package Name: {package_name}")
            self.log_info("Đang xác thực bảo mật với Google APIs...")
            
            # Auth configuration
            credentials = service_account.Credentials.from_service_account_file(
                sa_path,
                scopes=['https://www.googleapis.com/auth/androidpublisher']
            )
            
            service = build('androidpublisher', 'v3', credentials=credentials)
            self.log_success("Xác thực API thành công!")
            
            now_ms = int(time.time() * 1000)
            start_ms = now_ms - total_days * 24 * 60 * 60 * 1000
            
            dt_start = datetime.fromtimestamp(start_ms/1000).strftime("%d/%m/%Y %H:%M")
            dt_now = datetime.fromtimestamp(now_ms/1000).strftime("%d/%m/%Y %H:%M")
            
            self.log_info(f"Thời gian quét: {total_days} ngày. ({dt_start} ➔ {dt_now})")
            
            all_voided = []
            next_page_token = None
            page_count = 0
            
            while True:
                page_count += 1
                self.log_info(f"Đang gọi API Voided Purchases - Trang {page_count}...")
                
                request = service.purchases().voidedpurchases().list(
                    packageName=package_name,
                    startTime=str(start_ms),
                    endTime=str(now_ms),
                    maxResults=1000,
                    includeQuantityBasedPartialRefund=True
                )
                
                if next_page_token:
                    request = service.purchases().voidedpurchases().list_next(request, {"token": next_page_token})
                
                response = request.execute()
                voided_list = response.get("voidedPurchases", [])
                
                if voided_list:
                    all_voided.extend(voided_list)
                    self.log_success(f"Trang {page_count}: Tải thành công {len(voided_list)} giao dịch")
                else:
                    self.log_info(f"Trang {page_count}: Không phát hiện giao dịch bị hủy nào")
                
                next_page_token = response.get("tokenPagination", {}).get("nextPageToken", None)
                if not next_page_token:
                    break

            self.log_success(f"Hoàn tất quét! Tổng cộng {len(all_voided)} giao dịch bị hủy.")
            
            # Sort descending chronologically
            all_voided.sort(key=lambda x: int(x.get("voidedTimeMillis", 0)), reverse=True)
            self.after(0, self.display_results, all_voided, package_name)

        except Exception as e:
            self.log_error("Gặp lỗi nghiêm trọng trong quá trình kết nối API.")
            err_msg = str(e)
            
            # Handle standard HTTP status codes
            err_code = "UNKNOWN"
            if "401" in err_msg or "insufficient" in err_msg.lower():
                err_code = "401"
            elif "403" in err_msg or "forbidden" in err_msg.lower():
                err_code = "403"
            elif "400" in err_msg or "invalid" in err_msg.lower():
                err_code = "400"
            elif "404" in err_msg or "not found" in err_msg.lower():
                err_code = "404"
            
            self.log_error(f"Mã Lỗi: {err_code} | Chi tiết phản hồi: {err_msg}")
            self.after(0, self.show_error_instruction, err_code, err_msg)
            
        finally:
            self.after(0, self.reset_running_state)

    def reset_running_state(self):
        self.is_running = False
        self.check_btn.configure(state="normal", text="🚀  BẮT ĐẦU KIỂM TRA REFUND")

    # Render results dynamically in UI
    def display_results(self, voided_list, package_name):
        self.last_results = {
            "packageName": package_name,
            "totalCount": len(voided_list),
            "checkedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "purchases": voided_list
        }
        self.export_btn.configure(state="normal")

        # Automatically switch back to Transactions list so user sees results
        self.tabview.set("Danh sách giao dịch bị hủy")

        # 1. Update stats dashboard cards
        self.lbl_total_refund.configure(text=str(len(voided_list)))

        # Process statistics
        reason_counts = {}
        source_counts = {}
        for p in voided_list:
            r_code = p.get("voidedReason", 0)
            s_code = p.get("voidedSource", 0)
            
            reason_counts[r_code] = reason_counts.get(r_code, 0) + 1
            source_counts[s_code] = source_counts.get(s_code, 0) + 1

        # Render Stat 2 (Top Reason)
        if reason_counts:
            top_r_code = max(reason_counts, key=reason_counts.get)
            top_r_label = VOIDED_REASONS.get(top_r_code, {}).get("label", f"Lý do {top_r_code}")
            self.lbl_top_reason.configure(text=f"{top_r_label} ({reason_counts[top_r_code]})", text_color=COLOR_GOOGLE_LIGHT_RED)
        else:
            self.lbl_top_reason.configure(text="Không có", text_color=TEXT_MUTED)

        # Render Stat 3 (Top Source)
        if source_counts:
            top_s_code = max(source_counts, key=source_counts.get)
            top_s_label = VOIDED_SOURCES.get(top_s_code, {}).get("label", f"Nguồn {top_s_code}")
            self.lbl_top_source.configure(text=f"{top_s_label} ({source_counts[top_s_code]})", text_color=COLOR_GOOGLE_LIGHT_YELLOW)
        else:
            self.lbl_top_source.configure(text="Không có", text_color=TEXT_MUTED)

        # 2. Render Cards in Scrollable List
        if not voided_list:
            lbl_success = ctk.CTkLabel(
                self.scroll_frame, 
                text="✔  Tuyệt vời! Không phát hiện giao dịch refund nào trong khoảng thời gian đã chọn.", 
                font=("Arial", 13, "bold"), 
                text_color=COLOR_PLAY_LIGHT_GREEN
            )
            lbl_success.pack(pady=100)
            return

        for item in voided_list:
            order_id = item.get("orderId", "N/A")
            
            # Format times
            p_time_ms = int(item.get("purchaseTimeMillis", 0))
            v_time_ms = int(item.get("voidedTimeMillis", 0))
            p_time = datetime.fromtimestamp(p_time_ms / 1000).strftime("%d/%m/%Y %H:%M") if p_time_ms else "N/A"
            v_time = datetime.fromtimestamp(v_time_ms / 1000).strftime("%d/%m/%Y %H:%M") if v_time_ms else "N/A"

            # Reason info and color
            reason_id = item.get("voidedReason", 0)
            reason_info = VOIDED_REASONS.get(reason_id, {"code": "UNKNOWN", "label": f"Lý do {reason_id}", "color": "#64748b"})
            
            # Source label
            source_id = item.get("voidedSource", 0)
            source_label = VOIDED_SOURCES.get(source_id, {}).get("label", f"Khác ({source_id})")

            # Row Card Container (Dark slate background with thin border)
            row_frame = ctk.CTkFrame(self.scroll_frame, fg_color="#334155", border_color=CARD_BORDER, border_width=1, corner_radius=8)
            row_frame.pack(fill="x", padx=10, pady=5)
            row_frame.grid_columnconfigure(0, weight=2)
            row_frame.grid_columnconfigure(1, weight=1)
            row_frame.grid_columnconfigure(2, weight=1)

            # Col 1: Order Details
            order_subframe = ctk.CTkFrame(row_frame, fg_color="transparent")
            order_subframe.grid(row=0, column=0, padx=15, pady=10, sticky="w")
            
            lbl_order = ctk.CTkLabel(order_subframe, text=f"Order: {order_id}", font=("Arial", 12, "bold"), text_color=TEXT_MAIN)
            lbl_order.pack(anchor="w")
            
            lbl_times = ctk.CTkLabel(order_subframe, text=f"Mua: {p_time}  |  Hủy: {v_time}", font=("Arial", 10), text_color="#cbd5e1")
            lbl_times.pack(anchor="w")

            # Col 2: Reason Badge
            lbl_reason = ctk.CTkLabel(
                row_frame, 
                text=reason_info["label"], 
                font=("Arial", 10, "bold"),
                fg_color=reason_info["color"],
                text_color="#ffffff",
                corner_radius=6,
                padx=12,
                pady=4
            )
            lbl_reason.grid(row=0, column=1, padx=15, pady=10, sticky="center")

            # Col 3: Source and Quantity
            src_subframe = ctk.CTkFrame(row_frame, fg_color="transparent")
            src_subframe.grid(row=0, column=2, padx=15, pady=10, sticky="e")
            
            lbl_src = ctk.CTkLabel(src_subframe, text=source_label, font=("Arial", 11, "bold"), text_color="#f1f5f9")
            lbl_src.pack(anchor="e")
            
            qty = item.get("voidedQuantity", 1)
            lbl_qty = ctk.CTkLabel(src_subframe, text=f"Số lượng: {qty}", font=("Arial", 10), text_color="#cbd5e1")
            lbl_qty.pack(anchor="e")

    # Render interactive diagnostic error block
    def show_error_instruction(self, err_code, full_message):
        self.lbl_total_refund.configure(text="LỖI")
        self.lbl_top_reason.configure(text=f"Mã lỗi: {err_code}", text_color=COLOR_GOOGLE_LIGHT_RED)
        self.lbl_top_source.configure(text="Truy vấn thất bại", text_color=COLOR_GOOGLE_LIGHT_YELLOW)

        # Switch back to transaction tab to display diagnostic guide
        self.tabview.set("Danh sách giao dịch bị hủy")

        # Clear scrollable frame
        for child in self.scroll_frame.winfo_children():
            child.destroy()

        err_box = ctk.CTkFrame(self.scroll_frame, border_width=1, border_color=COLOR_GOOGLE_LIGHT_RED, fg_color=CARD_BG, corner_radius=10)
        err_box.pack(fill="x", padx=15, pady=20)
        
        lbl_err_title = ctk.CTkLabel(err_box, text=f"🚨  CHẨN ĐOÁN LỖI: Lỗi {err_code}", font=("Arial", 13, "bold"), text_color=COLOR_GOOGLE_LIGHT_RED)
        lbl_err_title.pack(anchor="w", padx=20, pady=(15, 6))

        solutions = []
        message_desc = ""

        if err_code == "401" or "insufficient" in full_message.lower():
            message_desc = "Service Account chưa được cấp đủ quyền quản lý đơn hàng trên Google Play Console."
            solutions = [
                "1. Truy cập: Google Play Console ➔ Users and permissions.",
                "2. Tìm đến địa chỉ email Service Account của bạn.",
                "3. Kiểm tra mục 'Account permissions':\n   - Tích chọn 'View financial data, orders, and cancellation survey responses' (Xem dữ liệu tài chính).\n   - Tích chọn 'Manage orders and subscriptions' (Quản lý đơn hàng).",
                "4. Kiểm tra mục 'App permissions':\n   - Nhấn 'Add app' ➔ Chọn ứng dụng của bạn ➔ Nhấn Apply.",
                "⏳ Lưu ý: Sau khi cấp quyền, Google cần 30 phút tới 24 giờ để đồng bộ khóa API. Vui lòng thử lại sau mốc thời gian này."
            ]
        elif err_code == "403":
            message_desc = "Không được phép truy cập. Service Account chưa được liên kết hoặc chưa được cấp quyền cho app này."
            solutions = [
                "1. Đảm bảo Service Account đã được mời vào Google Play Console.",
                "2. Đảm bảo Package Name nhập chính xác (phân biệt HOA/thường).",
                "3. Trong cài đặt API của Google Cloud Console, Android Publisher API phải được Bật (Enabled)."
            ]
        elif err_code == "400":
            message_desc = "Yêu cầu không hợp lệ (Bad Request). Thông thường do sai lệch Package Name hoặc truy cập quá giới hạn 30 ngày."
            solutions = [
                "1. Đảm bảo khoảng thời gian quét nằm trong phạm vi 29 ngày gần nhất.",
                "2. Kiểm tra lại Package Name có đúng dạng: com.company.game hoặc vn.company.app hay không (phân biệt HOA/thường)."
            ]
        elif err_code == "404":
            message_desc = "Không tìm thấy ứng dụng (Not Found) trên Google Play."
            solutions = [
                "1. Đảm bảo ứng dụng đã có tối thiểu 1 bản thử nghiệm (Alpha/Beta/Internal) hoặc đã phát hành chính thức.",
                "2. Sao chép trực tiếp Package Name từ Google Play Console."
            ]
        else:
            message_desc = f"Lỗi không xác định: {full_message}"
            solutions = [
                "1. Hãy kiểm tra kết nối mạng Internet của máy tính.",
                "2. Kiểm tra file Service Account JSON tải về xem có đúng là loại Service Account Key hay không.",
                "3. Tạo lại một Key JSON mới từ Google Cloud Console và thử lại."
            ]

        lbl_desc = ctk.CTkLabel(err_box, text=message_desc, font=("Arial", 12), text_color="#cbd5e1", wraplength=820, justify="left")
        lbl_desc.pack(anchor="w", padx=20, pady=(0, 15))

        lbl_sol_title = ctk.CTkLabel(err_box, text="👉  Hướng dẫn khắc phục:", font=("Arial", 12, "bold"), text_color=TEXT_MAIN)
        lbl_sol_title.pack(anchor="w", padx=20, pady=(0, 5))

        for sol in solutions:
            lbl_sol = ctk.CTkLabel(err_box, text=sol, font=("Arial", 11), text_color="#cbd5e1", wraplength=820, justify="left")
            lbl_sol.pack(anchor="w", padx=35, pady=2)
        
        # Spacer
        ctk.CTkLabel(err_box, text="").pack(pady=5)

    # Export records to JSON
    def export_json(self):
        if not self.last_results:
            return
        
        file_path = filedialog.asksaveasfilename(
            defaultextension=".json",
            filetypes=[("JSON files", "*.json")],
            initialfile=f"refund_logs_{self.last_results['packageName']}.json"
        )
        if file_path:
            try:
                with open(file_path, "w", encoding="utf-8") as f:
                    json.dump(self.last_results, f, ensure_ascii=False, indent=2)
                messagebox.showinfo("Thành công", f"Đã xuất file thành công tại:\n{file_path}")
                self.log_success(f"Xuất file thành công: {os.path.basename(file_path)}")
            except Exception as e:
                self.log_error(f"Không thể xuất file: {str(e)}")
                messagebox.showerror("Thất bại", f"Lỗi xuất file: {str(e)}")

if __name__ == "__main__":
    app = RefundCheckerApp()
    app.mainloop()
