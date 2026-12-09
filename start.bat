@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist node_modules (
  echo Устанавливаю зависимости...
  call npm install
  if errorlevel 1 (
    echo Не удалось установить зависимости.
    pause
    exit /b 1
  )
)

start "Поздравления для Оли" cmd /k "node server.js"
timeout /t 2 /nobreak >nul
start "" "http://localhost:3000"
