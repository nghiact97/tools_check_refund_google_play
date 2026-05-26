@echo off
title GooglePlayRefundChecker Desktop Builder
echo ==========================================================
echo    Dang tien hanh dong goi ung dung Desktop (Electron)...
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
echo [INFO] Dang chay lenh build electron-builder...
call npm run dist-desktop

if %errorlevel% equ 0 (
    echo.
    echo ==========================================================
    echo  [SUCCESS] Build Desktop thanh cong!
    echo  File cai dat da duoc tao tai: dist-desktop\
    echo  VD: dist-desktop\GooglePlayRefundChecker Setup 1.0.0.exe
    echo ==========================================================
) else (
    echo.
    echo ==========================================================
    echo  [ERROR] Build Desktop that bai! Vui long kiem tra loi tren.
    echo ==========================================================
)

:end
echo.
echo Nhan phim bat ky de thoat...
pause > nul
