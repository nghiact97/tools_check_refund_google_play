@echo off
title GooglePlayRefundChecker Builder
echo ==========================================================
echo    Dang tien hanh dong goi GooglePlayRefundChecker.exe...
echo ==========================================================
echo.

:: Kiem tra node_modules
if not exist "node_modules\" (
    echo [INFO] Khong tim thay thu muc node_modules. Dang cai dat thu vien...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] Cai dat thu vien that bai! Vui long kiem tra Node.js va npm.
        goto end
    )
)

:: Tien hanh build
echo [INFO] Dang chay lenh build...
call npm run build

if %errorlevel% equ 0 (
    echo.
    echo ==========================================================
    echo  [SUCCESS] Build thanh cong!
    echo  File exe da duoc tao tai: dist\GooglePlayRefundChecker.exe
    echo ==========================================================
) else (
    echo.
    echo ==========================================================
    echo  [ERROR] Build that bai! Vui long kiem tra loi ben tren.
    echo ==========================================================
)

:end
echo.
echo Nhan phim bat ky de thoat...
pause > nul
