#!/usr/bin/env bash
# Lightweight Per-Service Auto-Scaler (CPU% + Kafka Consumer Lag) cho JobMatch AI trên 1 Azure VM (8 GB RAM / 2 vCPU).
#
# Nguyên tắc an toàn:
# - CHỈ scale các service stateless/consumer được cấu hình: ai-service, notification-service (và tùy chọn backend).
# - TUYỆT ĐỐI KHÔNG scale interview-service (giữ cố định 1 replica vì WebSocket stateful trong RAM).
# - Scale-out khi (CPU >= CPU_UP) HOẶC (Kafka Lag >= LAG_UP), nhưng BẮT BUỘC VM còn MemAvailable >= MIN_FREE_MEM_MB.
# - Scale-in CHỈ chạy khi (CPU <= CPU_DOWN) VÀ (Kafka Lag <= LAG_DOWN) đủ số chu kỳ liên tiếp.
# - Dùng flock chung với deploy-service.sh để không xung đột khi CI/CD đang deploy.

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/jobmatch}"
COMPOSE_FILE="${APP_DIR}/docker-compose.prod.yml"
ENV_FILE="${APP_DIR}/.env.prod"
LOCK_FILE="/tmp/jobmatch-compose.lock"

load_autoscale_env() {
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
declare -A CACHED_LAG

LAST_LAG_POLL_TS=0
LAST_DECISION="noop"

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

get_free_mem_mb() {
  awk '/^MemAvailable:/ {printf "%d", $2/1024}' /proc/meminfo
}

get_service_avg_cpu_int() {
  local ids="$1"
  docker stats --no-stream --format '{{.CPUPerc}}' $ids 2>/dev/null \
    | tr -d '%' \
    | awk '{sum+=$1; n+=1} END {if (n>0) printf "%d", (sum/n)+0.5; else print 0}'
}

fetch_kafka_lag_snapshot() {
  local kafka_container="${AUTOSCALE_KAFKA_CONTAINER:-jobmatch-kafka}"
  local bootstrap="${AUTOSCALE_KAFKA_BOOTSTRAP:-kafka:29092}"
  if [[ "$(docker inspect -f '{{.State.Running}}' "$kafka_container" 2>/dev/null || echo "false")" != "true" ]]; then
    return 0
  fi
  docker exec "$kafka_container" /opt/kafka/bin/kafka-consumer-groups.sh \
    --bootstrap-server "$bootstrap" --describe --all-groups 2>/dev/null || true
}

# Tính tổng LAG (cột 6 trong output kafka-consumer-groups.sh --describe) cho danh sách group ngăn cách bởi dấu phẩy.
# So khớp chính xác tên group ($1), bỏ qua header (GROUP) và giá trị "-" chưa có offset.
parse_kafka_lag_for_groups() {
  local raw_output="$1"
  local groups_csv="$2"
  if [[ -z "$raw_output" || -z "$groups_csv" ]]; then
    echo 0
    return 0
  fi
  awk -v groups="$groups_csv" '
    BEGIN {
      n = split(groups, arr, ",");
      for (i = 1; i <= n; i++) {
        gsub(/^[ \t]+|[ \t]+$/, "", arr[i]);
        if (arr[i] != "") target[arr[i]] = 1;
      }
      total = 0;
    }
    NF >= 6 && $1 != "GROUP" && ($1 in target) && $6 ~ /^[0-9]+$/ {
      total += $6;
    }
    END { printf "%d\n", total }
  ' <<<"$raw_output"
}

refresh_kafka_lag_cache() {
  local ai_groups="${AUTOSCALE_AI_KAFKA_GROUPS:-ai-service-cv-events,ai-service-job-events,ai-service-application-events}"
  local notif_groups="${AUTOSCALE_NOTIF_KAFKA_GROUPS:-notification-service-application-events,notification-service-digest-events,notification-service-retry-events}"
  local backend_groups="${AUTOSCALE_BACKEND_KAFKA_GROUPS:-jobmatch-ai-usage-batch-consumer}"

  local snapshot
  snapshot="$(fetch_kafka_lag_snapshot)"
  CACHED_LAG["ai-service"]="$(parse_kafka_lag_for_groups "$snapshot" "$ai_groups")"
  CACHED_LAG["notification-service"]="$(parse_kafka_lag_for_groups "$snapshot" "$notif_groups")"
  CACHED_LAG["backend"]="$(parse_kafka_lag_for_groups "$snapshot" "$backend_groups")"
  LAST_LAG_POLL_TS="$(date +%s)"
}

get_service_live_lag() {
  local svc="$1"
  local snapshot groups_csv
  snapshot="$(fetch_kafka_lag_snapshot)"
  case "$svc" in
    ai-service)
      groups_csv="${AUTOSCALE_AI_KAFKA_GROUPS:-ai-service-cv-events,ai-service-job-events,ai-service-application-events}"
      ;;
    notification-service)
      groups_csv="${AUTOSCALE_NOTIF_KAFKA_GROUPS:-notification-service-application-events,notification-service-digest-events,notification-service-retry-events}"
      ;;
    backend)
      groups_csv="${AUTOSCALE_BACKEND_KAFKA_GROUPS:-jobmatch-ai-usage-batch-consumer}"
      ;;
    *)
      echo 0
      return 0
      ;;
  esac
  parse_kafka_lag_for_groups "$snapshot" "$groups_csv"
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
    exec 200>&-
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

