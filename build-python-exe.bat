@echo off
title GooglePlayRefundChecker PyInstaller Builder
echo ==========================================================
echo    Dang tien hanh dong goi ung dung Python (CustomTkinter)...
echo ==========================================================
echo.

:: Dong cac tien trinh ung dung dang chay de tranh loi khoa file .exe (Permission Error)
echo [INFO] Dang kiem tra va tat tien trinh GooglePlayRefundChecker.exe dang chay ngam...
taskkill /f /im GooglePlayRefundChecker.exe 2>nul

:: Kiem tra venv
if not exist "ui\venv\" (
    echo [INFO] Khong tim thay thu muc venv. Dang tao moi truong ao Python...
    call py -m venv ui\venv
    if %errorlevel% neq 0 (
        echo [ERROR] Tao venv that bai! Vui long kiem tra lai phan mem Python.
        goto end
    )
)

:: Cai dat dependencies
echo [INFO] Dang kiem tra va cai dat thu vien...
call ui\venv\Scripts\pip.exe install -r ui\requirements.txt
if %errorlevel% neq 0 (
    echo [ERROR] Cai dat thu vien that bai!
    goto end
)

:: Chay PyInstaller de dong goi thanh file .exe tai thu muc goc
echo [INFO] Dang chay PyInstaller dong goi file .exe...
call ui\venv\Scripts\pyinstaller.exe --clean --workpath build-tmp --distpath . ui\GooglePlayRefundChecker.spec

if %errorlevel% equ 0 (
    echo.
    echo ==========================================================
    echo  [SUCCESS] Build EXE thanh cong!
    echo  File chay da duoc tao tai: GooglePlayRefundChecker.exe
    echo ==========================================================
) else (
    echo.
    echo ==========================================================
    echo  [ERROR] Build EXE that bai! Vui long xem loi phia tren.
    echo ==========================================================
)

:end
echo.
echo Nhan phim bat ky de thoat...
pause > nul
