#!/usr/bin/env bash
# Bootstrap Ubuntu 24.04 Azure VM (Standard_B2ms - 8 GB RAM) cho JobMatch AI Production.
# Chạy 1 lần duy nhất sau khi tạo VM:
#   chmod +x bootstrap-vm.sh && ./bootstrap-vm.sh

set -euo pipefail

APP_DIR="/opt/jobmatch"
TARGET_USER="${SUDO_USER:-$USER}"

echo "==> [1/6] Cập nhật apt & cài công cụ cơ bản..."
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg lsb-release ufw jq

echo "==> [2/6] Cài Docker Engine & Docker Compose plugin..."
if ! command -v docker >/dev/null 2>&1; then
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
    sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

sudo systemctl enable docker
sudo systemctl start docker
sudo usermod -aG docker "$TARGET_USER"

echo "==> [3/6] Tạo 4 GB Swap chống tràn RAM khi nhiều AI task chạy song song..."
if ! swapon --show | grep -q '/swapfile'; then
  sudo fallocate -l 4G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  fi
fi
if ! grep -q '^vm.swappiness=' /etc/sysctl.conf; then
  echo 'vm.swappiness=10' | sudo tee -a /etc/sysctl.conf >/dev/null
fi
sudo sysctl -p >/dev/null || true

echo "==> [4/6] Cấu hình tường lửa UFW (chỉ mở SSH 22, HTTP 80, HTTPS 443)..."
sudo ufw --force reset
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable

echo "==> [5/6] Khởi tạo thư mục triển khai ${APP_DIR}..."
sudo mkdir -p \
  "${APP_DIR}/uploads" \
  "${APP_DIR}/docker/caddy" \
  "${APP_DIR}/docker/nginx/prod" \
  "${APP_DIR}/docker/postgres" \
  "${APP_DIR}/docker/scripts"

sudo chown -R "${TARGET_USER}:${TARGET_USER}" "${APP_DIR}"
# UID/GID 100:101 khớp với user `jobmatch` trong backend/Dockerfile để upload CV không bị PermissionDenied
sudo chown -R 100:101 "${APP_DIR}/uploads"
sudo chmod -R 775 "${APP_DIR}/uploads"

echo "==> [6/7] Cài đặt systemd service cho Lightweight Auto-Scaler..."
sudo tee /etc/systemd/system/jobmatch-autoscaler.service >/dev/null <<'UNIT'
[Unit]
Description=JobMatch AI Per-Service Auto-Scaler
After=docker.service
Requires=docker.service

[Service]
Type=simple
ExecStart=/bin/bash /opt/jobmatch/docker/scripts/autoscaler.sh
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable jobmatch-autoscaler.service || true

echo "==> [7/7] Hoàn tất bootstrap!"
echo "Các bước tiếp theo trên VM:"
echo "  1) Thoát SSH rồi đăng nhập lại để nhóm docker có hiệu lực."
echo "  2) Tạo ${APP_DIR}/.env.prod (dựa trên .env.prod.example)."
echo "  3) Chạy: docker login ghcr.io -u <GITHUB_USER> (với PAT read:packages nếu repo Private)."
echo "  4) Sau khi stack chạy lần đầu qua CI/CD: sudo systemctl start jobmatch-autoscaler"