# Quyết định scale cho 1 service (ghi vào biến toàn cục LAST_DECISION để không chạy qua subshell làm mất UP_STREAK/DOWN_STREAK).
evaluate_scale_decision() {
  local svc="$1"
  local cur_rep="$2"
  local max_rep="$3"
  local avg_cpu="$4"
  local lag="$5"
  local free_mem_mb="$6"
  local now_ts="$7"
  local last_ts="${LAST_SCALE_TS[$svc]:-0}"

  local cpu_up="${AUTOSCALE_CPU_UP_PCT:-70}"
  local cpu_down="${AUTOSCALE_CPU_DOWN_PCT:-25}"
  local lag_enabled="${AUTOSCALE_LAG_ENABLED:-true}"
  local lag_up="${AUTOSCALE_LAG_UP:-15}"
  local lag_down="${AUTOSCALE_LAG_DOWN:-2}"
  local up_needed="${AUTOSCALE_UP_STREAK:-3}"
  local down_needed="${AUTOSCALE_DOWN_STREAK:-12}"
  local cooldown="${AUTOSCALE_COOLDOWN_SECS:-120}"
  local min_free_mem_mb="${AUTOSCALE_MIN_FREE_MEM_MB:-1536}"

  LAST_DECISION="noop"

  if (( max_rep <= 1 )) || [[ "$svc" == "interview-service" ]]; then
    return 0
  fi

  if (( now_ts - last_ts < cooldown )); then
    return 0
  fi

  local high_cpu=false
  local high_lag=false
  local low_lag=true

  (( avg_cpu >= cpu_up )) && high_cpu=true
  if [[ "$lag_enabled" == "true" ]]; then
    (( lag >= lag_up )) && high_lag=true
    (( lag <= lag_down )) || low_lag=false
  fi

  if ( [[ "$high_cpu" == "true" || "$high_lag" == "true" ]] ) && (( cur_rep < max_rep )); then
    UP_STREAK["$svc"]=$(( ${UP_STREAK[$svc]:-0} + 1 ))
    DOWN_STREAK["$svc"]=0
    if (( UP_STREAK["$svc"] >= up_needed )); then
      if (( free_mem_mb >= min_free_mem_mb )); then
        if [[ "$high_cpu" == "true" ]]; then
          LAST_DECISION="up:avg_cpu=${avg_cpu}%>=${cpu_up}%,lag=${lag},free_mem=${free_mem_mb}MB"
        else
          LAST_DECISION="up_lag:kafka_lag=${lag}>=${lag_up},avg_cpu=${avg_cpu}%,free_mem=${free_mem_mb}MB"
        fi
        return 0
      else
        UP_STREAK["$svc"]=0
        LAST_DECISION="blocked_mem:free_mem=${free_mem_mb}MB<${min_free_mem_mb}MB"
        return 0
      fi
    fi
  elif (( avg_cpu <= cpu_down )) && [[ "$low_lag" == "true" ]] && (( cur_rep > 1 )); then
    DOWN_STREAK["$svc"]=$(( ${DOWN_STREAK[$svc]:-0} + 1 ))
    UP_STREAK["$svc"]=0
    if (( DOWN_STREAK["$svc"] >= down_needed )); then
      LAST_DECISION="down:avg_cpu=${avg_cpu}%<=${cpu_down}%,lag=${lag}<=${lag_down}"
      return 0
    fi
  else
    UP_STREAK["$svc"]=0
    DOWN_STREAK["$svc"]=0
  fi
}

