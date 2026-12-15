/**
 * Main controller for BlindHire AI (100-CV background batch queue, Redis polling, ETA, blind mode).
 */

import {
  cancelBatchJob,
  createBatchJob,
  fetchBatchJob,
  fetchHealth,
  fetchRecentBatches,
  fetchSamples,
  importLinkedinOffer
} from './api.js';
import {
  clearOfferCandidates,
  createOffer,
  deleteOffer,
  encodeShareOfferUrl,
  getActiveOffer,
  loadStore,
  mergeBatchResultsIntoOffer,
  removeCandidateFromOffer,
  setCandidateIdentityRevealed,
  setCandidateSelected,
  setOfferIdentitiesRevealed,
  updateActiveOffer
} from './offers.js';
import { FALLBACK_DEMO_CVS, OFFER_PRESETS } from './presets.js';
import {
  closeInspectionDrawer,
  getFilteredSortedCandidates,
  openInspectionDrawer,
  renderBackgroundJobProgress,
  renderBatchQueue,
  renderOfferCandidatesTable,
  renderOffersSidebar,
  switchDrawerTab
} from './renderer.js';

const MAX_BATCH = 100;
const ACTIVE_JOBS_KEY = 'blindhire_active_job_ids_v1';
const POLL_INTERVAL_MS = 2500;

const initial = loadStore();

const state = {
  store: initial.store,
  samples: FALLBACK_DEMO_CVS,
  queue: [],
  isSubmitting: false,
  activeJobId: null,
  pollTimer: null,
  tickTimer: null,
  latestJob: null,
  etaAnchorMs: 0,
  etaAnchorJobId: null,
  etaAnchorProcessed: -1,
  baseEtaSeconds: 0,
  baseElapsedSeconds: 0,
  offerCollapsed: false,
  inspectedCandidateId: null
};

