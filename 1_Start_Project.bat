@echo off
echo =========================================
echo Starting Last-Mile Cold-Chain Backend...
echo =========================================
echo.
echo Please DO NOT close this black window while testing.
echo.

:: Start the Python Backend Server
set DB_PASSWORD=Urwalg@1864
start cmd /k "cd /d C:\Users\DELL\ColdChainProject\backend && uvicorn main:app --reload"

:: Start Local Frontend Web Server (port 5500) so multi-page login sessions work cleanly
start "ColdChain Frontend Server" /min cmd /k "cd /d C:\Users\DELL\ColdChainProject\frontend && python -m http.server 5500"

timeout /t 2 /nobreak >nul
echo Opening the Dashboard in your web browser...
:: Open via HTTP origin so sessionStorage persists across index.html and nurse-verification.html
start http://127.0.0.1:5500/index.html

exit
