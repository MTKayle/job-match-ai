"""Async Kafka consumers with separate priority pools and non-blocking retry/DLT."""

from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any

from aiokafka import AIOKafkaConsumer, AIOKafkaProducer
from aiokafka.errors import KafkaConnectionError  # type: ignore[attr-defined]

from app.core.config import settings
from app.core.rate_limiter import AsyncTokenBucket
from app.db.session import SessionLocal
from app.providers.base import EmailDeliveryError, EmailProvider
from app.services.notification_processor import (
    handle_application_status_changed,
    handle_daily_job_alert_digest,
    handle_password_reset_otp_requested,
    handle_payment_succeeded,
)

logger = logging.getLogger(__name__)
_RETRY_BACKOFF_SECONDS = 10


async def _dispatch_notification_payload(
    *,
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    producer: AIOKafkaProducer | None,
    payload: dict[str, Any],
    attempt: int = 0,
) -> None:
    event_type = str(payload.get("event_type") or payload.get("eventType") or "")
    async with SessionLocal() as db:
        try:
            if event_type == "APPLICATION_STATUS_CHANGED":
                await handle_application_status_changed(
                    db=db, provider=provider, rate_limiter=rate_limiter, payload=payload
                )
            elif event_type == "DAILY_JOB_ALERT_DIGEST":
                await handle_daily_job_alert_digest(
                    db=db, provider=provider, rate_limiter=rate_limiter, payload=payload
                )
            elif event_type == "PAYMENT_SUCCEEDED":
                await handle_payment_succeeded(
                    db=db, provider=provider, rate_limiter=rate_limiter, payload=payload
                )
            elif event_type == "PASSWORD_RESET_OTP_REQUESTED":
                await handle_password_reset_otp_requested(
                    db=db, provider=provider, rate_limiter=rate_limiter, payload=payload
                )
            else:
                logger.debug("[NotificationConsumer] Ignoring unhandled event_type=%s", event_type)
        except EmailDeliveryError as exc:
            if exc.is_transient and attempt < settings.max_retry_attempts and producer is not None:
                delay = settings.retry_delay_seconds * (2 ** attempt)
                retry_envelope = {
                    "original_payload": payload,
                    "attempt": attempt + 1,
                    "retry_after": time.time() + delay,
                    "last_error": str(exc),
                }
                await producer.send_and_wait(
                    settings.kafka_topic_notification_retry,
                    value=json.dumps(retry_envelope).encode("utf-8"),
                )
                logger.warning(
                    "[NotificationConsumer] Queued transient error for retry attempt=%d/%d: %s",
                    attempt + 1,
                    settings.max_retry_attempts,
                    exc,
                )
            elif producer is not None:
                dlt_envelope = {
                    "original_payload": payload,
                    "attempt": attempt + 1,
                    "error": str(exc),
                }
                await producer.send_and_wait(
                    settings.kafka_topic_notification_dlt,
                    value=json.dumps(dlt_envelope).encode("utf-8"),
                )
                logger.error("[NotificationConsumer] Sent failed notification to DLT: %s", exc)


async def _consume_topic_loop(
    *,
    topic: str,
    group_id: str,
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    producer: AIOKafkaProducer | None,
    is_retry_topic: bool = False,
) -> None:
    while True:
        consumer = AIOKafkaConsumer(
            topic,
            bootstrap_servers=settings.kafka_bootstrap_servers,
            group_id=group_id,
            auto_offset_reset="earliest",
            enable_auto_commit=False,
            value_deserializer=lambda raw: json.loads(raw.decode("utf-8")),
        )
        try:
            await consumer.start()
            logger.info("[NotificationConsumer] Listening topic=%s group=%s", topic, group_id)
            async for msg in consumer:
                try:
                    data = msg.value
                    if isinstance(data, dict):
                        if is_retry_topic:
                            retry_after = float(data.get("retry_after") or 0.0)
                            wait = retry_after - time.time()
                            if wait > 0:
                                await asyncio.sleep(min(wait, 60.0))
                            await _dispatch_notification_payload(
                                provider=provider,
                                rate_limiter=rate_limiter,
                                producer=producer,
                                payload=data.get("original_payload") or {},
                                attempt=int(data.get("attempt") or 1),
                            )
                        else:
                            await _dispatch_notification_payload(
                                provider=provider,
                                rate_limiter=rate_limiter,
                                producer=producer,
                                payload=data,
                                attempt=0,
                            )
                except Exception as exc:
                    logger.exception("[NotificationConsumer] Unhandled poison message on %s: %s", topic, exc)
                finally:
                    await consumer.commit()
        except asyncio.CancelledError:
            logger.info("[NotificationConsumer] Stopping consumer topic=%s", topic)
            break
        except KafkaConnectionError as exc:
            logger.warning("[NotificationConsumer] Kafka connection error on %s: %s", topic, exc)
            await asyncio.sleep(_RETRY_BACKOFF_SECONDS)
        except Exception as exc:
            logger.exception("[NotificationConsumer] Unexpected loop error on %s: %s", topic, exc)
            await asyncio.sleep(_RETRY_BACKOFF_SECONDS)
        finally:
            try:
                await consumer.stop()
            except Exception:
                pass


async def consume_application_events_loop(
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    producer: AIOKafkaProducer | None,
) -> None:
    await _consume_topic_loop(
        topic=settings.kafka_topic_application_events,
        group_id=settings.kafka_consumer_group_application,
        provider=provider,
        rate_limiter=rate_limiter,
        producer=producer,
    )


async def consume_digest_events_loop(
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    producer: AIOKafkaProducer | None,
) -> None:
    await _consume_topic_loop(
        topic=settings.kafka_topic_notification_events,
        group_id=settings.kafka_consumer_group_digest,
        provider=provider,
        rate_limiter=rate_limiter,
        producer=producer,
    )


async def consume_retry_events_loop(
    provider: EmailProvider,
    rate_limiter: AsyncTokenBucket,
    producer: AIOKafkaProducer | None,
) -> None:
    await _consume_topic_loop(
        topic=settings.kafka_topic_notification_retry,
        group_id=settings.kafka_consumer_group_retry,
        provider=provider,
        rate_limiter=rate_limiter,
        producer=producer,
        is_retry_topic=True,
    )
