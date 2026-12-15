"""Background batch screening worker backed by Redis DB 1.

Runs sequentially against n8n (1 CV at a time) so local Ollama never saturates,
randomizes evaluation order to eliminate filename/drop-order correlation, deletes
temporary PDFs immediately after anonymization, and persists live progress + ETA
in Redis so recruiters can close or refresh the browser at any time.
"""

from __future__ import annotations

import asyncio
import json
import random
import shutil
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import redis.asyncio as aioredis

from app.config import Settings

DEFAULT_SECONDS_PER_CV = 20.0
RECENT_JOBS_KEY = "blindhire:jobs:recent"
MAX_RECENT_JOBS = 20


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class StagedBatchItem:
    kind: str  # "pdf" | "text"
    original_filename: str
    content_bytes: bytes | None = None
    text_content: str = ""


class BatchManager:
    """Manages asynchronous background CV screening batches in Redis DB 1."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._redis: aioredis.Redis | None = None
        self._queue: asyncio.Queue[str] = asyncio.Queue()
        self._worker_task: asyncio.Task[None] | None = None
        self._memory_jobs: dict[str, dict[str, Any]] = {}
        self._recent_ids: list[str] = []
        self._manifests: dict[str, list[dict[str, Any]]] = {}
        self._cancel_flags: set[str] = set()

    async def start(self) -> None:
        try:
            client = aioredis.Redis(
                host=self.settings.redis_host,
                port=self.settings.redis_port,
                password=self.settings.redis_password or None,
                db=self.settings.redis_jobs_db,
                decode_responses=True,
                socket_connect_timeout=3,
            )
            await client.ping()
            self._redis = client
        except Exception:
            self._redis = None

        self.settings.batch_tmp_dir.mkdir(parents=True, exist_ok=True)
        if self._worker_task is None or self._worker_task.done():
            self._worker_task = asyncio.create_task(self._worker_loop())

    async def stop(self) -> None:
        if self._worker_task is not None:
            self._worker_task.cancel()
            try:
                await self._worker_task
            except asyncio.CancelledError:
                pass
            self._worker_task = None

        if self._redis is not None:
            await self._redis.aclose()
            self._redis = None

    async def ping_redis(self) -> bool:
        if self._redis is None:
            return False
        try:
            return bool(await self._redis.ping())
        except Exception:
            return False

    def _job_key(self, job_id: str) -> str:
        return f"blindhire:job:{job_id}"

    async def _save_job(self, job: dict[str, Any]) -> None:
        job_id = job["job_id"]
        self._memory_jobs[job_id] = job
        if self._redis is not None:
            try:
                await self._redis.set(
                    self._job_key(job_id),
                    json.dumps(job, ensure_ascii=False),
                    ex=self.settings.batch_job_ttl,
                )
            except Exception:
                pass

    async def _register_recent(self, job_id: str) -> None:
        self._recent_ids = [job_id] + [j for j in self._recent_ids if j != job_id]
        self._recent_ids = self._recent_ids[:MAX_RECENT_JOBS]
        if self._redis is not None:
            try:
                await self._redis.lrem(RECENT_JOBS_KEY, 0, job_id)
                await self._redis.lpush(RECENT_JOBS_KEY, job_id)
                await self._redis.ltrim(RECENT_JOBS_KEY, 0, MAX_RECENT_JOBS - 1)
                await self._redis.expire(RECENT_JOBS_KEY, self.settings.batch_job_ttl)
            except Exception:
                pass

    async def get_job(
        self, job_id: str, include_results: bool = True
    ) -> dict[str, Any] | None:
        job: dict[str, Any] | None = None
        if self._redis is not None:
            try:
                raw = await self._redis.get(self._job_key(job_id))
                if raw:
                    job = json.loads(raw)
            except Exception:
                job = None

        if job is None:
            job = self._memory_jobs.get(job_id)

        if job is None:
            return None

        if include_results:
            return job
        return {k: v for k, v in job.items() if k != "results"}

    async def list_jobs(
        self, offer_id: str | None = None, include_results: bool = False
    ) -> list[dict[str, Any]]:
        ids: list[str] = []
        if self._redis is not None:
            try:
                ids = await self._redis.lrange(RECENT_JOBS_KEY, 0, MAX_RECENT_JOBS - 1)
            except Exception:
                ids = list(self._recent_ids)
        else:
            ids = list(self._recent_ids)

        jobs: list[dict[str, Any]] = []
        for jid in ids:
            job = await self.get_job(jid, include_results=include_results)
            if job is None:
                continue
            if offer_id and job.get("offer_id") != offer_id:
                continue
            jobs.append(job)
        return jobs

    async def cancel_job(self, job_id: str) -> dict[str, Any] | None:
        job = await self.get_job(job_id, include_results=True)
        if job is None:
            return None

        self._cancel_flags.add(job_id)
        job["cancel_requested"] = True
        if job["status"] == "queued":
            job["status"] = "cancelled"
            job["finished_at"] = _now_iso()
            job["eta_seconds"] = 0
            shutil.rmtree(self.settings.batch_tmp_dir / job_id, ignore_errors=True)
            self._manifests.pop(job_id, None)
        await self._save_job(job)
        return job

    async def create_batch(
        self,
        *,
        offer_id: str,
        offer_title: str,
        job_offer: str,
        evaluator_mode: str,
        items: list[StagedBatchItem],
    ) -> dict[str, Any]:
        if not items:
            raise ValueError("Debes incluir al menos 1 CV para procesar.")
        if len(items) > self.settings.max_batch_size:
            raise ValueError(
                f"El límite máximo por lote es de {self.settings.max_batch_size} CVs."
            )

        job_id = f"batch_{uuid.uuid4().hex[:10]}"
        job_dir = self.settings.batch_tmp_dir / job_id
        job_dir.mkdir(parents=True, exist_ok=True)

        # Randomize processing order so upload order never leaks identity
        shuffled = list(items)
        random.shuffle(shuffled)

        manifest: list[dict[str, Any]] = []
        public_items: list[dict[str, Any]] = []

        for idx, staged in enumerate(shuffled, start=1):
            ext = "pdf" if staged.kind == "pdf" else "txt"
            temp_path = job_dir / f"item_{idx:03d}.{ext}"
            if staged.kind == "pdf" and staged.content_bytes is not None:
                temp_path.write_bytes(staged.content_bytes)
            else:
                temp_path.write_text(staged.text_content, encoding="utf-8")

            manifest.append(
                {
                    "index": idx,
                    "kind": staged.kind,
                    "temp_path": str(temp_path),
                    "original_filename": staged.original_filename,
                }
            )
            public_items.append(
                {
                    "index": idx,
                    "label": f"Documento #{idx}",
                    "kind": staged.kind,
                    "status": "pending",
                }
            )

        self._manifests[job_id] = manifest
        total = len(manifest)

        job: dict[str, Any] = {
            "job_id": job_id,
            "offer_id": offer_id,
            "offer_title": offer_title or "Oferta actual",
            "job_offer": job_offer,
            "evaluator_mode": evaluator_mode or "auto",
            "status": "queued",
            "cancel_requested": False,
            "created_at": _now_iso(),
            "started_at": None,
            "finished_at": None,
            "total": total,
            "processed": 0,
            "completed": 0,
            "errors": 0,
            "progress_pct": 0,
            "elapsed_seconds": 0,
            "avg_seconds_per_cv": round(DEFAULT_SECONDS_PER_CV, 1),
            "eta_seconds": int(total * DEFAULT_SECONDS_PER_CV),
            "items": public_items,
            "results": [],
            "error_messages": [],
        }

        await self._save_job(job)
        await self._register_recent(job_id)
        await self._queue.put(job_id)
        return job

    async def _worker_loop(self) -> None:
        while True:
            job_id = await self._queue.get()
            try:
                await self._process_job(job_id)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                job = await self.get_job(job_id, include_results=True)
                if job is not None:
                    job["status"] = "failed"
                    job["finished_at"] = _now_iso()
                    job["eta_seconds"] = 0
                    job.setdefault("error_messages", []).append(str(exc))
                    await self._save_job(job)
            finally:
                self._queue.task_done()

    async def _process_job(self, job_id: str) -> None:
        job = await self.get_job(job_id, include_results=True)
        manifest = self._manifests.get(job_id)
        if job is None or not manifest:
            shutil.rmtree(self.settings.batch_tmp_dir / job_id, ignore_errors=True)
            return

        if job_id in self._cancel_flags or job.get("cancel_requested"):
            job["status"] = "cancelled"
            job["finished_at"] = _now_iso()
            job["eta_seconds"] = 0
            await self._save_job(job)
            shutil.rmtree(self.settings.batch_tmp_dir / job_id, ignore_errors=True)
            self._manifests.pop(job_id, None)
            self._cancel_flags.discard(job_id)
            return

        job["status"] = "running"
        job["started_at"] = _now_iso()
        await self._save_job(job)

        start_ts = time.monotonic()
        total = len(manifest)

        try:
            async with httpx.AsyncClient(timeout=180.0) as client:
                for pos, entry in enumerate(manifest):
                    latest = await self.get_job(job_id, include_results=False)
                    if (
                        job_id in self._cancel_flags
                        or (latest and latest.get("cancel_requested"))
                    ):
                        job["status"] = "cancelled"
                        job["cancel_requested"] = True
                        break

                    job["items"][pos]["status"] = "processing"
                    await self._save_job(job)

                    temp_path = Path(entry["temp_path"])
                    try:
                        if entry["kind"] == "pdf":
                            pdf_bytes = temp_path.read_bytes()
                            resp = await client.post(
                                self.settings.n8n_webhook_url,
                                data={
                                    "job_offer": job["job_offer"],
                                    "evaluator_mode": job["evaluator_mode"],
                                },
                                files={
                                    "file": (
                                        f"cv_{entry['index']:03d}.pdf",
                                        pdf_bytes,
                                        "application/pdf",
                                    )
                                },
                            )
                        else:
                            cv_text = temp_path.read_text(encoding="utf-8")
                            resp = await client.post(
                                self.settings.n8n_webhook_url,
                                json={
                                    "cv_text": cv_text,
                                    "job_offer": job["job_offer"],
                                    "evaluator_mode": job["evaluator_mode"],
                                },
                            )

                        if resp.status_code == 404:
                            raise RuntimeError(
                                "Webhook de n8n no encontrado (404). Activa el flujo en n8n."
                            )
                        if resp.status_code >= 400:
                            raise RuntimeError(
                                f"Error {resp.status_code} en n8n: {resp.text[:220]}"
                            )

                        payload = resp.json()
                        # Compact raw_preview to keep Redis & localStorage lean for 100+ CVs
                        local_in = payload.get("local_input")
                        if isinstance(local_in, dict):
                            local_in.pop("raw_preview", None)
                        payload["source_filename"] = entry["original_filename"]
                        payload["evaluated_at"] = payload.get("timestamp") or _now_iso()

                        job["results"].append(payload)
                        job["completed"] += 1
                        job["items"][pos]["status"] = "done"
                    except Exception as exc:
                        job["errors"] += 1
                        job["items"][pos]["status"] = "error"
                        job["error_messages"].append(
                            f"Documento #{entry['index']}: {exc}"
                        )
                    finally:
                        # RGPD data minimization: delete temp file immediately after processing
                        temp_path.unlink(missing_ok=True)

                    job["processed"] += 1
                    elapsed = max(0.1, time.monotonic() - start_ts)
                    avg = elapsed / job["processed"]
                    remaining = max(0, total - job["processed"])
                    job["elapsed_seconds"] = round(elapsed, 1)
                    job["avg_seconds_per_cv"] = round(avg, 1)
                    job["eta_seconds"] = int(round(avg * remaining))
                    job["progress_pct"] = int(round((job["processed"] / total) * 100))
                    await self._save_job(job)

            if job["status"] != "cancelled":
                job["status"] = "completed"
            job["finished_at"] = _now_iso()
            job["eta_seconds"] = 0
            job["elapsed_seconds"] = round(time.monotonic() - start_ts, 1)
            await self._save_job(job)
        finally:
            shutil.rmtree(self.settings.batch_tmp_dir / job_id, ignore_errors=True)
            self._manifests.pop(job_id, None)
            self._cancel_flags.discard(job_id)
