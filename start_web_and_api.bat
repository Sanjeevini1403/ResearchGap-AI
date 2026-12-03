@echo off
cd /d "%~dp0Scientific_Research_Gap_Finder"
echo Starting GapPulse AI Web + API Server at http://127.0.0.1:8000 ...
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
