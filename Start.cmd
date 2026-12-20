@echo off
setlocal
cd /d "%~dp0"
set "npm_config_cache=%CD%\.cache"
where node >nul 2>&1 || (echo Install Node.js 24 LTS first. & pause & exit /b 1)
if not exist .env (
 copy .env.example .env
 echo Follow README.md for Supabase setup and save your public values.
 start /wait notepad .env
)
if not exist node_modules\.bin\vite.cmd call npm ci
if errorlevel 1 goto failed
call npm run dev -- --open
:failed
pause
