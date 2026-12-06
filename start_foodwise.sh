#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

PORT="${PORT:-5000}"

if ! python3 -c "import flask" >/dev/null 2>&1; then
  echo "Installing required packages..."
  python3 -m pip install -r requirements.txt
fi

LAN_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo "=================================================="
echo "  FoodWise - Multi-User Smart Kitchen OS"
echo "=================================================="
echo "Local URL:   http://127.0.0.1:${PORT}"
if [ -n "$LAN_IP" ]; then
  echo "Network URL: http://${LAN_IP}:${PORT}"
fi
echo "Register new users at /register"
echo ""

if command -v gunicorn >/dev/null 2>&1; then
  exec gunicorn app:app --preload --workers 1 --threads 4 --bind "0.0.0.0:${PORT}"
else
  exec python3 app.py
fi
