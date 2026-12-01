#!/usr/bin/env bash
# Script chạy trên Azure VM (qua GitHub Actions SSH hoặc thủ công) để cập nhật
# đúng 1 service được chỉ định (--no-deps) hoặc đồng bộ toàn bộ stack.
# Hỗ trợ multi-replica (giữ nguyên số replica hiện tại khi deploy lại).
#
# Cách dùng:
#   ./deploy-service.sh <service_name|all|infra> [image_tag]

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/jobmatch}"
COMPOSE_FILE="${APP_DIR}/docker-compose.prod.yml"
ENV_FILE="${APP_DIR}/.env.prod"
LOCK_FILE="/tmp/jobmatch-compose.lock"
TARGET="${1:?Thiếu tên service (backend|ai-service|interview-service|notification-service|infra|all)}"
TAG_OVERRIDE="${2:-}"

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "ERROR: Không tìm thấy $COMPOSE_FILE" >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: Không tìm thấy $ENV_FILE. Hãy tạo file này từ .env.prod.example trước." >&2
  exit 1
fi

# Khóa độc quyền với autoscaler.sh để không đụng độ Docker Compose lúc deploy
exec 200>"$LOCK_FILE"
flock -w 120 200

cd "$APP_DIR"

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

set_env_tag() {
  local var_name="$1"
  local tag_val="$2"
  if grep -q "^${var_name}=" "$ENV_FILE"; then
    sed -i "s|^${var_name}=.*|${var_name}=${tag_val}|" "$ENV_FILE"
  else
    echo "${var_name}=${tag_val}" >> "$ENV_FILE"
  fi
}

wait_service_healthy() {
  local service_name="$1"
  local max_wait="${2:-120}"
  local elapsed=0

  echo "==> Chờ toàn bộ replica của '${service_name}' healthy (tối đa ${max_wait}s)..."
  while (( elapsed < max_wait )); do
    local ids
    ids="$(compose ps -q "$service_name" 2>/dev/null || true)"
    if [[ -n "$ids" ]]; then
      local all_ok=true
      local cid state
      for cid in $ids; do
        state="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo "missing")"
        if [[ "$state" == "exited" || "$state" == "dead" ]]; then
          echo "ERROR: Container $cid (${service_name}) exited bất thường! Log gần nhất:" >&2
          docker logs --tail 50 "$cid" >&2 || true
          return 1
        fi
        if [[ "$state" != "healthy" ]]; then
          all_ok=false
        fi
      done
      if [[ "$all_ok" == "true" ]]; then
        local count
        count="$(echo "$ids" | wc -w)"
        echo "OK: ${service_name} (${count} replica) -> healthy (${elapsed}s)"
        return 0
      fi
    fi
    sleep 3
    elapsed=$((elapsed + 3))
  done

  echo "ERROR: Hết thời gian chờ '${service_name}' healthy." >&2
  compose logs --tail 40 "$service_name" >&2 || true
  return 1
}

if [[ -n "$TAG_OVERRIDE" ]]; then
  case "$TARGET" in
    backend)              set_env_tag "BACKEND_IMAGE_TAG" "$TAG_OVERRIDE" ;;
    ai-service)           set_env_tag "AI_IMAGE_TAG" "$TAG_OVERRIDE" ;;
    interview-service)    set_env_tag "INTERVIEW_IMAGE_TAG" "$TAG_OVERRIDE" ;;
    notification-service) set_env_tag "NOTIFICATION_IMAGE_TAG" "$TAG_OVERRIDE" ;;
    all)
      set_env_tag "BACKEND_IMAGE_TAG" "$TAG_OVERRIDE"
      set_env_tag "AI_IMAGE_TAG" "$TAG_OVERRIDE"
      set_env_tag "INTERVIEW_IMAGE_TAG" "$TAG_OVERRIDE"
      set_env_tag "NOTIFICATION_IMAGE_TAG" "$TAG_OVERRIDE"
      ;;
  esac
fi

case "$TARGET" in
  backend|ai-service|interview-service|notification-service)
    # Đảm bảo hạ tầng (postgres/kafka/redis) đã bật nếu chưa chạy, nhưng KHÔNG restart chúng
    compose up -d postgres kafka redis

    # Giữ nguyên số replica hiện tại của service (riêng interview-service luôn giữ 1)
    current_count="$(compose ps -q "$TARGET" 2>/dev/null | wc -w | tr -d ' ')"
    if [[ "$TARGET" == "interview-service" || -z "$current_count" || "$current_count" -lt 1 ]]; then
      current_count=1
    fi

    echo "==> Pull image mới nhất cho service: $TARGET (replicas=$current_count)..."
    compose pull "$TARGET"
    echo "==> Rolling recreate riêng service '$TARGET' (--no-deps, scale=$current_count)..."
    compose up -d --no-deps --force-recreate --scale "${TARGET}=${current_count}" "$TARGET"
    wait_service_healthy "$TARGET" 150
    ;;
  infra)
    echo "==> Cập nhật gateway Caddy & Nginx (Dynamic DNS LB) mà không đụng app/database..."
    compose pull nginx caddy
    compose up -d --no-deps --force-recreate nginx caddy
    wait_service_healthy "nginx" 60
    wait_service_healthy "caddy" 60
    ;;
  all)
    echo "==> Đồng bộ toàn bộ image & khởi động stack production..."
    compose pull
    compose up -d --remove-orphans
    wait_service_healthy "postgres" 90
    wait_service_healthy "redis" 60
    wait_service_healthy "kafka" 120
    wait_service_healthy "backend" 150
    wait_service_healthy "ai-service" 90
    wait_service_healthy "interview-service" 90
    wait_service_healthy "notification-service" 90
    wait_service_healthy "nginx" 60
    wait_service_healthy "caddy" 60
    ;;
  *)
    echo "ERROR: Target không hợp lệ: $TARGET" >&2
    exit 1
    ;;
esac

echo "==> Dọn các image treo (<none>) tiết kiệm ổ đĩa 30 GB..."
docker image prune -f >/dev/null || true

echo "==> Trạng thái container hiện tại:"
compose ps
