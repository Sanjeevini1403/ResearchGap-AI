#!/usr/bin/env bash
set -e
echo "Starting GapPulse AI Backend + Web App on http://0.0.0.0:8000 ..."
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
