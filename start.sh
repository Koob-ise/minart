#!/usr/bin/env bash
set -e

echo "==================================================="
echo "    Mindustry Sorter Art Generator"
echo "    (Mindcode & Schemacode Compatible)"
echo "==================================================="
echo ""

if ! command -v python3 &> /dev/null; then
    echo "[ERROR] python3 could not be found."
    exit 1
fi

echo "Installing dependencies..."
python3 -m pip install -r requirements.txt

echo ""
echo "Starting web server on http://localhost:8000 ..."
echo "Press Ctrl+C to stop."
echo ""

python3 -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload
