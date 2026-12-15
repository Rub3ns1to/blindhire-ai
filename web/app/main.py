"""FastAPI BFF / Proxy for BlindHire AI.

Serves the static Tailwind + modular JS frontend, imports public LinkedIn job
postings, manages Redis-backed background CV screening batches (up to 100 CVs),
and proxies single screening requests to the internal n8n webhook.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
import html
import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.batch_worker import BatchManager, StagedBatchItem
from app.config import load_settings

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
SETTINGS = load_settings()
BATCH_MANAGER = BatchManager(SETTINGS)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await BATCH_MANAGER.start()
    try:
        yield
    finally:
        await BATCH_MANAGER.stop()


app = FastAPI(
    title="BlindHire AI",
    description="Cribado de CVs ciegos con IA Híbrida (Local + Cloud) y RGPD",
    version="2.1.0",
    lifespan=lifespan,
)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


def _html_to_clean_text(fragment: str) -> str:
    """Convert an HTML fragment into readable plain text with bullet points."""
    if not fragment:
        return ""
    text = re.sub(r"(?i)<br\s*/?>", "\n", fragment)
    text = re.sub(r"(?i)</(p|div|h[1-6]|section)>", "\n\n", text)
    text = re.sub(r"(?i)<li[^>]*>", "- ", text)
    text = re.sub(r"(?i)</li>", "\n", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    lines = [line.strip() for line in text.splitlines()]
    cleaned = "\n".join(lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def _extract_linkedin_job_id(url: str) -> str | None:
    for pattern in (
        r"/jobs/view/(?:[^/?#]+-)?(\d+)",
        r"[?&]currentJobId=(\d+)",
        r"/jobPosting/(\d+)",
    ):
        m = re.search(pattern, url)
        if m:
            return m.group(1)
    return None


def _parse_linkedin_html(raw_html: str) -> dict[str, str]:
    """Extract job title, company, location and description from public LinkedIn HTML."""
    title = ""
    company = ""
    location = ""
    description = ""

    for match in re.finditer(
        r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
        raw_html,
        re.DOTALL | re.IGNORECASE,
    ):
        raw_json = html.unescape(match.group(1)).strip()
        try:
            data = json.loads(raw_json)
        except ValueError:
            continue
        items = data if isinstance(data, list) else [data]
        for item in items:
            if isinstance(item, dict) and item.get("@type") == "JobPosting":
                title = str(item.get("title") or "").strip()
                org = item.get("hiringOrganization")
                if isinstance(org, dict):
                    company = str(org.get("name") or "").strip()
                loc = item.get("jobLocation")
                if isinstance(loc, dict):
                    addr = loc.get("address")
                    if isinstance(addr, dict):
                        parts = [
                            str(addr.get("addressLocality") or "").strip(),
                            str(addr.get("addressCountry") or "").strip(),
                        ]
                        location = ", ".join(p for p in parts if p)
                raw_desc = str(item.get("description") or "").strip()
                description = _html_to_clean_text(raw_desc)
                if title or description:
                    break
        if title or description:
            break

    if not title:
        for pat in (
            r'<h1[^>]*class=["\'][^"\']*top-card-layout__title[^"\']*["\'][^>]*>(.*?)</h1>',
            r'<h2[^>]*class=["\'][^"\']*top-card-layout__title[^"\']*["\'][^>]*>(.*?)</h2>',
            r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)["\']',
        ):
            m = re.search(pat, raw_html, re.DOTALL | re.IGNORECASE)
            if m:
                title = _html_to_clean_text(m.group(1))
                break

    if not company:
        m = re.search(
            r'<a[^>]*class=["\'][^"\']*topcard__org-name-link[^"\']*["\'][^>]*>(.*?)</a>',
            raw_html,
            re.DOTALL | re.IGNORECASE,
        )
        if m:
            company = _html_to_clean_text(m.group(1))

    if not location:
        m = re.search(
            r'<span[^>]*class=["\'][^"\']*topcard__flavor--bullet[^"\']*["\'][^>]*>(.*?)</span>',
            raw_html,
            re.DOTALL | re.IGNORECASE,
        )
        if m:
            location = _html_to_clean_text(m.group(1))

    if not description:
        for pat in (
            r'<div[^>]*class=["\'][^"\']*show-more-less-html__markup[^"\']*["\'][^>]*>(.*?)</div>',
            r'<div[^>]*class=["\'][^"\']*description__text[^"\']*["\'][^>]*>(.*?)</div>',
        ):
            m = re.search(pat, raw_html, re.DOTALL | re.IGNORECASE)
            if m:
                description = _html_to_clean_text(m.group(1))
                break

    return {
        "title": title,
        "company": company,
        "location": location,
        "description": description,
    }


@app.get("/", include_in_schema=False)
async def serve_index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
async def health_check() -> dict[str, Any]:
    """Probe n8n, Redis job queue, and host Ollama status without exposing API keys."""
    settings = load_settings()

    n8n_ok = False
    ollama_ok = False
    ollama_model_ready = False
    redis_ok = await BATCH_MANAGER.ping_redis()

    async with httpx.AsyncClient(timeout=4.0) as client:
        try:
            resp = await client.get(f"{settings.n8n_base_url}/healthz")
            n8n_ok = resp.status_code < 400
        except httpx.HTTPError:
            n8n_ok = False

        try:
            resp = await client.get(f"{settings.ollama_base_url}/api/tags")
            if resp.status_code == 200:
                ollama_ok = True
                models = resp.json().get("models", [])
                target = settings.ollama_model.lower()
                ollama_model_ready = any(
                    str(m.get("name", "")).lower().startswith(target)
                    for m in models
                    if isinstance(m, dict)
                )
        except httpx.HTTPError:
            ollama_ok = False

    return {
        "status": "ok",
        "n8n": {"reachable": n8n_ok},
        "redis_queue": {"reachable": redis_ok, "db": settings.redis_jobs_db},
        "max_batch_size": settings.max_batch_size,
        "ollama": {
            "reachable": ollama_ok,
            "model": settings.ollama_model,
            "model_ready": ollama_model_ready,
        },
        "cloud": {
            "openrouter_configured": settings.openrouter_configured,
            "model": settings.openrouter_model,
            "active_mode": (
                "hybrid_cloud" if settings.openrouter_configured else "local_fallback"
            ),
        },
    }


@app.get("/api/samples")
async def list_sample_cvs() -> dict[str, list[dict[str, str]]]:
    """Return fictional sample CVs stored in sample_cvs/ for 1-click demos."""
    settings = load_settings()
    samples: list[dict[str, str]] = []

    if settings.sample_cvs_dir.is_dir():
        for txt_path in sorted(settings.sample_cvs_dir.glob("*.txt")):
            content = txt_path.read_text(encoding="utf-8").strip()
            first_lines = [
                line.strip() for line in content.splitlines() if line.strip()
            ]
            name = first_lines[0] if first_lines else txt_path.stem
            role = first_lines[1] if len(first_lines) > 1 else "CV de muestra"
            samples.append(
                {
                    "id": txt_path.stem,
                    "filename": txt_path.name,
                    "title": f"{name} — {role}",
                    "content": content,
                }
            )

    return {"samples": samples}


@app.post("/api/import-linkedin")
async def import_linkedin_offer(request: Request) -> JSONResponse:
    """Fetch public LinkedIn job posting metadata without bypassing auth/CAPTCHA."""
    try:
        body = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Cuerpo JSON inválido.") from exc

    raw_url = str(body.get("url", "")).strip()
    if not raw_url:
        raise HTTPException(
            status_code=400, detail="Pega una URL válida de oferta de LinkedIn."
        )

    parsed_url = urlparse(raw_url)
    host = (parsed_url.hostname or "").lower()
    if parsed_url.scheme not in ("http", "https") or not (
        host == "linkedin.com" or host.endswith(".linkedin.com")
    ):
        raise HTTPException(
            status_code=400,
            detail="La URL debe pertenecer a linkedin.com (ej. https://www.linkedin.com/jobs/view/...).",
        )

    job_id = _extract_linkedin_job_id(raw_url)
    candidate_urls: list[str] = []
    if job_id:
        candidate_urls.append(
            f"https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{job_id}"
        )
        candidate_urls.append(f"https://www.linkedin.com/jobs/view/{job_id}/")
    else:
        candidate_urls.append(raw_url)

    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        ),
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }

    extracted: dict[str, str] = {}
    blocked_or_auth = False

    try:
        async with httpx.AsyncClient(
            timeout=12.0, follow_redirects=True, headers=headers
        ) as client:
            for target_url in candidate_urls:
                resp = await client.get(target_url)
                final_url = str(resp.url).lower()
                if (
                    resp.status_code in (403, 429, 999)
                    or "authwall" in final_url
                    or "/login" in final_url
                ):
                    blocked_or_auth = True
                    continue
                if resp.status_code >= 400:
                    continue

                data = _parse_linkedin_html(resp.text)
                if data.get("description") or data.get("title"):
                    extracted = data
                    break
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=(
                f"No se pudo conectar con LinkedIn ({exc}). "
                "Copia y pega el texto de la oferta directamente en el cuadro."
            ),
        ) from exc

    if not extracted or (
        not extracted.get("description") and not extracted.get("title")
    ):
        msg = (
            "LinkedIn restringió el acceso público a esta oferta (o requiere sesión). "
            "Copia y pega la descripción de la oferta directamente en el formulario."
            if blocked_or_auth
            else "No se pudo extraer el contenido de esa URL de LinkedIn. Copia y pega la descripción de la oferta manualmente."
        )
        raise HTTPException(status_code=422, detail=msg)

    return JSONResponse(
        content={
            "title": extracted.get("title") or "Oferta importada de LinkedIn",
            "company": extracted.get("company") or "",
            "location": extracted.get("location") or "",
            "description": extracted.get("description") or "",
            "source_url": raw_url,
        }
    )


@app.post("/api/batches")
async def create_batch_job(request: Request) -> JSONResponse:
    """Enqueue up to 100 CVs (PDFs + texts) for background blind screening."""
    settings = load_settings()
    form = await request.form()

    offer_id = str(form.get("offer_id", "default")).strip() or "default"
    offer_title = str(form.get("offer_title", "Oferta actual")).strip() or "Oferta actual"
    job_offer = str(form.get("job_offer", "")).strip()
    evaluator_mode = str(form.get("evaluator_mode", "auto")).strip() or "auto"

    if not job_offer:
        raise HTTPException(
            status_code=400,
            detail="Debes configurar la descripción de la oferta antes de enviar el lote.",
        )

    staged_items: list[StagedBatchItem] = []

    for uploaded in form.getlist("files"):
        if not hasattr(uploaded, "read"):
            continue
        raw_bytes = await uploaded.read()
        if not raw_bytes:
            continue
        filename = getattr(uploaded, "filename", "") or "cv.pdf"
        if not filename.lower().endswith(".pdf"):
            raise HTTPException(
                status_code=400,
                detail=f"Archivo '{filename}' no válido: solo se admiten PDFs.",
            )
        if len(raw_bytes) > 10 * 1024 * 1024:
            raise HTTPException(
                status_code=400,
                detail=f"El archivo '{filename}' supera el límite de 10 MB.",
            )
        staged_items.append(
            StagedBatchItem(
                kind="pdf",
                original_filename=filename,
                content_bytes=raw_bytes,
            )
        )

    raw_texts = str(form.get("text_items", "")).strip()
    if raw_texts:
        try:
            parsed_texts = json.loads(raw_texts)
        except ValueError as exc:
            raise HTTPException(
                status_code=400, detail="Formato inválido en text_items."
            ) from exc

        if isinstance(parsed_texts, list):
            for entry in parsed_texts:
                if not isinstance(entry, dict):
                    continue
                content = str(entry.get("content", "")).strip()
                if not content:
                    continue
                label = str(entry.get("label", "cv_texto.txt")).strip() or "cv_texto.txt"
                staged_items.append(
                    StagedBatchItem(
                        kind="text",
                        original_filename=label,
                        text_content=content,
                    )
                )

    if not staged_items:
        raise HTTPException(
            status_code=400,
            detail="Añade al menos un CV (PDF o texto) antes de iniciar el lote.",
        )

    if len(staged_items) > settings.max_batch_size:
        raise HTTPException(
            status_code=400,
            detail=f"El máximo por lote es de {settings.max_batch_size} CVs.",
        )

    job = await BATCH_MANAGER.create_batch(
        offer_id=offer_id,
        offer_title=offer_title,
        job_offer=job_offer,
        evaluator_mode=evaluator_mode,
        items=staged_items,
    )
    return JSONResponse(status_code=202, content=job)


@app.get("/api/batches")
async def list_batches(
    offer_id: str | None = Query(default=None),
    include_results: bool = Query(default=False),
) -> dict[str, list[dict[str, Any]]]:
    jobs = await BATCH_MANAGER.list_jobs(
        offer_id=offer_id, include_results=include_results
    )
    return {"batches": jobs}


@app.get("/api/batches/{job_id}")
async def get_batch_status(job_id: str) -> dict[str, Any]:
    job = await BATCH_MANAGER.get_job(job_id, include_results=True)
    if job is None:
        raise HTTPException(status_code=404, detail="Lote no encontrado o expirado.")
    return job


@app.post("/api/batches/{job_id}/cancel")
async def cancel_batch_job(job_id: str) -> dict[str, Any]:
    job = await BATCH_MANAGER.cancel_job(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Lote no encontrado.")
    return job


@app.post("/api/screen")
async def screen_candidate(request: Request) -> JSONResponse:
    """Forward single PDF upload or text CV + job offer to n8n BlindHire webhook."""
    settings = load_settings()
    content_type = request.headers.get("content-type", "")

    cv_text = ""
    job_offer = ""
    evaluator_mode = "auto"
    pdf_bytes: bytes | None = None
    pdf_filename = "cv.pdf"

    if "multipart/form-data" in content_type:
        form = await request.form()
        job_offer = str(form.get("job_offer", "")).strip()
        cv_text = str(form.get("cv_text", "")).strip()
        evaluator_mode = str(form.get("evaluator_mode", "auto")).strip() or "auto"
        uploaded = form.get("file")

        if uploaded is not None and hasattr(uploaded, "read"):
            raw_bytes = await uploaded.read()
            if raw_bytes:
                filename = getattr(uploaded, "filename", "") or "cv.pdf"
                if not filename.lower().endswith(".pdf"):
                    raise HTTPException(
                        status_code=400,
                        detail="Solo se admiten archivos en formato PDF.",
                    )
                if len(raw_bytes) > 10 * 1024 * 1024:
                    raise HTTPException(
                        status_code=400,
                        detail="El archivo PDF supera el límite de 10 MB.",
                    )
                pdf_bytes = raw_bytes
                pdf_filename = filename
    else:
        try:
            body = await request.json()
        except Exception as exc:
            raise HTTPException(
                status_code=400, detail="Cuerpo JSON inválido."
            ) from exc

        cv_text = str(body.get("cv_text", "")).strip()
        job_offer = str(body.get("job_offer", "")).strip()
        evaluator_mode = str(body.get("evaluator_mode", "auto")).strip() or "auto"

    if not job_offer:
        raise HTTPException(
            status_code=400,
            detail="Debes seleccionar o escribir una descripción de oferta de empleo.",
        )

    if pdf_bytes is None and not cv_text:
        raise HTTPException(
            status_code=400,
            detail="Sube un CV en PDF o pega el texto del CV antes de analizar.",
        )

    try:
        async with httpx.AsyncClient(timeout=180.0) as client:
            if pdf_bytes is not None:
                n8n_resp = await client.post(
                    settings.n8n_webhook_url,
                    data={
                        "job_offer": job_offer,
                        "evaluator_mode": evaluator_mode,
                    },
                    files={
                        "file": (pdf_filename, pdf_bytes, "application/pdf"),
                    },
                )
            else:
                n8n_resp = await client.post(
                    settings.n8n_webhook_url,
                    json={
                        "cv_text": cv_text,
                        "job_offer": job_offer,
                        "evaluator_mode": evaluator_mode,
                    },
                )
    except httpx.ConnectError as exc:
        raise HTTPException(
            status_code=502,
            detail=(
                "No se pudo conectar con n8n en la red interna. "
                "Comprueba que el contenedor 'blindhire-n8n' está levantado."
            ),
        ) from exc
    except httpx.ReadTimeout as exc:
        raise HTTPException(
            status_code=504,
            detail=(
                "Tiempo de espera agotado al procesar con Ollama/n8n. "
                "Verifica que qwen3.5:4b está cargado en Ollama."
            ),
        ) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502, detail=f"Error al comunicar con n8n: {exc}"
        ) from exc

    if n8n_resp.status_code == 404:
        raise HTTPException(
            status_code=502,
            detail=(
                "Webhook de n8n no encontrado (404). Asegúrate de que el flujo "
                "workflows/blindhire_workflow.json está importado y activo en n8n."
            ),
        )

    if n8n_resp.status_code >= 400:
        detail_msg = n8n_resp.text[:500]
        raise HTTPException(
            status_code=502,
            detail=f"n8n devolvió error {n8n_resp.status_code}: {detail_msg}",
        )

    try:
        payload = n8n_resp.json()
    except ValueError as exc:
        raise HTTPException(
            status_code=502,
            detail="n8n devolvió una respuesta no válida (no JSON).",
        ) from exc

    return JSONResponse(content=payload)
