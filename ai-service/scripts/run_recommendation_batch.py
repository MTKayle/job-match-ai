"""CLI Script to trigger batch recommendation refresh.

Usage:
    python scripts/run_recommendation_batch.py [--days-active 30] [--top-k 50] [--batch-size 200]

Can be run via cron (e.g. 0 2 * * * /path/to/python scripts/run_recommendation_batch.py).
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import sys

from app.db.session import SessionLocal
from app.services.recommendation_batch_service import run_batch_recommendation_refresh

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("run_recommendation_batch")


async def main() -> None:
    parser = argparse.ArgumentParser(description="Run offline batch recommendation refresh.")
    parser.add_argument(
        "--days-active",
        type=int,
        default=30,
        help="Filter candidates active within last N days (default: 30, 0 to scan all)",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=50,
        help="Number of recommendations per candidate (default: 50)",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=200,
        help="Candidate commit chunk size (default: 200)",
    )

    args = parser.parse_args()

    logger.info("Initializing DB session for recommendation batch run…")
    async with SessionLocal() as db:
        result = await run_batch_recommendation_refresh(
            db=db,
            days_active=args.days_active,
            top_k=args.top_k,
            batch_size=args.batch_size,
        )

    logger.info("Batch Recommendation Run Complete: %s", result)


if __name__ == "__main__":
    asyncio.run(main())
