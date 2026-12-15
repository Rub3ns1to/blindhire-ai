"""Runtime configuration for BlindHire AI FastAPI BFF/proxy."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    n8n_webhook_url: str
    n8n_base_url: str
    ollama_base_url: str
    ollama_model: str
    openrouter_configured: bool
    openrouter_model: str
    sample_cvs_dir: Path
    redis_host: str
    redis_port: int
    redis_password: str
    redis_jobs_db: int
    max_batch_size: int
    batch_job_ttl: int
    batch_tmp_dir: Path


def load_settings() -> Settings:
    raw_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    openrouter_configured = bool(raw_key) and "tu_clave" not in raw_key.lower()

    default_samples = Path(__file__).resolve().parents[2] / "sample_cvs"
    samples_dir = Path(os.getenv("SAMPLE_CVS_DIR", str(default_samples)))

    return Settings(
        n8n_webhook_url=os.getenv(
            "N8N_WEBHOOK_URL", "http://n8n:5678/webhook/blindhire-screen"
        ).strip(),
        n8n_base_url=os.getenv("N8N_BASE_URL", "http://n8n:5678").strip().rstrip("/"),
        ollama_base_url=os.getenv(
            "OLLAMA_BASE_URL", "http://host.docker.internal:11434"
        )
        .strip()
        .rstrip("/"),
        ollama_model=os.getenv("OLLAMA_MODEL", "qwen3.5:4b").strip(),
        openrouter_configured=openrouter_configured,
        openrouter_model=os.getenv(
            "OPENROUTER_MODEL", "openai/gpt-4o-mini"
        ).strip(),
        sample_cvs_dir=samples_dir,
        redis_host=os.getenv("REDIS_HOST", "redis").strip(),
        redis_port=int(os.getenv("REDIS_PORT", "6379")),
        redis_password=os.getenv("REDIS_PASSWORD", "").strip(),
        redis_jobs_db=int(os.getenv("REDIS_JOBS_DB", "1")),
        max_batch_size=int(os.getenv("MAX_BATCH_SIZE", "100")),
        batch_job_ttl=int(os.getenv("BATCH_JOB_TTL", "86400")),
        batch_tmp_dir=Path(os.getenv("BATCH_TMP_DIR", "/tmp/blindhire_batches")),
    )
