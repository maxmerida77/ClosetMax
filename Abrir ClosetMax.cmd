@echo off
setlocal
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:5174/',{signal:AbortSignal.timeout(1800)}).then(r=>r.text()).then(html=>process.exit(html.includes('ClosetMax')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:5174/"
  exit /b 0
)
if not exist "node_modules\.bin\vite.cmd" (
  call npm ci
  if errorlevel 1 goto :error
)
call npm run dev -- --open
if errorlevel 1 goto :error
exit /b 0
:error
echo No se pudo abrir ClosetMax. Comprueba que tienes Node.js y que el puerto 5174 esta libre.
pause
exit /b 1
