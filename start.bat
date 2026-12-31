@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title 塔罗之间 · 本地服务

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18 或更高版本：https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy /y ".env.example" ".env" >nul
    echo [提示] 已根据 .env.example 创建 .env。
    echo        如需 AI 解读，请在 .env 中填写 DEEPSEEK_API_KEY 后重新运行本脚本。
    echo.
  )
)

echo 正在启动服务……关闭此窗口即可停止服务。
node server.js --open
if errorlevel 1 (
  pause
  exit /b 1
)
echo 服务已停止。
pause
