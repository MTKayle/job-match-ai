"""Async Kafka consumer for ``jobmatch.job-events`` topic.

Lifecycle
---------
- Started as an ``asyncio`` background task during FastAPI ``startup``.
- Gracefully cancelled during FastAPI ``shutdown`` (consumer.stop() is called).

Message routing
---------------
Each incoming message is inspected for the ``event_type`` field:
  - ``JOB_PUBLISHED``  → ``job_event_handler.handle_job_published()``
  - ``JOB_UPDATED``    → ``job_event_handler.handle_job_updated()``
  - anything else      → logged and skipped (forward-compatible)

Fault tolerance
---------------
- ``auto_offset_reset="earliest"`` — on first startup, consume queued events without dropping them.
- ``enable_auto_commit=False``    — manual commit after successful processing.
- On per-message handler errors   — logs the error and commits anyway to avoid
  infinite retry loops for poison-pill messages.  A dead-letter queue could be
  added here for production hardening.
- On Kafka connection errors      — the coroutine sleeps and retries so that
  the rest of the application (REST API) keeps working even if Kafka is
  temporarily unavailable.
"""

from __future__ import annotations

import asyncio
import json
import logging

from aiokafka import AIOKafkaConsumer
from aiokafka.errors import KafkaConnectionError  # type: ignore[attr-defined]

from app.core.config import settings
from app.kafka.job_event_handler import handle_job_published, handle_job_updated

logger = logging.getLogger(__name__)

def _get_handler(event_type: str):
    if event_type == "JOB_PUBLISHED":
        return handle_job_published
    if event_type == "JOB_UPDATED":
        return handle_job_updated
    return None


# Back-off seconds on Kafka connection error before retrying
_RETRY_BACKOFF_SECONDS = 10


async def consume_job_events() -> None:
    """Long-running coroutine that consumes ``jobmatch.job-events`` indefinitely.

    Should be launched as an ``asyncio`` Task from the FastAPI ``lifespan``
    context so it runs in the background while the HTTP server is serving
    requests.
    """
    while True:  # outer retry loop – reconnects if Kafka is temporarily down
        consumer = AIOKafkaConsumer(
            settings.kafka_topic_job_events,
            bootstrap_servers=settings.kafka_bootstrap_servers,
            group_id=settings.kafka_consumer_group_id,
            auto_offset_reset="earliest",
            enable_auto_commit=False,
            value_deserializer=lambda raw: json.loads(raw.decode("utf-8")),
        )

        try:
            await consumer.start()
            logger.info(
                "[JobEventsConsumer] Started. broker=%s topic=%s group=%s",
                settings.kafka_bootstrap_servers,
                settings.kafka_topic_job_events,
                settings.kafka_consumer_group_id,
            )

            async for msg in consumer:
                await _handle_message(consumer, msg)

        except asyncio.CancelledError:
            # Graceful shutdown — FastAPI lifespan is ending
            logger.info("[JobEventsConsumer] Shutdown requested.")
            break

        except KafkaConnectionError as exc:
            logger.warning(
                "[JobEventsConsumer] Kafka connection error: %s. "
                "Retrying in %ds…",
                exc,
                _RETRY_BACKOFF_SECONDS,
            )
            await asyncio.sleep(_RETRY_BACKOFF_SECONDS)

        except Exception as exc:
            logger.error(
                "[JobEventsConsumer] Unexpected error: %s. Retrying in %ds…",
                exc,
                _RETRY_BACKOFF_SECONDS,
            )
            await asyncio.sleep(_RETRY_BACKOFF_SECONDS)

        finally:
            try:
                await consumer.stop()
                logger.info("[JobEventsConsumer] Consumer stopped cleanly.")
            except Exception as stop_exc:
                logger.warning("[JobEventsConsumer] Error stopping consumer: %s", stop_exc)


async def _handle_message(consumer: AIOKafkaConsumer, msg: object) -> None:
    """Dispatch a single Kafka message to the appropriate handler.

    Args:
        consumer: The active AIOKafkaConsumer (used to commit offset).
        msg:      The ``ConsumerRecord`` received from Kafka.
    """
    payload = getattr(msg, "value", {}) or {}
    partition = getattr(msg, "partition", "?")
    offset = getattr(msg, "offset", "?")

    event_type = (
        payload.get("event_type")
        or payload.get("eventType")
        or ""
    )

    logger.debug(
        "[JobEventsConsumer] Received event_type=%r partition=%s offset=%s",
        event_type,
        partition,
        offset,
    )

    handler = _get_handler(event_type)
    if handler is None:
        logger.info(
            "[JobEventsConsumer] Unknown event_type=%r – skipping (partition=%s offset=%s).",
            event_type,
            partition,
            offset,
        )
        await consumer.commit()
        return

    try:
        await handler(payload)
        logger.info(
            "[JobEventsConsumer] Handled %r successfully (partition=%s offset=%s).",
            event_type,
            partition,
            offset,
        )
    except Exception as exc:
        # Log but do NOT re-raise — commit anyway to avoid infinite replay.
        # TODO: send to dead-letter topic in production for manual inspection.
        logger.error(
            "[JobEventsConsumer] Handler for %r raised: %s (partition=%s offset=%s). "
            "Committing offset to skip poison-pill message.",
            event_type,
            exc,
            partition,
            offset,
        )

    # Manual commit after successful handling (or after giving up on poison-pill)
    await consumer.commit()
