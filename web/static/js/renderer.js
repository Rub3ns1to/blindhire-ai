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

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds || 0)));
  if (s < 60) return `${s} s`;
  const mins = Math.floor(s / 60);
  const remS = s % 60;
  if (mins < 60) {
    return `${mins} min ${String(remS).padStart(2, '0')} s`;
  }
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  return `${hrs} h ${String(remM).padStart(2, '0')} min`;
}

export function formatEta(seconds) {
  const s = Math.max(0, Math.round(Number(seconds || 0)));
  if (s === 0) return 'Finalizando CV en curso...';
  if (s < 60) return `~${s} s restantes`;
  const mins = Math.floor(s / 60);
  const remS = s % 60;
  if (mins < 60) {
    return `~${mins} min ${String(remS).padStart(2, '0')} s restantes`;
  }
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  return `~${hrs} h ${String(remM).padStart(2, '0')} min restantes`;
}

export function renderBackgroundJobProgress(
  job,
  { liveEtaSeconds = null, liveElapsedSeconds = null, liveProgressPct = null } = {}
) {
  const box = document.getElementById('batch-progress-box');
  const spinner = document.getElementById('batch-progress-spinner');
  const textEl = document.getElementById('batch-progress-text');
  const countsEl = document.getElementById('batch-progress-counts');
  const etaEl = document.getElementById('batch-progress-eta');
  const barEl = document.getElementById('batch-progress-bar');
  const subEl = document.getElementById('batch-progress-sub');
  const errEl = document.getElementById('batch-progress-errors');
  const stopBtn = document.getElementById('btn-stop-batch');

  if (!job) {
    box.classList.add('hidden');
    stopBtn.classList.add('hidden');
    return;
  }

  box.classList.remove('hidden');
  const isActive = job.status === 'queued' || job.status === 'running';
  spinner.classList.toggle('hidden', !isActive);
  stopBtn.classList.toggle('hidden', !isActive);

  const total = Number(job.total || 0);
  const processed = Number(job.processed || 0);
  const pct = job.status === 'running' && liveProgressPct !== null
    ? Number(liveProgressPct)
    : Number(job.progress_pct || 0);
  const errors = Number(job.errors || 0);
  const etaVal = job.status === 'running' && liveEtaSeconds !== null
    ? Number(liveEtaSeconds)
    : Number(job.eta_seconds || 0);
  const elapsedVal = job.status === 'running' && liveElapsedSeconds !== null
    ? Number(liveElapsedSeconds)
    : Number(job.elapsed_seconds || 0);

  countsEl.textContent = job.status === 'running'
    ? `${processed} / ${total} CVs · ${pct} % · ${formatDuration(elapsedVal)}`
    : `${processed} / ${total} CVs · ${pct} %`;
  barEl.style.width = `${pct}%`;

  if (job.status === 'queued') {
    textEl.textContent = 'Lote en cola en el servidor (orden aleatorio)...';
    etaEl.textContent = formatEta(job.eta_seconds);
  } else if (job.status === 'running') {
    textEl.textContent = `Procesando en segundo plano (${job.offer_title || 'Oferta'})`;
    etaEl.textContent = formatEta(etaVal);
  } else if (job.status === 'completed') {
    textEl.textContent = `Lote completado (${job.completed || 0} evaluados)`;
    etaEl.textContent = `Completado en ${formatDuration(job.elapsed_seconds)}`;
  } else if (job.status === 'cancelled') {
    textEl.textContent = `Lote detenido (${job.completed || 0} evaluados)`;
    etaEl.textContent = 'Cancelado';
  } else {
    textEl.textContent = 'Lote finalizado con incidencias';
    etaEl.textContent = 'Revisar';
  }

  if (isActive) {
    subEl.textContent = 'Se ejecuta en el servidor (cola Redis): puedes cambiar de pestaña o cerrar el navegador y volver luego.';
  } else {
    subEl.textContent = 'Los archivos temporales han sido eliminados del servidor tras la anonimización.';
  }

  if (errors > 0) {
    errEl.classList.remove('hidden');
    errEl.textContent = `${errors} con error`;
    errEl.title = (job.error_messages || []).join('\n');
  } else {
    errEl.classList.add('hidden');
    errEl.textContent = '';
  }
}