main_loop() {
  echo "==> JobMatch Per-Service Auto-Scaler (CPU + Kafka Lag) đã khởi động."

  while true; do
    load_autoscale_env

    local enabled="${AUTOSCALE_ENABLED:-true}"
    local interval="${AUTOSCALE_INTERVAL_SECS:-15}"
    local lag_enabled="${AUTOSCALE_LAG_ENABLED:-true}"
    local lag_interval="${AUTOSCALE_LAG_INTERVAL_SECS:-60}"
    local lag_up="${AUTOSCALE_LAG_UP:-15}"

    local ai_max="${AUTOSCALE_AI_MAX:-2}"
    local notif_max="${AUTOSCALE_NOTIF_MAX:-2}"
    local backend_max="${AUTOSCALE_BACKEND_MAX:-1}"

    if [[ "$enabled" != "true" || ! -f "$COMPOSE_FILE" || ! -f "$ENV_FILE" ]]; then
      sleep "$interval"
      continue
    fi

    # Chỉ hoạt động khi stack demo đang bật (nginx gateway đang running)
    if [[ "$(docker inspect -f '{{.State.Running}}' jobmatch-nginx 2>/dev/null || echo "false")" != "true" ]]; then
      sleep "$interval"
      continue
    fi

    local now_ts free_mem_mb
    now_ts="$(date +%s)"
    free_mem_mb="$(get_free_mem_mb)"

    if [[ "$lag_enabled" == "true" ]] && (( now_ts - LAST_LAG_POLL_TS >= lag_interval )); then
      refresh_kafka_lag_cache
    fi

    declare -A MAX_MAP=(
      ["ai-service"]="$ai_max"
      ["notification-service"]="$notif_max"
      ["backend"]="$backend_max"
    )

    local svc max_rep ids cur_rep avg_cpu lag decision
    for svc in ai-service notification-service backend; do
      max_rep="${MAX_MAP[$svc]:-1}"
      (( max_rep <= 1 )) && continue

      ids="$(compose ps -q "$svc" 2>/dev/null || true)"
      [[ -n "$ids" ]] || continue

      cur_rep="$(echo "$ids" | wc -w | tr -d ' ')"
      avg_cpu="$(get_service_avg_cpu_int "$ids")"
      lag="${CACHED_LAG[$svc]:-0}"

      evaluate_scale_decision "$svc" "$cur_rep" "$max_rep" "$avg_cpu" "$lag" "$free_mem_mb" "$now_ts"
      case "$LAST_DECISION" in
        up:*)
          scale_service "$svc" $(( cur_rep + 1 )) "${LAST_DECISION#up:}"
          ;;
        up_lag:*)
          # Xác minh lại Kafka lag thực tế ngay trước lúc scale-out để tránh scale trên cache cũ
          local live_lag
          live_lag="$(get_service_live_lag "$svc")"
          CACHED_LAG["$svc"]="$live_lag"
          LAST_LAG_POLL_TS="$(date +%s)"
          if (( live_lag >= lag_up )); then
            scale_service "$svc" $(( cur_rep + 1 )) "live_kafka_lag=${live_lag}>=${lag_up},avg_cpu=${avg_cpu}%,free_mem=${free_mem_mb}MB"
          else
            echo "[autoscaler] Bỏ qua scale ${svc}: lag thực tế đã giảm còn ${live_lag} (< ${lag_up})."
            UP_STREAK["$svc"]=0
          fi
          ;;
        down:*)
          scale_service "$svc" $(( cur_rep - 1 )) "${LAST_DECISION#down:}"
          ;;
        blocked_mem:*)
          echo "[autoscaler] Không scale ${svc}: ${LAST_DECISION#blocked_mem:}"
          ;;
      esac
    done

    sleep "$interval"
  done
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main_loop
fi
