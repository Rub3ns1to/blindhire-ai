/**
 * Safe DOM rendering for Offers Sidebar, Batch Queue, Offer Candidate Table, and Inspection Drawer.
 */

function clearEl(el) {
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

function appendList(listEl, items) {
  clearEl(listEl);
  for (const item of items || []) {
    const li = document.createElement('li');
    li.textContent = String(item);
    listEl.appendChild(li);
  }
}

export function renderOffersSidebar(store, { onSelect, onDelete }) {
  const listEl = document.getElementById('offers-sidebar-list');
  clearEl(listEl);

  for (const offer of store.offers) {
    const isActive = offer.id === store.activeOfferId;
    const candidates = offer.candidates || [];
    const recommended = candidates.filter((c) => Number(c.rehydrated_verdict?.score || 0) >= 7).length;

    const card = document.createElement('div');
    card.className = isActive
      ? 'group rounded-xl border border-teal-500/50 bg-teal-50/70 p-3 cursor-pointer transition shadow-sm'
      : 'group rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 p-3 cursor-pointer transition';
    card.addEventListener('click', () => onSelect(offer.id));

    const topRow = document.createElement('div');
    topRow.className = 'flex items-start justify-between gap-2';

    const titleEl = document.createElement('p');
    titleEl.className = isActive
      ? 'text-xs font-bold text-teal-950 line-clamp-2'
      : 'text-xs font-semibold text-slate-800 line-clamp-2';
    titleEl.textContent = offer.title?.trim() || 'Oferta sin título';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.title = 'Eliminar oferta';
    delBtn.className = 'text-slate-400 hover:text-rose-600 text-xs px-1 rounded opacity-70 group-hover:opacity-100 transition shrink-0';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete(offer.id);
    });

    topRow.append(titleEl, delBtn);

    const metaRow = document.createElement('div');
    metaRow.className = 'flex items-center justify-between gap-2 mt-2 text-[11px] text-slate-500';

    const countEl = document.createElement('span');
    countEl.textContent = `${candidates.length} CV${candidates.length === 1 ? '' : 's'}`;

    const recEl = document.createElement('span');
    if (recommended > 0) {
      recEl.className = 'px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold';
      recEl.textContent = `${recommended} apto${recommended === 1 ? '' : 's'}`;
    } else if (offer.sourceUrl) {
      recEl.className = 'text-sky-700 font-medium';
      recEl.textContent = 'LinkedIn';
    } else {
      recEl.textContent = 'Borrador';
    }

    metaRow.append(countEl, recEl);
    card.append(topRow, metaRow);
    listEl.appendChild(card);
  }
}

export function renderBatchQueue(queue, { isRunning, onRemove }) {
  const container = document.getElementById('batch-queue-list');
  const countEl = document.getElementById('batch-queue-count');
  clearEl(container);

  countEl.textContent = `${queue.length} / 10 CVs en cola`;

  if (!queue.length) {
    const empty = document.createElement('p');
    empty.className = 'text-xs text-slate-400 py-3 text-center';
    empty.textContent = 'No hay CVs en cola todavía. Sube hasta 10 PDFs, pega texto o carga los 3 CVs de prueba.';
    container.appendChild(empty);
    return;
  }

  for (const item of queue) {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 text-xs';

    const leftWrap = document.createElement('div');
    leftWrap.className = 'min-w-0 flex-1';

    const left = document.createElement('div');
    left.className = 'flex items-center gap-2 min-w-0';

    const typeBadge = document.createElement('span');
    typeBadge.className = item.file
      ? 'px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold shrink-0'
      : 'px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold shrink-0';
    typeBadge.textContent = item.file ? 'PDF' : 'TXT';

    const nameEl = document.createElement('span');
    nameEl.className = 'font-medium text-slate-800 truncate';
    nameEl.textContent = item.label;

    left.append(typeBadge, nameEl);
    leftWrap.appendChild(left);

    if (item.status === 'error' && item.error) {
      const errEl = document.createElement('p');
      errEl.className = 'text-[11px] text-rose-700 mt-1 truncate';
      errEl.textContent = item.error;
      errEl.title = item.error;
      leftWrap.appendChild(errEl);
    }

    const right = document.createElement('div');
    right.className = 'flex items-center gap-2 shrink-0';

    const statusBadge = document.createElement('span');
    if (item.status === 'processing') {
      statusBadge.className = 'px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold text-[11px]';
      statusBadge.textContent = 'Analizando...';
    } else if (item.status === 'done') {
      statusBadge.className = 'px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold text-[11px]';
      statusBadge.textContent = `Listo (${item.score ?? '-'}/10)`;
    } else if (item.status === 'error') {
      statusBadge.className = 'px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold text-[11px]';
      statusBadge.textContent = 'Error';
      statusBadge.title = item.error || '';
    } else {
      statusBadge.className = 'px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-medium text-[11px]';
      statusBadge.textContent = 'En espera';
    }

    right.appendChild(statusBadge);

    if (!isRunning) {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'text-slate-400 hover:text-rose-600 px-1 font-bold';
      rmBtn.title = 'Quitar de la cola';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', () => onRemove(item.id));
      right.appendChild(rmBtn);
    }

    row.append(leftWrap, right);
    container.appendChild(row);
  }
}

