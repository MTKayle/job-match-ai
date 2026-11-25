"""Async Kafka consumer for ``jobmatch.application-events`` topic.

Lifecycle
---------
- Started as an ``asyncio`` background task during FastAPI ``startup``.
- Gracefully cancelled during FastAPI ``shutdown``.

Message routing
---------------
- ``APPLICATION_CREATED``         -> ``application_event_handler.handle_application_created()``
- ``APPLICATION_STATUS_CHANGED``  -> ``application_event_handler.handle_application_status_changed()``
- Anything else                   -> logged and skipped (forward-compatible).

Fault tolerance
---------------
- ``auto_offset_reset="earliest"`` - on first startup, consume queued events without dropping them.
- ``enable_auto_commit=False``    - manual commit after handling.
- Poison-pill protection          - logs error and commits offset on handler exceptions.
- Connection error backoff        - sleeps and retries if Kafka broker is offline.
"""

from __future__ import annotations

import asyncio
import json
import logging

from aiokafka import AIOKafkaConsumer
from aiokafka.errors import KafkaConnectionError  # type: ignore[attr-defined]

from app.core.config import settings
from app.kafka.application_event_handler import (
    handle_application_created,
    handle_application_cv_updated,
    handle_application_status_changed,
)

logger = logging.getLogger(__name__)

_RETRY_BACKOFF_SECONDS = 10


def _get_handler(event_type: str):
    """Dynamic handler resolution (allows mock patches in tests)."""
    if event_type == "APPLICATION_CREATED":
        return handle_application_created
    if event_type == "APPLICATION_CV_UPDATED":
        return handle_application_cv_updated
    if event_type == "APPLICATION_STATUS_CHANGED":
        return handle_application_status_changed
    return None


async def consume_application_events() -> None:
    """Long-running coroutine consuming ``jobmatch.application-events`` indefinitely."""
    while True:
        consumer = AIOKafkaConsumer(
            settings.kafka_topic_application_events,
            bootstrap_servers=settings.kafka_bootstrap_servers,
            group_id=settings.kafka_consumer_group_id_application,
            auto_offset_reset="earliest",
            enable_auto_commit=False,
            value_deserializer=lambda raw: json.loads(raw.decode("utf-8")),
        )

        try:
            await consumer.start()
            logger.info(
                "[ApplicationEventsConsumer] Started. broker=%s topic=%s group=%s",
                settings.kafka_bootstrap_servers,
                settings.kafka_topic_application_events,
                settings.kafka_consumer_group_id_application,
            )

            async for msg in consumer:
                await _handle_message(consumer, msg)

        except asyncio.CancelledError:
            logger.info("[ApplicationEventsConsumer] Shutdown requested.")
            break

        except KafkaConnectionError as exc:
            logger.warning(
                "[ApplicationEventsConsumer] Kafka connection error: %s. Retrying in %ds…",
                exc,
                _RETRY_BACKOFF_SECONDS,
            )
            await asyncio.sleep(_RETRY_BACKOFF_SECONDS)

        except Exception as exc:
            logger.error(
                "[ApplicationEventsConsumer] Unexpected error: %s. Retrying in %ds…",
                exc,
                _RETRY_BACKOFF_SECONDS,
            )
            await asyncio.sleep(_RETRY_BACKOFF_SECONDS)

        finally:
            try:
                await consumer.stop()
                logger.info("[ApplicationEventsConsumer] Consumer stopped cleanly.")
            except Exception as stop_exc:
                logger.warning("[ApplicationEventsConsumer] Error stopping consumer: %s", stop_exc)


async def _handle_message(consumer: AIOKafkaConsumer, msg: object) -> None:
    """Dispatch a single Kafka message to the appropriate handler."""
    payload = getattr(msg, "value", {}) or {}
    partition = getattr(msg, "partition", "?")
    offset = getattr(msg, "offset", "?")

    event_type = payload.get("event_type") or payload.get("eventType") or ""

    logger.debug(
        "[ApplicationEventsConsumer] Received event_type=%r partition=%s offset=%s",
        event_type,
        partition,
        offset,
    )

    handler = _get_handler(event_type)
    if handler is None:
        logger.info(
            "[ApplicationEventsConsumer] Unknown event_type=%r – skipping (partition=%s offset=%s).",
            event_type,
            partition,
            offset,
        )
        await consumer.commit()
        return

    try:
        await handler(payload)
        logger.info(
            "[ApplicationEventsConsumer] Handled %r successfully (partition=%s offset=%s).",
            event_type,
            partition,
            offset,
        )
    except Exception as exc:
        logger.error(
            "[ApplicationEventsConsumer] Handler for %r raised: %s (partition=%s offset=%s). "
            "Committing offset to skip poison-pill message.",
            event_type,
            exc,
            partition,
            offset,
        )

    await consumer.commit()
