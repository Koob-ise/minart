@echo off
chcp 65001 > nul
echo ===================================================
echo     Mindustry Sorter Art Generator
echo     (Mindcode & Schemacode Compatible)
echo ===================================================
echo.

where python >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Python not found in PATH!
    pause
    exit /b 1
)

echo Installing dependencies...
python -m pip install -r requirements.txt

echo.
echo Starting web server on http://localhost:8000 ...
echo Press Ctrl+C to stop.
echo.

python -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload
pause
