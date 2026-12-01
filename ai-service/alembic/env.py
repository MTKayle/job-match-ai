from __future__ import annotations

import asyncio
from logging.config import fileConfig

import app.db.models  # noqa: F401
from alembic import context
from app.core.config import settings
from app.db.base import Base
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

config = context.config
config.set_main_option("sqlalchemy.url", settings.database_url)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


AI_MANAGED_TABLES = {
    "candidate_profile_embeddings",
    "cv_embeddings",
    "job_embeddings",
    "recommendation_results",
    "application_matches",
    "candidate_job_insights",
    "recruiter_application_screenings",
    "alembic_version",
}


def include_object(object, name, type_, reflected, compare_to):
    """Ensure Alembic ONLY inspects and modifies AI-service owned tables,
    completely ignoring business tables managed by Flyway.
    """
    if type_ == "table":
        return name in AI_MANAGED_TABLES

    if type_ in ("index", "column", "unique_constraint", "foreign_key_constraint"):
        table = getattr(object, "table", None)
        if table is not None:
            table_name = getattr(table, "name", None)
            if table_name and table_name not in AI_MANAGED_TABLES:
                return False

    return True


def run_migrations_offline() -> None:
    context.configure(
        url=settings.database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
        include_object=include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
