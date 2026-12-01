#!/usr/bin/env bash
# Lightweight Per-Service Auto-Scaler cho JobMatch AI trên 1 Azure VM (8 GB RAM / 2 vCPU).
#
# Nguyên tắc an toàn:
# - CHỈ scale các service stateless/consumer được cấu hình: ai-service, notification-service (và tùy chọn backend).
# - TUYỆT ĐỐI KHÔNG scale interview-service (giữ cố định 1 replica vì WebSocket stateful trong RAM).
# - Kiểm tra MemAvailable (/proc/meminfo) trước khi scale-out để chống OOM.
# - Dùng flock chung với deploy-service.sh để không xung đột khi CI/CD đang deploy.

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/jobmatch}"
COMPOSE_FILE="${APP_DIR}/docker-compose.prod.yml"
ENV_FILE="${APP_DIR}/.env.prod"
LOCK_FILE="/tmp/jobmatch-compose.lock"

load_autoscale_env() {
  # Đọc an toàn chỉ các biến AUTOSCALE_* từ .env.prod (nếu tồn tại)
  if [[ -f "$ENV_FILE" ]]; then
    while IFS='=' read -r k v; do
      [[ "$k" =~ ^AUTOSCALE_[A-Z0-9_]+$ ]] || continue
      v="${v%$'\r'}"
      v="${v%\"}"
      v="${v#\"}"
      export "$k=$v"
    done < <(grep -E '^AUTOSCALE_[A-Z0-9_]+=' "$ENV_FILE" || true)
  fi
}

declare -A UP_STREAK
declare -A DOWN_STREAK
declare -A LAST_SCALE_TS

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

get_free_mem_mb() {
  awk '/^MemAvailable:/ {printf "%d", $2/1024}' /proc/meminfo
}

get_service_avg_cpu_int() {
  local ids="$1"
  # Trả về trung bình CPU % (làm tròn số nguyên) trên các replica đang chạy của service
  docker stats --no-stream --format '{{.CPUPerc}}' $ids 2>/dev/null \
    | tr -d '%' \
    | awk '{sum+=$1; n+=1} END {if (n>0) printf "%d", (sum/n)+0.5; else print 0}'
}

wait_healthy_fast() {
  local svc="$1"
  local max_wait="${2:-90}"
  local elapsed=0
  while (( elapsed < max_wait )); do
    local ids all_ok=true cid st
    ids="$(compose ps -q "$svc" 2>/dev/null || true)"
    if [[ -n "$ids" ]]; then
      for cid in $ids; do
        st="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo "missing")"
        [[ "$st" == "healthy" ]] || all_ok=false
      done
      if [[ "$all_ok" == "true" ]]; then
        return 0
      fi
    fi
    sleep 3
    elapsed=$((elapsed + 3))
  done
  return 1
}

scale_service() {
  local svc="$1"
  local target_replicas="$2"
  local reason="$3"

  exec 200>"$LOCK_FILE"
  if ! flock -n 200; then
    echo "[autoscaler] Bỏ qua scale ${svc}=${target_replicas} vì đang có deploy chạy."
    return 0
  fi

  echo "[autoscaler] $(date -Is) Scaling ${svc} -> ${target_replicas} replica(s) (${reason})"
  if compose up -d --no-deps --scale "${svc}=${target_replicas}" "$svc"; then
    wait_healthy_fast "$svc" 120 || echo "[autoscaler] Cảnh báo: replica mới của ${svc} mất nhiều thời gian healthy."
    LAST_SCALE_TS["$svc"]="$(date +%s)"
    UP_STREAK["$svc"]=0
    DOWN_STREAK["$svc"]=0
  fi

  flock -u 200 || true
  exec 200>&-
}

echo "==> JobMatch Per-Service Auto-Scaler đã khởi động."

while true; do
  load_autoscale_env

  ENABLED="${AUTOSCALE_ENABLED:-true}"
  INTERVAL="${AUTOSCALE_INTERVAL_SECS:-15}"
  CPU_UP="${AUTOSCALE_CPU_UP_PCT:-70}"
  CPU_DOWN="${AUTOSCALE_CPU_DOWN_PCT:-25}"
  UP_NEEDED="${AUTOSCALE_UP_STREAK:-3}"
  DOWN_NEEDED="${AUTOSCALE_DOWN_STREAK:-12}"
  COOLDOWN="${AUTOSCALE_COOLDOWN_SECS:-120}"
  MIN_FREE_MEM_MB="${AUTOSCALE_MIN_FREE_MEM_MB:-1536}"

  AI_MAX="${AUTOSCALE_AI_MAX:-2}"
  NOTIF_MAX="${AUTOSCALE_NOTIF_MAX:-2}"
  BACKEND_MAX="${AUTOSCALE_BACKEND_MAX:-1}"

  if [[ "$ENABLED" != "true" || ! -f "$COMPOSE_FILE" || ! -f "$ENV_FILE" ]]; then
    sleep "$INTERVAL"
    continue
  fi

  # Chỉ hoạt động khi stack demo đang bật (nginx gateway đang running)
  if [[ "$(docker inspect -f '{{.State.Running}}' jobmatch-nginx 2>/dev/null || echo "false")" != "true" ]]; then
    sleep "$INTERVAL"
    continue
  fi

  now_ts="$(date +%s)"
  free_mem_mb="$(get_free_mem_mb)"

  declare -A MAX_MAP=(
    ["ai-service"]="$AI_MAX"
    ["notification-service"]="$NOTIF_MAX"
    ["backend"]="$BACKEND_MAX"
  )

  for svc in ai-service notification-service backend; do
    max_rep="${MAX_MAP[$svc]:-1}"
    if (( max_rep <= 1 )); then
      continue
    fi

    ids="$(compose ps -q "$svc" 2>/dev/null || true)"
    [[ -n "$ids" ]] || continue

    cur_rep="$(echo "$ids" | wc -w | tr -d ' ')"
    avg_cpu="$(get_service_avg_cpu_int "$ids")"
    last_ts="${LAST_SCALE_TS[$svc]:-0}"

    if (( now_ts - last_ts < COOLDOWN )); then
      continue
    fi

    if (( avg_cpu >= CPU_UP && cur_rep < max_rep )); then
      UP_STREAK["$svc"]=$(( ${UP_STREAK[$svc]:-0} + 1 ))
      DOWN_STREAK["$svc"]=0
      if (( UP_STREAK["$svc"] >= UP_NEEDED )); then
        if (( free_mem_mb >= MIN_FREE_MEM_MB )); then
          scale_service "$svc" $(( cur_rep + 1 )) "avg_cpu=${avg_cpu}% >= ${CPU_UP}%, free_mem=${free_mem_mb}MB"
        else
          echo "[autoscaler] Không scale ${svc}: RAM trống còn ${free_mem_mb}MB < ngưỡng an toàn ${MIN_FREE_MEM_MB}MB"
          UP_STREAK["$svc"]=0
        fi
      fi
    elif (( avg_cpu <= CPU_DOWN && cur_rep > 1 )); then
      DOWN_STREAK["$svc"]=$(( ${DOWN_STREAK[$svc]:-0} + 1 ))
      UP_STREAK["$svc"]=0
      if (( DOWN_STREAK["$svc"] >= DOWN_NEEDED )); then
        scale_service "$svc" $(( cur_rep - 1 )) "avg_cpu=${avg_cpu}% <= ${CPU_DOWN}% trong $((DOWN_NEEDED * INTERVAL))s"
      fi
    else
      UP_STREAK["$svc"]=0
      DOWN_STREAK["$svc"]=0
    fi
  done

  sleep "$INTERVAL"
done