export function renderOfferCandidatesTable(
  offer,
  { minScore = 0, query = '', sortBy = 'score_desc', onInspect, onRemoveCandidate }
) {
  const candidates = Array.isArray(offer?.candidates) ? offer.candidates : [];

  // KPI counters for the active offer
  const total = candidates.length;
  const green = candidates.filter((c) => Number(c.rehydrated_verdict?.score || 0) >= 7).length;
  const amber = candidates.filter((c) => {
    const s = Number(c.rehydrated_verdict?.score || 0);
    return s >= 5 && s < 7;
  }).length;
  const red = candidates.filter((c) => Number(c.rehydrated_verdict?.score || 0) < 5).length;

  document.getElementById('kpi-total').textContent = String(total);
  document.getElementById('kpi-green').textContent = String(green);
  document.getElementById('kpi-amber').textContent = String(amber);
  document.getElementById('kpi-red').textContent = String(red);
  document.getElementById('active-offer-heading').textContent = offer?.title?.trim() || 'Oferta actual';

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = candidates.filter((item) => {
    const verdict = item.rehydrated_verdict || {};
    const score = Number(verdict.score || 0);
    if (score < minScore) return false;
    if (!normalizedQuery) return true;
    const hay = `${item.candidate_id || ''} ${verdict.candidate_name || ''} ${verdict.summary || ''} ${item.source_filename || ''}`.toLowerCase();
    return hay.includes(normalizedQuery);
  });

  filtered.sort((a, b) => {
    const sa = Number(a.rehydrated_verdict?.score || 0);
    const sb = Number(b.rehydrated_verdict?.score || 0);
    if (sortBy === 'score_desc') {
      if (sb !== sa) return sb - sa;
    }
    return String(b.evaluated_at || '').localeCompare(String(a.evaluated_at || ''));
  });

  const tbody = document.getElementById('candidates-tbody');
  clearEl(tbody);

  if (!filtered.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'py-10 text-center text-sm text-slate-400';
    td.textContent = candidates.length
      ? 'Ningún candidato coincide con el filtro actual.'
      : 'Aún no hay candidatos evaluados para esta oferta. Sube un lote de CVs arriba para empezar la criba.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  for (const item of filtered) {
    const verdict = item.rehydrated_verdict || {};
    const local = item.local_input || {};
    const score = Number(verdict.score || 0);

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-teal-50/40 cursor-pointer transition';
    tr.addEventListener('click', () => onInspect(item));

    // Candidate Name + ID/File
    const tdName = document.createElement('td');
    tdName.className = 'py-3.5 px-4';
    const nameEl = document.createElement('p');
    nameEl.className = 'font-semibold text-slate-900 text-sm';
    nameEl.textContent = verdict.candidate_name || 'Candidato';
    const subEl = document.createElement('p');
    subEl.className = 'text-[11px] text-slate-500 mt-0.5';
    subEl.textContent = item.source_filename
      ? `${item.candidate_id || ''} · ${item.source_filename}`
      : (item.candidate_id || '');
    tdName.append(nameEl, subEl);

    // Score
    const tdScore = document.createElement('td');
    tdScore.className = 'py-3.5 px-4 whitespace-nowrap';
    const scoreBadge = document.createElement('span');
    scoreBadge.className = score >= 7
      ? 'inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold text-xs'
      : (score >= 5
        ? 'inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold text-xs'
        : 'inline-flex items-center px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 font-bold text-xs');
    scoreBadge.textContent = `${score} / 10`;
    tdScore.appendChild(scoreBadge);

    // Recommendation pill
    const tdStatus = document.createElement('td');
    tdStatus.className = 'py-3.5 px-4 whitespace-nowrap';
    const statusPill = document.createElement('span');
    statusPill.className = score >= 7
      ? 'px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200'
      : (score >= 5
        ? 'px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200'
        : 'px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200');
    statusPill.textContent = verdict.recommendation_label || '—';
    tdStatus.appendChild(statusPill);

    // Summary snippet
    const tdSummary = document.createElement('td');
    tdSummary.className = 'py-3.5 px-4 max-w-md';
    const sumEl = document.createElement('p');
    sumEl.className = 'text-xs text-slate-600 line-clamp-2';
    sumEl.textContent = verdict.summary || '—';
    tdSummary.appendChild(sumEl);

    // PII Protected count
    const tdPii = document.createElement('td');
    tdPii.className = 'py-3.5 px-4 whitespace-nowrap text-xs text-slate-600';
    tdPii.textContent = `${local.total_pii_blocked ?? 0} ocultos`;

    // Actions
    const tdAction = document.createElement('td');
    tdAction.className = 'py-3.5 px-4 text-right whitespace-nowrap';

    const inspectBtn = document.createElement('button');
    inspectBtn.type = 'button';
    inspectBtn.className = 'px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition mr-1.5';
    inspectBtn.textContent = 'Inspeccionar';
    inspectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onInspect(item);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.title = 'Descartar de la lista';
    delBtn.className = 'px-2 py-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 text-xs transition';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onRemoveCandidate(item.candidate_id);
    });

    tdAction.append(inspectBtn, delBtn);

    tr.append(tdName, tdScore, tdStatus, tdSummary, tdPii, tdAction);
    tbody.appendChild(tr);
  }
}

