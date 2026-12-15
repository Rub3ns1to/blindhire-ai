/**
 * HTTP client wrapper against FastAPI BFF (/api/health, /api/samples, /api/import-linkedin, /api/batches).
 */

export async function fetchHealth() {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error(`Error al consultar /api/health (${res.status})`);
  }
  return res.json();
}

export async function fetchSamples() {
  const res = await fetch('/api/samples');
  if (!res.ok) {
    throw new Error(`Error al cargar muestras (${res.status})`);
  }
  return res.json();
}

export async function importLinkedinOffer(url) {
  const res = await fetch('/api/import-linkedin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `No se pudo importar la oferta (${res.status})`);
  }
  return data;
}

export async function createBatchJob({
  offerId,
  offerTitle,
  jobOffer,
  evaluatorMode,
  files = [],
  textItems = []
}) {
  const formData = new FormData();
  formData.append('offer_id', offerId);
  formData.append('offer_title', offerTitle);
  formData.append('job_offer', jobOffer);
  formData.append('evaluator_mode', evaluatorMode);

  for (const file of files) {
    formData.append('files', file);
  }
  if (textItems.length) {
    formData.append('text_items', JSON.stringify(textItems));
  }

  const res = await fetch('/api/batches', {
    method: 'POST',
    body: formData
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error al crear lote (${res.status})`);
  }
  return data;
}

export async function fetchBatchJob(jobId) {
  const res = await fetch(`/api/batches/${encodeURIComponent(jobId)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error al consultar lote (${res.status})`);
  }
  return data;
}

export async function fetchRecentBatches(offerId = '') {
  const params = new URLSearchParams({ include_results: 'true' });
  if (offerId) params.set('offer_id', offerId);
  const res = await fetch(`/api/batches?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Error al sincronizar lotes (${res.status})`);
  }
  return res.json();
}

export async function cancelBatchJob(jobId) {
  const res = await fetch(`/api/batches/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST'
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `No se pudo cancelar el lote (${res.status})`);
  }
  return data;
}