export function renderBatchQueue(queue, { isSubmitting, maxBatch = 100, onRemove }) {
  const container = document.getElementById('batch-queue-list');
  const countEl = document.getElementById('batch-queue-count');
  clearEl(container);

  countEl.textContent = `${queue.length} / ${maxBatch} CVs preparados (identidades ocultas)`;

  if (!queue.length) {
    const empty = document.createElement('p');
    empty.className = 'text-xs text-slate-400 py-3 text-center';
    empty.textContent = `No hay CVs preparados. Sube hasta ${maxBatch} PDFs, pega texto o carga los 3 CVs de prueba.`;
    container.appendChild(empty);
    return;
  }

  if (queue.length > 12) {
    const summary = document.createElement('div');
    summary.className = 'px-3 py-2 rounded-lg bg-teal-50/70 border border-teal-200 text-xs text-teal-900 font-medium flex items-center justify-between';
    summary.textContent = `${queue.length} documentos cargados en modo ciego (nombres ocultos · se mezclarán al enviar)`;
    container.appendChild(summary);
  }

  const visibleLimit = queue.length > 12 ? 10 : queue.length;
  for (let i = 0; i < visibleLimit; i += 1) {
    const item = queue[i];
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 text-xs';

    const left = document.createElement('div');
    left.className = 'flex items-center gap-2 min-w-0 flex-1';

    const typeBadge = document.createElement('span');
    typeBadge.className = item.file
      ? 'px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold shrink-0'
      : 'px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold shrink-0';
    typeBadge.textContent = item.file ? 'PDF' : 'TXT';

    const nameEl = document.createElement('span');
    nameEl.className = 'font-medium text-slate-800 truncate';
    const sizeKb = item.file ? ` (${Math.max(1, Math.round(item.file.size / 1024))} KB)` : '';
    nameEl.textContent = `Documento #${i + 1}${sizeKb} — Nombre oculto`;

    left.append(typeBadge, nameEl);

    const right = document.createElement('div');
    right.className = 'flex items-center gap-2 shrink-0';

    const statusBadge = document.createElement('span');
    statusBadge.className = 'px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-medium text-[11px]';
    statusBadge.textContent = 'Listo para enviar';
    right.appendChild(statusBadge);

    if (!isSubmitting) {
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'text-slate-400 hover:text-rose-600 px-1 font-bold';
      rmBtn.title = 'Quitar documento';
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', () => onRemove(item.id));
      right.appendChild(rmBtn);
    }

    row.append(left, right);
    container.appendChild(row);
  }

  if (queue.length > visibleLimit) {
    const more = document.createElement('p');
    more.className = 'text-[11px] text-slate-500 text-center py-1';
    more.textContent = `... y ${queue.length - visibleLimit} documentos más preparados en modo ciego.`;
    container.appendChild(more);
  }
}

function getConsistentRecommendation(score) {
  if (score >= 7) return 'Recomendado';
  if (score >= 5) return 'En revisión';
  return 'Descartado';
}

function extractContactInfo(result) {
  const local = result.local_input || {};
  const verdict = result.rehydrated_verdict || {};
  const detections = Array.isArray(local.detections) ? local.detections : [];
  let email = '';
  let phone = '';
  const urls = [];

  for (const det of detections) {
    if (!det || !det.original) continue;
    if (det.type === 'email' && !email) email = String(det.original).trim();
    else if (det.type === 'phone' && !phone) phone = String(det.original).trim();
    else if (det.type === 'url') urls.push(String(det.original).trim());
  }

  return {
    name: verdict.candidate_name || local.candidate_name || 'Candidato',
    email,
    phone,
    urls
  };
}

