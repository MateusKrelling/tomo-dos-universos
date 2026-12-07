#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NODE_BIN="$(command -v node)"
SERVICE_DIR="$HOME/.config/systemd/user"
SERVICE_FILE="$SERVICE_DIR/tomo-dos-universos.service"

mkdir -p "$SERVICE_DIR"

cat > "$SERVICE_FILE" <<EOF
[Unit]
Description=Tomo dos Universos - Servidor Local
After=network.target

[Service]
Type=simple
WorkingDirectory="$REPO_DIR"
ExecStart="$NODE_BIN" "$REPO_DIR/server/dist/index.js"
Restart=on-failure
RestartSec=3
Environment=PORT=3333
Environment=NODE_ENV=production

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now tomo-dos-universos.service

echo "Serviço instalado e iniciado!"
echo "Acesse: http://localhost:3333"
echo "Logs:   journalctl --user -u tomo-dos-universos.service -f"
