#!/usr/bin/env bash
# Unit tests cho logic parse Kafka Consumer Lag & evaluate_scale_decision trong autoscaler.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=autoscaler.sh
source "${SCRIPT_DIR}/autoscaler.sh"

assert_eq() {
  local expected="$1"
  local actual="$2"
  local label="$3"
  if [[ "$expected" != "$actual" ]]; then
    echo "FAIL [$label]: expected='$expected' got='$actual'" >&2
    exit 1
  fi
  echo "PASS [$label]: $actual"
}

# 1. Test parse_kafka_lag_for_groups với output thực tế của Kafka 3.7 (gồm active, inactive, -, prefix trùng tên)
SAMPLE_DESCRIBE="
GROUP                         TOPIC                       PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG             CONSUMER-ID     HOST            CLIENT-ID
ai-service-application-events jobmatch.application-events 0          5               12              7               -               -               -
ai-service-application-events jobmatch.application-events 1          10              10              0               -               -               -
ai-service-cv-events          jobmatch.cv-events          0          4               14              10              c1              /172.18.0.4     ai-1
ai-service-cv-events          jobmatch.cv-events          1          -               5               -               -               -               -
ai-service-cv-events-v2       jobmatch.cv-events          0          1               99              98              -               -               -
notification-service-digest-events jobmatch.notification-events 0    0               25              25              -               -               -
Consumer group 'ai-service-job-events' has no active members.
"

ai_lag="$(parse_kafka_lag_for_groups "$SAMPLE_DESCRIBE" "ai-service-cv-events,ai-service-job-events,ai-service-application-events")"
assert_eq "17" "$ai_lag" "parse ai-service lag ignores '-' and v2 prefix"

notif_lag="$(parse_kafka_lag_for_groups "$SAMPLE_DESCRIBE" "notification-service-application-events,notification-service-digest-events,notification-service-retry-events")"
assert_eq "25" "$notif_lag" "parse notification-service lag"

empty_lag="$(parse_kafka_lag_for_groups "" "ai-service-cv-events")"
assert_eq "0" "$empty_lag" "empty snapshot returns 0"

# 2. Test streak scale-out chỉ dựa trên Kafka Lag (dù CPU thấp 10%)
export AUTOSCALE_CPU_UP_PCT=70 AUTOSCALE_CPU_DOWN_PCT=25
export AUTOSCALE_LAG_ENABLED=true AUTOSCALE_LAG_UP=15 AUTOSCALE_LAG_DOWN=2
export AUTOSCALE_UP_STREAK=3 AUTOSCALE_DOWN_STREAK=3
export AUTOSCALE_COOLDOWN_SECS=120 AUTOSCALE_MIN_FREE_MEM_MB=1536

UP_STREAK["ai-service"]=0
DOWN_STREAK["ai-service"]=0
LAST_SCALE_TS["ai-service"]=0

evaluate_scale_decision "ai-service" 1 2 10 20 3000 1000
assert_eq "noop" "$LAST_DECISION" "lag tick 1/3 -> noop"
evaluate_scale_decision "ai-service" 1 2 10 20 3000 1015
assert_eq "noop" "$LAST_DECISION" "lag tick 2/3 -> noop"
evaluate_scale_decision "ai-service" 1 2 10 20 3000 1030
assert_eq "up_lag:kafka_lag=20>=15,avg_cpu=10%,free_mem=3000MB" "$LAST_DECISION" "lag tick 3/3 triggers up_lag even when CPU=10%"

# 3. Test scale-out khi CPU cao dù Lag = 0
UP_STREAK["ai-service"]=0
evaluate_scale_decision "ai-service" 1 2 80 0 3000 1000
evaluate_scale_decision "ai-service" 1 2 85 0 3000 1015
evaluate_scale_decision "ai-service" 1 2 75 0 3000 1030
assert_eq "up:avg_cpu=75%>=70%,lag=0,free_mem=3000MB" "$LAST_DECISION" "cpu tick 3/3 triggers up"

# 4. Test chặn scale-out nếu VM thiếu RAM (chống OOM)
UP_STREAK["ai-service"]=0
evaluate_scale_decision "ai-service" 1 2 85 30 900 1000
evaluate_scale_decision "ai-service" 1 2 85 30 900 1015
evaluate_scale_decision "ai-service" 1 2 85 30 900 1030
assert_eq "blocked_mem:free_mem=900MB<1536MB" "$LAST_DECISION" "low RAM blocks scale-out"

# 5. Test chặn scale-in nếu CPU thấp (5%) NHƯNG Kafka Lag vẫn còn cao (10 > 2)
DOWN_STREAK["ai-service"]=0
evaluate_scale_decision "ai-service" 2 2 5 10 3000 2000
evaluate_scale_decision "ai-service" 2 2 5 10 3000 2015
evaluate_scale_decision "ai-service" 2 2 5 10 3000 2030
assert_eq "noop" "$LAST_DECISION" "high lag prevents premature scale-in"

# 6. Test cho phép scale-in khi CẢ CPU <= 25% VÀ Lag <= 2 đủ 3 chu kỳ
evaluate_scale_decision "ai-service" 2 2 5 1 3000 2045
evaluate_scale_decision "ai-service" 2 2 5 1 3000 2060
evaluate_scale_decision "ai-service" 2 2 5 1 3000 2075
assert_eq "down:avg_cpu=5%<=25%,lag=1<=2" "$LAST_DECISION" "both cpu and lag low triggers scale-in"

# 7. Test cooldown & khóa cứng interview-service
LAST_SCALE_TS["ai-service"]=2075
evaluate_scale_decision "ai-service" 1 2 99 99 4000 2100
assert_eq "noop" "$LAST_DECISION" "cooldown blocks scale"

UP_STREAK["interview-service"]=5
evaluate_scale_decision "interview-service" 1 2 99 99 4000 3000
assert_eq "noop" "$LAST_DECISION" "interview-service is never auto-scaled"

echo "ALL_AUTOSCALER_TESTS_PASSED"