function makeSafeHref(rawUrl) {
  const val = String(rawUrl || '').trim();
  if (/^https?:\/\//i.test(val)) return val;
  if (/^(?:www\.)?(?:linkedin\.com|github\.com)\//i.test(val)) return `https://${val}`;
  return '';
}

export function getFilteredSortedCandidates(
  offer,
  { filterValue = '0', query = '', sortBy = 'score_desc' } = {}
) {
  const candidates = Array.isArray(offer?.candidates) ? offer.candidates : [];
  const normalizedQuery = query.trim().toLowerCase();
  const onlySelected = filterValue === 'selected';
  const minScore = onlySelected ? 0 : Number(filterValue || 0);

  const filtered = candidates.filter((item) => {
    const verdict = item.rehydrated_verdict || {};
    const score = Number(verdict.score || 0);
    if (onlySelected && !item.selected_for_interview) return false;
    if (!onlySelected && score < minScore) return false;
    if (!normalizedQuery) return true;
    const revealed = Boolean(item.identity_revealed || item.selected_for_interview);
    const searchable = revealed
      ? `${item.candidate_id || ''} ${verdict.candidate_name || ''} ${verdict.summary || ''} ${item.source_filename || ''}`
      : `${item.candidate_id || ''} ${verdict.summary || ''}`;
    return searchable.toLowerCase().includes(normalizedQuery);
  });

  filtered.sort((a, b) => {
    const sa = Number(a.rehydrated_verdict?.score || 0);
    const sb = Number(b.rehydrated_verdict?.score || 0);
    if (sortBy === 'score_desc') {
      if (sb !== sa) return sb - sa;
    }
    return String(b.evaluated_at || '').localeCompare(String(a.evaluated_at || ''));
  });

  return filtered;
}

export function renderOfferCandidatesTable(
  offer,
  { filterValue = '0', query = '', sortBy = 'score_desc', onInspect, onToggleSelect, onRemoveCandidate }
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

  const revealFinalistsBtn = document.getElementById('btn-reveal-finalists');
  const hideAllBtn = document.getElementById('btn-hide-all-identities');
  if (revealFinalistsBtn) {
    revealFinalistsBtn.disabled = green === 0;
  }
  if (hideAllBtn) {
    const anyRevealed = candidates.some((c) => Boolean(c.identity_revealed));
    hideAllBtn.classList.toggle('hidden', !anyRevealed);
  }

  const filtered = getFilteredSortedCandidates(offer, { filterValue, query, sortBy });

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

    // Candidate Code (Blind mode) or Name + Contact (Revealed/Selected)
    const isSelected = Boolean(item.selected_for_interview);
    const revealed = Boolean(item.identity_revealed || isSelected);
    const contact = extractContactInfo(item);
    const tdName = document.createElement('td');
    tdName.className = 'py-3.5 px-4';
    const nameRow = document.createElement('div');
    nameRow.className = 'flex items-center gap-2 flex-wrap';

    const nameEl = document.createElement('p');
    nameEl.className = revealed
      ? 'font-semibold text-slate-900 text-sm'
      : 'font-bold font-mono text-slate-900 text-sm tracking-tight';
    nameEl.textContent = revealed
      ? contact.name
      : (item.candidate_id || 'CAND-????');
    nameRow.appendChild(nameEl);

    if (isSelected) {
      const selPill = document.createElement('span');
      selPill.className = 'px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200';
      selPill.textContent = 'Elegido ✓';
      nameRow.appendChild(selPill);
    } else if (revealed) {
      const revPill = document.createElement('span');
      revPill.className = 'px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 text-teal-800 border border-teal-200';
      revPill.textContent = 'Revelado';
      nameRow.appendChild(revPill);
    }

    const subEl = document.createElement('p');
    subEl.className = 'text-[11px] text-slate-500 mt-0.5';
    subEl.textContent = revealed
      ? (item.source_filename ? `${item.candidate_id || ''} · ${item.source_filename}` : (item.candidate_id || ''))
      : 'Identidad protegida (modo ciego)';
    tdName.append(nameRow, subEl);

    if (revealed && (contact.email || contact.phone)) {
      const contactRow = document.createElement('div');
      contactRow.className = 'flex flex-wrap items-center gap-1.5 mt-1.5';

      if (contact.email) {
        const subject = encodeURIComponent(`Entrevista - ${offer?.title?.trim() || 'Proceso de selección'}`);
        const mailA = document.createElement('a');
        mailA.href = `mailto:${contact.email}?subject=${subject}`;
        mailA.className = 'inline-flex items-center px-2 py-0.5 rounded-md bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-medium transition';
        mailA.textContent = contact.email;
        mailA.addEventListener('click', (e) => e.stopPropagation());
        contactRow.appendChild(mailA);
      }

      if (contact.phone) {
        const telA = document.createElement('a');
        telA.href = `tel:${contact.phone.replace(/\s+/g, '')}`;
        telA.className = 'inline-flex items-center px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-medium transition';
        telA.textContent = contact.phone;
        telA.addEventListener('click', (e) => e.stopPropagation());
        contactRow.appendChild(telA);
      }

      tdName.appendChild(contactRow);
    }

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
    statusPill.textContent = getConsistentRecommendation(score);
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

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = isSelected
      ? 'px-2.5 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 text-xs font-semibold transition mr-1.5'
      : 'px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-semibold transition mr-1.5';
    selectBtn.textContent = isSelected ? 'Elegido ✓' : 'Elegir';
    selectBtn.title = isSelected ? 'Quitar selección' : 'Elegir candidato y mostrar contacto';
    selectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onToggleSelect(item.candidate_id);
    });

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

    tdAction.append(selectBtn, inspectBtn, delBtn);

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

export function openInspectionDrawer(
  result,
  { preserveTab = false, offerTitle = '', currentIndex = -1, totalCount = 0 } = {}
) {
  const drawer = document.getElementById('inspection-drawer');
  const prevBtn = document.getElementById('btn-drawer-prev');
  const nextBtn = document.getElementById('btn-drawer-next');
  const posEl = document.getElementById('drawer-nav-position');

  if (posEl) {
    posEl.textContent = currentIndex >= 0 && totalCount > 0
      ? `${currentIndex + 1} / ${totalCount}`
      : '—';
  }
  if (prevBtn) {
    prevBtn.disabled = currentIndex <= 0;
  }
  if (nextBtn) {
    nextBtn.disabled = currentIndex < 0 || currentIndex >= totalCount - 1;
  }
  const local = result.local_input || {};
  const cloud = result.cloud_audit || {};
  const verdict = result.rehydrated_verdict || {};
  const score = Number(verdict.score || 0);
  const isSelected = Boolean(result.selected_for_interview);
  const revealed = Boolean(result.identity_revealed || isSelected);
  const contact = extractContactInfo(result);

  const candNameEl = document.getElementById('drawer-cand-name');
  candNameEl.textContent = revealed
    ? contact.name
    : (result.candidate_id || 'CAND-????');
  candNameEl.className = revealed
    ? 'text-lg font-bold text-slate-900 truncate'
    : 'text-lg font-bold font-mono text-slate-900 truncate';

  document.getElementById('drawer-cand-meta').textContent = revealed
    ? `${result.candidate_id || 'CAND-????'}${result.source_filename ? ' · ' + result.source_filename : ''}`
    : 'Identidad oculta en modo ciego · Elige el candidato o pulsa "Revelar identidad" para ver contacto';

  const selectBtn = document.getElementById('btn-select-drawer-candidate');
  if (selectBtn) {
    if (isSelected) {
      selectBtn.textContent = 'Elegido ✓';
      selectBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 transition';
    } else {
      selectBtn.textContent = 'Elegir candidato';
      selectBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition';
    }
  }

  const toggleBtn = document.getElementById('btn-toggle-drawer-identity');
  if (toggleBtn) {
    if (revealed) {
      toggleBtn.textContent = 'Ocultar identidad';
      toggleBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition';
    } else {
      toggleBtn.textContent = 'Revelar identidad';
      toggleBtn.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white transition';
    }
  }

  const scoreBox = document.getElementById('drawer-score-box');
  document.getElementById('drawer-score').textContent = String(score);
  scoreBox.className = score >= 7
    ? 'w-14 h-14 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 flex flex-col items-center justify-center shrink-0'
    : (score >= 5
      ? 'w-14 h-14 rounded-2xl border border-amber-200 bg-amber-50 text-amber-800 flex flex-col items-center justify-center shrink-0'
      : 'w-14 h-14 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 flex flex-col items-center justify-center shrink-0');

  const recBadge = document.getElementById('drawer-rec-badge');
  recBadge.textContent = getConsistentRecommendation(score);
  recBadge.className = score >= 7
    ? 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800'
    : (score >= 5
      ? 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800'
      : 'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800');

  // Revealed contact card (visible when identity is revealed or candidate is chosen)
  const contactBox = document.getElementById('drawer-revealed-contact');
  const contactItemsEl = document.getElementById('drawer-contact-items');
  clearEl(contactItemsEl);
  const detections = Array.isArray(local.detections) ? local.detections : [];
  if (revealed) {
    contactBox.classList.remove('hidden');

    const appendContactTile = ({ label, value, href = '', copyable = false }) => {
      const box = document.createElement('div');
      box.className = 'bg-white border border-teal-100 rounded-lg px-3 py-2 min-w-0';
      const top = document.createElement('div');
      top.className = 'flex items-center justify-between gap-2';

      const lbl = document.createElement('p');
      lbl.className = 'text-[10px] font-semibold uppercase tracking-wider text-teal-700';
      lbl.textContent = label;
      top.appendChild(lbl);

      if (copyable) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'text-[10px] text-teal-700 hover:underline font-medium shrink-0';
        copyBtn.textContent = 'Copiar';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(value);
            copyBtn.textContent = '¡Copiado!';
            setTimeout(() => { copyBtn.textContent = 'Copiar'; }, 1200);
          } catch {
            // Clipboard blocked
          }
        });
        top.appendChild(copyBtn);
      }

      box.appendChild(top);

      if (href) {
        const link = document.createElement('a');
        link.href = href;
        if (/^https?:\/\//i.test(href)) {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        link.className = 'block text-xs font-semibold text-sky-700 hover:underline truncate mt-0.5';
        link.textContent = value;
        link.title = value;
        box.appendChild(link);
      } else {
        const val = document.createElement('p');
        val.className = 'text-xs font-medium text-slate-900 truncate mt-0.5';
        val.textContent = value;
        val.title = value;
        box.appendChild(val);
      }

      contactItemsEl.appendChild(box);
    };

    appendContactTile({ label: 'Nombre completo', value: contact.name });

    if (contact.email) {
      const subject = encodeURIComponent(`Entrevista - ${offerTitle || 'Proceso de selección'}`);
      appendContactTile({
        label: 'Correo electrónico',
        value: contact.email,
        href: `mailto:${contact.email}?subject=${subject}`,
        copyable: true
      });
    }

    if (contact.phone) {
      appendContactTile({
        label: 'Teléfono',
        value: contact.phone,
        href: `tel:${contact.phone.replace(/\s+/g, '')}`,
        copyable: true
      });
    }

    for (const rawUrl of contact.urls) {
      const safeHref = makeSafeHref(rawUrl);
      appendContactTile({
        label: 'Enlace profesional',
        value: rawUrl,
        href: safeHref
      });
    }

    if (result.source_filename) {
      appendContactTile({ label: 'Archivo CV', value: result.source_filename });
    }
  } else {
    contactBox.classList.add('hidden');
  }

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
      chip.title = revealed
        ? `${det.layer || ''} -> ${det.masked || '[REDACTED]'}`
        : `${det.layer || ''} -> Oculto en modo ciego`;

      const lbl = document.createElement('strong');
      lbl.textContent = `${det.label || det.type}:`;
      const val = document.createElement('span');
      val.className = 'truncate max-w-[200px]';
      val.textContent = revealed
        ? String(det.original || '')
        : String(det.masked || '[OCULTO]');
      chip.append(lbl, val);
      badgesEl.appendChild(chip);
    }
  }

  document.getElementById('drawer-blind-cv').textContent = cloud.outbound_blind_cv || '—';

  if (!preserveTab) {
    switchDrawerTab('report');
  }
  const scrollBody = document.getElementById('drawer-scroll-body');
  if (scrollBody) {
    scrollBody.scrollTop = 0;
  }
  drawer.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

export function closeInspectionDrawer() {
  const drawer = document.getElementById('inspection-drawer');
  drawer.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}
