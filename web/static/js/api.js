/**
 * HTTP client wrapper against FastAPI BFF (/api/health, /api/samples, /api/import-linkedin, /api/screen).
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

export async function screenCandidate({ file, cvText, jobOffer, evaluatorMode, signal }) {
  let response;

  if (file) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('job_offer', jobOffer);
    formData.append('evaluator_mode', evaluatorMode);

    response = await fetch('/api/screen', {
      method: 'POST',
      body: formData,
      signal
    });
  } else {
    response = await fetch('/api/screen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cv_text: cvText,
        job_offer: jobOffer,
        evaluator_mode: evaluatorMode
      }),
      signal
    });
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || `Error HTTP ${response.status}`);
  }
  return data;
}
