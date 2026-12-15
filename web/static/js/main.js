/**
 * Main controller for BlindHire AI (Offer-first workflow, LinkedIn import/sharing, Batch up to 10 CVs).
 */

import { fetchHealth, fetchSamples, importLinkedinOffer, screenCandidate } from './api.js';
import {
  addCandidateToOffer,
  clearOfferCandidates,
  createOffer,
  deleteOffer,
  encodeShareOfferUrl,
  getActiveOffer,
  loadStore,
  removeCandidateFromOffer,
  setCandidateIdentityRevealed,
  setOfferIdentitiesRevealed,
  updateActiveOffer
} from './offers.js';
import { FALLBACK_DEMO_CVS, OFFER_PRESETS } from './presets.js';
import {
  closeInspectionDrawer,
  openInspectionDrawer,
  renderBatchQueue,
  renderOfferCandidatesTable,
  renderOffersSidebar,
  switchDrawerTab
} from './renderer.js';

const MAX_BATCH = 10;

const initial = loadStore();

const state = {
  store: initial.store,
  samples: FALLBACK_DEMO_CVS,
  queue: [],
  isRunning: false,
  abortController: null,
  offerCollapsed: false,
  inspectedCandidateId: null
};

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
    const cloudReady = Boolean(h.cloud?.openrouter_configured);

    if (ollamaReady && n8nReady) {
      setStatusPill(
        true,
        cloudReady ? 'Sistema listo · IA Híbrida + RGPD' : 'Sistema listo · IA Local + RGPD'
      );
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

function syncSidebarAndTable() {
  const offer = getActiveOffer(state.store);
  renderOffersSidebar(state.store, {
    onSelect: (offerId) => {
      if (state.isRunning) {
        showToast('Detén o espera a que termine el lote actual antes de cambiar de oferta.', 'error');
        return;
      }
      state.store.activeOfferId = offerId;
      updateActiveOffer(state.store, {});
      syncOfferEditor();
      syncSidebarAndTable();
    },
    onDelete: (offerId) => {
      if (state.isRunning) return;
      deleteOffer(state.store, offerId);
      syncOfferEditor();
      syncSidebarAndTable();
    }
  });

  const minScore = Number(document.getElementById('filter-score').value || 0);
  const query = document.getElementById('filter-search').value || '';
  const sortBy = document.getElementById('filter-sort').value || 'score_desc';

  renderOfferCandidatesTable(offer, {
    minScore,
    query,
    sortBy,
    onInspect: (candidateResult) => {
      state.inspectedCandidateId = candidateResult.candidate_id;
      openInspectionDrawer(candidateResult);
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
    isRunning: state.isRunning,
    onRemove: (itemId) => {
      state.queue = state.queue.filter((q) => q.id !== itemId);
      syncQueueUI();
    }
  });

  const pendingCount = state.queue.filter((q) => q.status === 'pending' || q.status === 'error').length;
  const runBtn = document.getElementById('btn-run-batch');
  const stopBtn = document.getElementById('btn-stop-batch');
  const clearQueueBtn = document.getElementById('btn-clear-queue');

  runBtn.disabled = state.isRunning || pendingCount === 0;
  clearQueueBtn.disabled = state.isRunning || state.queue.length === 0;
  if (state.isRunning) {
    stopBtn.classList.remove('hidden');
  } else {
    stopBtn.classList.add('hidden');
  }
}

function addItemsToQueue(newItems) {
  hideToast();
  const available = MAX_BATCH - state.queue.length;
  if (available <= 0) {
    showToast(`Ya tienes el máximo de ${MAX_BATCH} CVs en la cola. Evalúa o limpia la cola antes de añadir más.`, 'error');
    return;
  }

  const slice = newItems.slice(0, available);
  for (const item of slice) {
    state.queue.push({
      id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: item.label,
      file: item.file || null,
      cvText: item.cvText || '',
      status: 'pending',
      score: null,
      error: ''
    });
  }

  if (newItems.length > available) {
    showToast(`Se añadieron ${slice.length} CVs (límite máximo de ${MAX_BATCH} por lote).`, 'info');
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

async function runBatchEvaluation() {
  const offer = getActiveOffer(state.store);
  const fullOfferText = `${(offer.title || '').trim()}\n\n${(offer.description || '').trim()}`.trim();

  if (!offer.description?.trim()) {
    showToast('Antes de evaluar CVs, configura o pega la descripción de la oferta en el Paso 1.', 'error');
    return;
  }

  const targets = state.queue.filter((q) => q.status === 'pending' || q.status === 'error');
  if (!targets.length) {
    showToast('No hay CVs pendientes en la cola.', 'error');
    return;
  }

  hideToast();
  state.isRunning = true;
  state.abortController = new AbortController();
  syncQueueUI();

  const progressBox = document.getElementById('batch-progress-box');
  const progressBar = document.getElementById('batch-progress-bar');
  const progressText = document.getElementById('batch-progress-text');
  progressBox.classList.remove('hidden');

  const forceLocal = document.getElementById('force-local-fallback').checked;
  const evaluatorMode = forceLocal ? 'local_fallback' : 'auto';

  let completed = 0;
  let errors = 0;

  for (let i = 0; i < targets.length; i += 1) {
    if (state.abortController.signal.aborted) break;

    const item = targets[i];
    item.status = 'processing';
    item.error = '';
    syncQueueUI();

    progressText.textContent = `Analizando CV ${i + 1} de ${targets.length}: ${item.label} (anonimizando y evaluando sin sesgos...)`;
    progressBar.style.width = `${Math.round((i / targets.length) * 100)}%`;

    try {
      const result = await screenCandidate({
        file: item.file,
        cvText: item.cvText,
        jobOffer: fullOfferText,
        evaluatorMode,
        signal: state.abortController.signal
      });

      item.status = 'done';
      item.score = result.rehydrated_verdict?.score ?? null;
      completed += 1;

      addCandidateToOffer(state.store, offer.id, result, item.label);
      syncSidebarAndTable();
    } catch (err) {
      if (err?.name === 'AbortError') {
        item.status = 'pending';
        break;
      }
      item.status = 'error';
      item.error = err?.message || 'Error al procesar CV';
      errors += 1;
    }

    syncQueueUI();
  }

  const wasAborted = state.abortController.signal.aborted;
  progressBar.style.width = wasAborted ? progressBar.style.width : '100%';
  state.isRunning = false;
  state.abortController = null;
  syncQueueUI();

  if (wasAborted) {
    showToast(`Evaluación detenida. Se completaron ${completed} CV(s) en esta oferta.`, 'info');
  } else if (errors > 0) {
    showToast(`Lote finalizado: ${completed} evaluados y ${errors} con error (pasa el ratón por "Error" para ver el motivo).`, 'error');
  } else {
    showToast(`Lote completado: ${completed} CV(s) anonimizados y clasificados para "${offer.title}".`, 'success');
  }

  setTimeout(() => {
    if (!state.isRunning) progressBox.classList.add('hidden');
  }, 2500);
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
  // New Offer
  document.getElementById('btn-new-offer').addEventListener('click', () => {
    if (state.isRunning) return;
    hideToast();
    createOffer(state.store, { title: 'Nueva oferta de empleo', description: '' });
    setOfferCollapsed(false);
    syncOfferEditor();
    syncSidebarAndTable();
    document.getElementById('offer-title-input').focus();
  });

  // Offer Preset selector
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

  // Auto-save Title & Description edits on active offer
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

  // Import from LinkedIn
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

  // Share Offer Link
  const handleShareOffer = async () => {
    const offer = getActiveOffer(state.store);
    if (!offer.description?.trim()) {
      showToast('Añade una descripción a la oferta antes de compartir el enlace.', 'error');
      return;
    }
    const shareUrl = encodeShareOfferUrl(offer);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Enlace de la oferta copiado al portapapeles. Compártelo con tu equipo de selección.', 'success');
    } catch {
      window.prompt('Copia este enlace para compartir la oferta:', shareUrl);
    }
  };
  document.getElementById('btn-share-offer').addEventListener('click', handleShareOffer);
  document.getElementById('btn-share-offer-top').addEventListener('click', handleShareOffer);

  // CV Input Mode Tabs (PDFs vs Text)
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

  // PDF Dropzone & Multi-file input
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

  // Add pasted text CV to queue
  document.getElementById('btn-add-text-cv').addEventListener('click', () => {
    const textarea = document.getElementById('cv-text-input');
    const text = textarea.value.trim();
    if (!text) {
      showToast('Pega primero el texto del CV.', 'error');
      return;
    }
    const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || 'CV pegado';
    addItemsToQueue([{ label: firstLine.slice(0, 40), cvText: text }]);
    textarea.value = '';
  });

  // Load 3 demo CVs into batch queue
  document.getElementById('btn-load-samples').addEventListener('click', () => {
    addItemsToQueue(
      state.samples.map((s) => ({
        label: s.filename || s.title,
        cvText: s.content
      }))
    );
  });

  // Queue controls
  document.getElementById('btn-clear-queue').addEventListener('click', () => {
    if (state.isRunning) return;
    state.queue = [];
    syncQueueUI();
  });
  document.getElementById('btn-run-batch').addEventListener('click', runBatchEvaluation);
  document.getElementById('btn-stop-batch').addEventListener('click', () => {
    if (state.abortController) {
      state.abortController.abort();
    }
  });

  // Candidate table filters & clear offer candidates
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
      const updated = (offer.candidates || []).find((c) => c.candidate_id === state.inspectedCandidateId);
      if (updated) openInspectionDrawer(updated, { preserveTab: true });
    }
    syncSidebarAndTable();
  });

  // Inspection Drawer events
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
      openInspectionDrawer(updated, { preserveTab: true });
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
    if (e.key === 'Escape') {
      state.inspectedCandidateId = null;
      closeInspectionDrawer();
    }
  });
}

async function init() {
  bindEvents();
  syncOfferEditor();
  syncSidebarAndTable();
  syncQueueUI();

  if (initial.importedFromLink) {
    showToast('Oferta compartida cargada. Ya puedes subir hasta 10 CVs para evaluarlos contra este puesto.', 'success');
  }

  await Promise.all([refreshHealth(), loadSamples()]);
}

init();
