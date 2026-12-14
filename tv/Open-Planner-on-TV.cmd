@echo off
rem Reopen Family Planner on the TV (after setup has been run once).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Planner-TV.ps1" -OpenOnly
if errorlevel 1 pause