export function switchDrawerTab(tabName) {
  const reportBtn = document.getElementById('tab-btn-report');
  const privacyBtn = document.getElementById('tab-btn-privacy');
  const reportPanel = document.getElementById('drawer-tab-report');
  const privacyPanel = document.getElementById('drawer-tab-privacy');

  if (tabName === 'privacy') {
    privacyBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 text-white';
    reportBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100';
    reportPanel.classList.add('hidden');
    privacyPanel.classList.remove('hidden');
  } else {
    reportBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 text-white';
    privacyBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100';
    privacyPanel.classList.add('hidden');
    reportPanel.classList.remove('hidden');
  }
}

export function openInspectionDrawer(result) {
  const drawer = document.getElementById('inspection-drawer');
  const local = result.local_input || {};
  const cloud = result.cloud_audit || {};
  const verdict = result.rehydrated_verdict || {};
  const score = Number(verdict.score || 0);

  document.getElementById('drawer-cand-name').textContent = verdict.candidate_name || 'Candidato';
  document.getElementById('drawer-cand-meta').textContent = `${result.candidate_id || 'CAND-????'}${result.source_filename ? ' · ' + result.source_filename : ''}`;

  const scoreBox = document.getElementById('drawer-score-box');
  document.getElementById('drawer-score').textContent = String(score);
  scoreBox.className = score >= 7
    ? 'w-14 h-14 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 flex flex-col items-center justify-center shrink-0'
    : (score >= 5
      ? 'w-14 h-14 rounded-2xl border border-amber-200 bg-amber-50 text-amber-800 flex flex-col items-center justify-center shrink-0'
      : 'w-14 h-14 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 flex flex-col items-center justify-center shrink-0');

  const recBadge = document.getElementById('drawer-rec-badge');
  recBadge.textContent = verdict.recommendation_label || '—';
  recBadge.className = score >= 7
    ? 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800'
    : (score >= 5
      ? 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800'
      : 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800');

  document.getElementById('drawer-summary').textContent = verdict.summary || '—';
  appendList(document.getElementById('drawer-strengths'), verdict.strengths);
  appendList(document.getElementById('drawer-gaps'), verdict.gaps);
  appendList(document.getElementById('drawer-questions'), verdict.interview_questions);

  // Privacy RGPD tab
  const leakBadge = document.getElementById('drawer-leak-badge');
  if (cloud.zero_leak_verified !== false) {
    leakBadge.className = 'px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800';
    leakBadge.textContent = '0 Fugas de datos personales verificadas';
  } else {
    leakBadge.className = 'px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800';
    leakBadge.textContent = 'Revisar anonimización';
  }

  const isCloud = cloud.evaluator_used === 'openrouter_cloud';
  document.getElementById('drawer-evaluator').textContent = isCloud
    ? `Evaluación Cloud (${cloud.model_used || 'OpenRouter'})`
    : `Evaluación Local (${cloud.model_used || 'qwen3.5:4b'})`;
  document.getElementById('drawer-redis-info').textContent = `${local.redis_key || 'blindhire:vault:—'} · RAM TTL ${local.redis_ttl || 3600}s`;

  const badgesEl = document.getElementById('drawer-pii-badges');
  clearEl(badgesEl);
  const detections = Array.isArray(local.detections) ? local.detections : [];
  if (!detections.length) {
    const empty = document.createElement('span');
    empty.className = 'text-xs text-slate-400';
    empty.textContent = 'No se detectaron identificadores explícitos adicionales.';
    badgesEl.appendChild(empty);
  } else {
    for (const det of detections) {
      const chip = document.createElement('span');
      const isLayer1 = String(det.layer || '').includes('Capa 1');
      chip.className = `pii-chip ${isLayer1 ? 'pii-chip-layer1' : 'pii-chip-layer2'}`;
      chip.title = `${det.layer || ''} -> ${det.masked || '[REDACTED]'}`;

      const lbl = document.createElement('strong');
      lbl.textContent = `${det.label || det.type}:`;
      const val = document.createElement('span');
      val.className = 'truncate max-w-[200px]';
      val.textContent = String(det.original || '');
      chip.append(lbl, val);
      badgesEl.appendChild(chip);
    }
  }

  document.getElementById('drawer-blind-cv').textContent = cloud.outbound_blind_cv || '—';

  switchDrawerTab('report');
  drawer.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

export function closeInspectionDrawer() {
  const drawer = document.getElementById('inspection-drawer');
  drawer.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}