function loadTrackedJobIds() {
  try {
    const raw = localStorage.getItem(ACTIVE_JOBS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function trackJobId(jobId) {
  const current = loadTrackedJobIds().filter((id) => id !== jobId);
  const next = [jobId, ...current].slice(0, 10);
  try {
    localStorage.setItem(ACTIVE_JOBS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
}

function setStatusPill(ok, text, warn = false) {
  const pill = document.getElementById('system-status-pill');
  if (!pill) return;
  const dot = pill.querySelector('.dot');
  const label = pill.querySelector('.label');
  if (ok) {
    pill.className = 'status-pill border-emerald-200 bg-emerald-50 text-emerald-800';
    dot.className = 'dot bg-emerald-500';
  } else if (warn) {
    pill.className = 'status-pill border-amber-200 bg-amber-50 text-amber-800';
    dot.className = 'dot bg-amber-500';
  } else {
    pill.className = 'status-pill border-rose-200 bg-rose-50 text-rose-800';
    dot.className = 'dot bg-rose-500';
  }
  label.textContent = text;
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast-banner');
  toast.textContent = message;
  if (type === 'error') {
    toast.className = 'rounded-xl border border-rose-200 bg-rose-50 text-rose-800 px-4 py-3 text-xs font-medium';
  } else if (type === 'success') {
    toast.className = 'rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 px-4 py-3 text-xs font-medium';
  } else {
    toast.className = 'rounded-xl border border-teal-200 bg-teal-50 text-teal-900 px-4 py-3 text-xs font-medium';
  }
  toast.classList.remove('hidden');
}

function hideToast() {
  document.getElementById('toast-banner').classList.add('hidden');
}

async function refreshHealth() {
  try {
    const h = await fetchHealth();
    const ollamaReady = Boolean(h.ollama?.reachable && h.ollama?.model_ready);
    const n8nReady = Boolean(h.n8n?.reachable);
    const redisReady = Boolean(h.redis_queue?.reachable);
    const cloudReady = Boolean(h.cloud?.openrouter_configured);

    if (ollamaReady && n8nReady && redisReady) {
      setStatusPill(
        true,
        cloudReady ? 'Sistema listo · IA Híbrida + Cola Redis' : 'Sistema listo · IA Local + Cola Redis'
      );
    } else if (ollamaReady && n8nReady) {
      setStatusPill(true, 'Sistema listo · RGPD activo', true);
    } else if (n8nReady || h.ollama?.reachable) {
      setStatusPill(false, 'Revisar Ollama o n8n', true);
    } else {
      setStatusPill(false, 'Servicios locales desconectados');
    }
  } catch {
    setStatusPill(false, 'Sin conexión con servidor');
  }
}

async function loadSamples() {
  try {
    const data = await fetchSamples();
    if (Array.isArray(data.samples) && data.samples.length) {
      state.samples = data.samples;
    }
  } catch {
    state.samples = FALLBACK_DEMO_CVS;
  }
}

function syncOfferEditor() {
  const offer = getActiveOffer(state.store);
  if (!offer) return;
  document.getElementById('offer-title-input').value = offer.title || '';
  document.getElementById('offer-desc-input').value = offer.description || '';
  document.getElementById('linkedin-url-input').value = offer.sourceUrl || '';
  document.getElementById('offer-summary-title').textContent = offer.title || 'Sin título';
}

function getCurrentTableFilters() {
  return {
    filterValue: document.getElementById('filter-score').value || '0',
    query: document.getElementById('filter-search').value || '',
    sortBy: document.getElementById('filter-sort').value || 'score_desc'
  };
}

function getVisibleOfferCandidates() {
  const offer = getActiveOffer(state.store);
  return getFilteredSortedCandidates(offer, getCurrentTableFilters());
}

function openCandidateById(candidateId, { preserveTab = false } = {}) {
  const offer = getActiveOffer(state.store);
  const visible = getVisibleOfferCandidates();
  let currentIndex = visible.findIndex((c) => c.candidate_id === candidateId);
  let target = currentIndex >= 0 ? visible[currentIndex] : null;
  let totalCount = visible.length;

  if (!target) {
    target = (offer.candidates || []).find((c) => c.candidate_id === candidateId) || null;
    currentIndex = -1;
    totalCount = visible.length;
  }
  if (!target) return;

  state.inspectedCandidateId = target.candidate_id;
  openInspectionDrawer(target, {
    preserveTab,
    offerTitle: offer.title,
    currentIndex,
    totalCount
  });
}

function navigateInspectedCandidate(delta) {
  if (!state.inspectedCandidateId) return;
  const visible = getVisibleOfferCandidates();
  if (!visible.length) return;
  const idx = visible.findIndex((c) => c.candidate_id === state.inspectedCandidateId);
  if (idx < 0) return;
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= visible.length) return;
  openCandidateById(visible[nextIdx].candidate_id, { preserveTab: true });
}

function syncSidebarAndTable() {
  const offer = getActiveOffer(state.store);
  renderOffersSidebar(state.store, {
    onSelect: (offerId) => {
      state.store.activeOfferId = offerId;
      updateActiveOffer(state.store, {});
      syncOfferEditor();
      syncSidebarAndTable();
    },
    onDelete: (offerId) => {
      deleteOffer(state.store, offerId);
      syncOfferEditor();
      syncSidebarAndTable();
    }
  });

  const { filterValue, query, sortBy } = getCurrentTableFilters();

  renderOfferCandidatesTable(offer, {
    filterValue,
    query,
    sortBy,
    onInspect: (candidateResult) => {
      openCandidateById(candidateResult.candidate_id);
    },
    onToggleSelect: (candidateId) => {
      const current = (offer.candidates || []).find((c) => c.candidate_id === candidateId);
      if (!current) return;
      const updated = setCandidateSelected(
        state.store,
        offer.id,
        candidateId,
        !current.selected_for_interview
      );
      if (updated && state.inspectedCandidateId === candidateId) {
        openCandidateById(candidateId, { preserveTab: true });
      }
      syncSidebarAndTable();
    },
    onRemoveCandidate: (candidateId) => {
      removeCandidateFromOffer(state.store, offer.id, candidateId);
      if (state.inspectedCandidateId === candidateId) {
        state.inspectedCandidateId = null;
        closeInspectionDrawer();
      }
      syncSidebarAndTable();
    }
  });
}

function syncQueueUI() {
  renderBatchQueue(state.queue, {
    isSubmitting: state.isSubmitting,
    maxBatch: MAX_BATCH,
    onRemove: (itemId) => {
      state.queue = state.queue.filter((q) => q.id !== itemId);
      syncQueueUI();
    }
  });

  const runBtn = document.getElementById('btn-run-batch');
  const clearQueueBtn = document.getElementById('btn-clear-queue');

  runBtn.disabled = state.isSubmitting || state.queue.length === 0;
  clearQueueBtn.disabled = state.isSubmitting || state.queue.length === 0;
}

function addItemsToQueue(newItems) {
  hideToast();
  const available = MAX_BATCH - state.queue.length;
  if (available <= 0) {
    showToast(`Ya alcanzaste el límite máximo de ${MAX_BATCH} CVs por lote.`, 'error');
    return;
  }

  const slice = newItems.slice(0, available);
  for (const item of slice) {
    state.queue.push({
      id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: item.label,
      file: item.file || null,
      cvText: item.cvText || ''
    });
  }

  if (newItems.length > available) {
    showToast(`Se prepararon ${slice.length} CVs (límite máximo de ${MAX_BATCH} por lote).`, 'info');
  }
  syncQueueUI();
}

function handlePdfFiles(fileList) {
  const files = Array.from(fileList || []);
  const pdfs = files.filter((f) => f.name.toLowerCase().endsWith('.pdf'));
  if (!pdfs.length) {
    showToast('Solo se admiten archivos en formato PDF.', 'error');
    return;
  }
  addItemsToQueue(pdfs.map((f) => ({ label: f.name, file: f })));
}

function stopPolling() {
  if (state.pollTimer !== null) {
    clearTimeout(state.pollTimer);
    state.pollTimer = null;
  }
}

function stopLiveTicker() {
  if (state.tickTimer !== null) {
    clearInterval(state.tickTimer);
    state.tickTimer = null;
  }
}

function renderTickFrame() {
  const job = state.latestJob;
  if (!job || job.status !== 'running') {
    stopLiveTicker();
    return;
  }
  const deltaSec = Math.max(0, (Date.now() - state.etaAnchorMs) / 1000);
  const liveEtaSeconds = Math.max(0, Math.round(state.baseEtaSeconds - deltaSec));
  const liveElapsedSeconds = Math.round(state.baseElapsedSeconds + deltaSec);
  const avg = Math.max(5, Number(job.avg_seconds_per_cv || 20));
  const fraction = Math.min(0.9, deltaSec / avg);
  const total = Math.max(1, Number(job.total || 1));
  const processed = Number(job.processed || 0);
  const liveProgressPct = Math.min(99, Math.round(((processed + fraction) / total) * 100));

  renderBackgroundJobProgress(job, {
    liveEtaSeconds,
    liveElapsedSeconds,
    liveProgressPct
  });
}

function startLiveTicker() {
  if (state.tickTimer !== null) return;
  state.tickTimer = setInterval(renderTickFrame, 1000);
}

function syncTickerWithJob(job) {
  if (!job) {
    state.latestJob = null;
    stopLiveTicker();
    renderBackgroundJobProgress(null);
    return;
  }

  state.latestJob = job;

  if (job.status === 'running') {
    const processedChanged =
      job.job_id !== state.etaAnchorJobId ||
      Number(job.processed || 0) !== state.etaAnchorProcessed ||
      state.etaAnchorMs === 0;

    if (processedChanged) {
      state.etaAnchorJobId = job.job_id;
      state.etaAnchorProcessed = Number(job.processed || 0);
      state.etaAnchorMs = Date.now();
      state.baseEtaSeconds = Number(job.eta_seconds || 0);
      state.baseElapsedSeconds = Number(job.elapsed_seconds || 0);
    }

    startLiveTicker();
    renderTickFrame();
  } else {
    stopLiveTicker();
    state.etaAnchorJobId = null;
    state.etaAnchorProcessed = -1;
    state.etaAnchorMs = 0;
    renderBackgroundJobProgress(job);
  }
}

async function pollJobOnce(jobId) {
  try {
    const job = await fetchBatchJob(jobId);
    syncTickerWithJob(job);

    if (Array.isArray(job.results) && job.results.length) {
      const targetOfferId = job.offer_id || getActiveOffer(state.store).id;
      const added = mergeBatchResultsIntoOffer(state.store, targetOfferId, job.results);
      if (added > 0) {
        syncSidebarAndTable();
      }
    }

    if (job.status === 'queued' || job.status === 'running') {
      state.activeJobId = jobId;
      state.pollTimer = setTimeout(() => pollJobOnce(jobId), POLL_INTERVAL_MS);
    } else {
      state.activeJobId = null;
      stopPolling();
      syncSidebarAndTable();
      if (job.status === 'completed') {
        showToast(
          `Lote finalizado en segundo plano: ${job.completed} CV(s) clasificados para "${job.offer_title || 'la oferta'}".`,
          job.errors > 0 ? 'info' : 'success'
        );
      } else if (job.status === 'cancelled') {
        showToast(`Lote detenido. Se conservaron ${job.completed || 0} CV(s) ya evaluados.`, 'info');
      }
    }
  } catch (err) {
    // Retry gently on transient network blips while tab wakes up
    state.pollTimer = setTimeout(() => pollJobOnce(jobId), 4000);
  }
}

function startPolling(jobId) {
  stopPolling();
  state.activeJobId = jobId;
  trackJobId(jobId);
  pollJobOnce(jobId);
}

async function syncRecentBatchesOnBoot() {
  try {
    const data = await fetchRecentBatches();
    const batches = Array.isArray(data.batches) ? data.batches : [];
    if (!batches.length) return;

    let anyMerged = false;
    let activeJob = null;

    for (const job of batches) {
      if (Array.isArray(job.results) && job.results.length) {
        const added = mergeBatchResultsIntoOffer(state.store, job.offer_id, job.results);
        if (added > 0) anyMerged = true;
      }
      if (!activeJob && (job.status === 'queued' || job.status === 'running')) {
        activeJob = job;
      }
    }

    if (anyMerged) {
      syncSidebarAndTable();
      showToast('Se sincronizaron resultados completados en segundo plano mientras no estabas.', 'success');
    }

    if (activeJob) {
      syncTickerWithJob(activeJob);
      startPolling(activeJob.job_id);
    }
  } catch {
    // Ignore if backend batch list not reachable yet
  }
}

async function submitBatchInBackground() {
  const offer = getActiveOffer(state.store);
  const fullOfferText = `${(offer.title || '').trim()}\n\n${(offer.description || '').trim()}`.trim();

  if (!offer.description?.trim()) {
    showToast('Antes de enviar el lote, configura o pega la descripción de la oferta en el Paso 1.', 'error');
    return;
  }

  if (!state.queue.length) {
    showToast('Añade al menos 1 CV antes de iniciar.', 'error');
    return;
  }

  hideToast();
  state.isSubmitting = true;
  syncQueueUI();

  const files = [];
  const textItems = [];
  for (const item of state.queue) {
    if (item.file) {
      files.push(item.file);
    } else if (item.cvText) {
      textItems.push({ label: item.label, content: item.cvText });
    }
  }

  const forceLocal = document.getElementById('force-local-fallback').checked;
  const evaluatorMode = forceLocal ? 'local_fallback' : 'auto';

  try {
    const job = await createBatchJob({
      offerId: offer.id,
      offerTitle: offer.title || 'Oferta actual',
      jobOffer: fullOfferText,
      evaluatorMode,
      files,
      textItems
    });

    // Clear staged filenames immediately so nothing remains visible in UI
    state.queue = [];
    syncQueueUI();
    syncTickerWithJob(job);
    showToast(
      `Lote de ${job.total} CV(s) enviado a la cola en segundo plano (orden aleatorio). Puedes cerrar la pestaña si lo deseas.`,
      'info'
    );
    startPolling(job.job_id);
  } catch (err) {
    showToast(err?.message || 'Error al enviar el lote al servidor.', 'error');
  } finally {
    state.isSubmitting = false;
    syncQueueUI();
  }
}

function setOfferCollapsed(collapsed) {
  state.offerCollapsed = collapsed;
  const body = document.getElementById('offer-body');
  const toggleBtn = document.getElementById('btn-toggle-offer');
  const summaryStrip = document.getElementById('offer-collapsed-strip');

  if (collapsed) {
    body.classList.add('hidden');
    summaryStrip.classList.remove('hidden');
    toggleBtn.textContent = 'Editar oferta';
  } else {
    body.classList.remove('hidden');
    summaryStrip.classList.add('hidden');
    toggleBtn.textContent = 'Ocultar detalle';
  }
}

function bindEvents() {
  document.getElementById('btn-new-offer').addEventListener('click', () => {
    hideToast();
    createOffer(state.store, { title: 'Nueva oferta de empleo', description: '' });
    setOfferCollapsed(false);
    syncOfferEditor();
    syncSidebarAndTable();
    document.getElementById('offer-title-input').focus();
  });

  document.getElementById('offer-preset-select').addEventListener('change', (e) => {
    const key = e.target.value;
    const preset = OFFER_PRESETS[key];
    if (!preset) return;
    updateActiveOffer(state.store, {
      title: preset.title,
      description: preset.description,
      sourceUrl: ''
    });
    syncOfferEditor();
    syncSidebarAndTable();
  });

  document.getElementById('offer-title-input').addEventListener('input', (e) => {
    updateActiveOffer(state.store, { title: e.target.value });
    document.getElementById('offer-summary-title').textContent = e.target.value || 'Sin título';
    syncSidebarAndTable();
  });

  document.getElementById('offer-desc-input').addEventListener('input', (e) => {
    updateActiveOffer(state.store, { description: e.target.value });
  });

  document.getElementById('btn-toggle-offer').addEventListener('click', () => {
    setOfferCollapsed(!state.offerCollapsed);
  });

  document.getElementById('btn-import-linkedin').addEventListener('click', async () => {
    const urlInput = document.getElementById('linkedin-url-input');
    const url = urlInput.value.trim();
    if (!url) {
      showToast('Pega primero el enlace de la oferta de LinkedIn.', 'error');
      return;
    }

    const btn = document.getElementById('btn-import-linkedin');
    btn.disabled = true;
    btn.textContent = 'Importando...';
    hideToast();

    try {
      const data = await importLinkedinOffer(url);
      const headerParts = [data.company, data.location].filter(Boolean).join(' · ');
      const fullDesc = headerParts
        ? `${headerParts}\n\n${data.description || ''}`.trim()
        : (data.description || '');

      updateActiveOffer(state.store, {
        title: data.title || 'Oferta de LinkedIn',
        description: fullDesc,
        sourceUrl: data.source_url || url
      });
      syncOfferEditor();
      syncSidebarAndTable();
      showToast('Oferta importada desde LinkedIn. Ya puedes subir CVs para evaluarlos.', 'success');
    } catch (err) {
      showToast(err?.message || 'No se pudo importar desde LinkedIn.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Importar desde LinkedIn';
    }
  });

  const handleShareOffer = async () => {
    const offer = getActiveOffer(state.store);
    if (!offer.description?.trim()) {
      showToast('Añade una descripción a la oferta antes de compartir el enlace.', 'error');
      return;
    }
    const shareUrl = encodeShareOfferUrl(offer);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Enlace de la oferta copiado al portapapeles.', 'success');
    } catch {
      window.prompt('Copia este enlace para compartir la oferta:', shareUrl);
    }
  };
  document.getElementById('btn-share-offer').addEventListener('click', handleShareOffer);
  document.getElementById('btn-share-offer-top').addEventListener('click', handleShareOffer);

  const tabPdfBtn = document.getElementById('cv-tab-pdf');
  const tabTxtBtn = document.getElementById('cv-tab-txt');
  const panelPdf = document.getElementById('cv-panel-pdf');
  const panelTxt = document.getElementById('cv-panel-txt');

  tabPdfBtn.addEventListener('click', () => {
    tabPdfBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 text-white';
    tabTxtBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100';
    panelPdf.classList.remove('hidden');
    panelTxt.classList.add('hidden');
  });

  tabTxtBtn.addEventListener('click', () => {
    tabTxtBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 text-white';
    tabPdfBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100';
    panelTxt.classList.remove('hidden');
    panelPdf.classList.add('hidden');
  });

  const dropzone = document.getElementById('pdf-dropzone');
  const pdfInput = document.getElementById('pdf-input');

  dropzone.addEventListener('click', () => pdfInput.click());
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('border-teal-500', 'bg-teal-50/50');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('border-teal-500', 'bg-teal-50/50');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('border-teal-500', 'bg-teal-50/50');
    handlePdfFiles(e.dataTransfer?.files);
  });
  pdfInput.addEventListener('change', () => {
    handlePdfFiles(pdfInput.files);
    pdfInput.value = '';
  });

  document.getElementById('btn-add-text-cv').addEventListener('click', () => {
    const textarea = document.getElementById('cv-text-input');
    const text = textarea.value.trim();
    if (!text) {
      showToast('Pega primero el texto del CV.', 'error');
      return;
    }
    const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || 'cv_pegado.txt';
    addItemsToQueue([{ label: firstLine.slice(0, 40), cvText: text }]);
    textarea.value = '';
  });

  document.getElementById('btn-load-samples').addEventListener('click', () => {
    addItemsToQueue(
      state.samples.map((s) => ({
        label: s.filename || s.title,
        cvText: s.content
      }))
    );
  });

  document.getElementById('btn-clear-queue').addEventListener('click', () => {
    if (state.isSubmitting) return;
    state.queue = [];
    syncQueueUI();
  });

  document.getElementById('btn-run-batch').addEventListener('click', submitBatchInBackground);

  document.getElementById('btn-stop-batch').addEventListener('click', async () => {
    if (!state.activeJobId) return;
    try {
      await cancelBatchJob(state.activeJobId);
      showToast('Solicitada cancelación del lote tras finalizar el CV en curso...', 'info');
    } catch (err) {
      showToast(err?.message || 'No se pudo cancelar el lote.', 'error');
    }
  });

  document.getElementById('filter-score').addEventListener('change', syncSidebarAndTable);
  document.getElementById('filter-sort').addEventListener('change', syncSidebarAndTable);
  document.getElementById('filter-search').addEventListener('input', syncSidebarAndTable);
  document.getElementById('btn-clear-offer-candidates').addEventListener('click', () => {
    const offer = getActiveOffer(state.store);
    clearOfferCandidates(state.store, offer.id);
    syncSidebarAndTable();
  });

  document.getElementById('btn-reveal-finalists').addEventListener('click', () => {
    const offer = getActiveOffer(state.store);
    const count = setOfferIdentitiesRevealed(state.store, offer.id, { minScore: 7, revealed: true });
    syncSidebarAndTable();
    showToast(
      count > 0
        ? `Identidad revelada para ${count} finalista(s) con puntuación ≥ 7.`
        : 'Los finalistas (≥ 7) ya tienen la identidad revelada.',
      'info'
    );
  });

  document.getElementById('btn-hide-all-identities').addEventListener('click', () => {
    const offer = getActiveOffer(state.store);
    setOfferIdentitiesRevealed(state.store, offer.id, { minScore: 0, revealed: false });
    if (state.inspectedCandidateId) {
      openCandidateById(state.inspectedCandidateId, { preserveTab: true });
    }
    syncSidebarAndTable();
  });

  document.getElementById('btn-drawer-prev').addEventListener('click', () => {
    navigateInspectedCandidate(-1);
  });
  document.getElementById('btn-drawer-next').addEventListener('click', () => {
    navigateInspectedCandidate(1);
  });

  document.getElementById('btn-select-drawer-candidate').addEventListener('click', () => {
    if (!state.inspectedCandidateId) return;
    const offer = getActiveOffer(state.store);
    const current = (offer.candidates || []).find((c) => c.candidate_id === state.inspectedCandidateId);
    if (!current) return;
    const updated = setCandidateSelected(
      state.store,
      offer.id,
      current.candidate_id,
      !current.selected_for_interview
    );
    if (updated) {
      openCandidateById(updated.candidate_id, { preserveTab: true });
      syncSidebarAndTable();
    }
  });

  document.getElementById('btn-toggle-drawer-identity').addEventListener('click', () => {
    if (!state.inspectedCandidateId) return;
    const offer = getActiveOffer(state.store);
    const current = (offer.candidates || []).find((c) => c.candidate_id === state.inspectedCandidateId);
    if (!current) return;
    const updated = setCandidateIdentityRevealed(
      state.store,
      offer.id,
      current.candidate_id,
      !current.identity_revealed
    );
    if (updated) {
      openCandidateById(updated.candidate_id, { preserveTab: true });
      syncSidebarAndTable();
    }
  });

  document.getElementById('btn-close-drawer').addEventListener('click', () => {
    state.inspectedCandidateId = null;
    closeInspectionDrawer();
  });
  document.getElementById('drawer-backdrop').addEventListener('click', () => {
    state.inspectedCandidateId = null;
    closeInspectionDrawer();
  });
  document.getElementById('tab-btn-report').addEventListener('click', () => switchDrawerTab('report'));
  document.getElementById('tab-btn-privacy').addEventListener('click', () => switchDrawerTab('privacy'));
  document.getElementById('btn-copy-blind-drawer').addEventListener('click', async () => {
    const text = document.getElementById('drawer-blind-cv').textContent || '';
    if (!text || text === '—') return;
    try {
      await navigator.clipboard.writeText(text);
      const btn = document.getElementById('btn-copy-blind-drawer');
      btn.textContent = '¡Copiado!';
      setTimeout(() => { btn.textContent = 'Copiar texto ciego'; }, 1500);
    } catch {
      // Ignore clipboard restriction
    }
  });

  document.addEventListener('keydown', (e) => {
    if (!state.inspectedCandidateId) return;
    if (e.key === 'Escape') {
      state.inspectedCandidateId = null;
      closeInspectionDrawer();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      navigateInspectedCandidate(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      navigateInspectedCandidate(1);
    }
  });
}

async function init() {
  bindEvents();
  syncOfferEditor();
  syncSidebarAndTable();
  syncQueueUI();

  if (initial.importedFromLink) {
    showToast('Oferta compartida cargada. Ya puedes subir hasta 100 CVs para evaluarlos contra este puesto.', 'success');
  }

  await Promise.all([refreshHealth(), loadSamples(), syncRecentBatchesOnBoot()]);
}

init();
