@echo off
rem One-click: put Family Planner on the TV (gets adb, connects, installs the Family Planner app). No admin rights needed.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Planner-TV.ps1"
if errorlevel 1 pause
