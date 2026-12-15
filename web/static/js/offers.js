/**
 * Per-offer store persisted in localStorage, plus UTF-8 safe shareable offer links.
 */

import { OFFER_PRESETS } from './presets.js';

const STORAGE_KEY = 'blindhire_offers_v2';

function makeId(prefix = 'offer') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u) {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeShareOfferUrl(offer) {
  const payload = {
    t: (offer.title || '').trim(),
    d: (offer.description || '').trim(),
    u: (offer.sourceUrl || '').trim()
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const encoded = bytesToBase64Url(jsonBytes);
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('offer', encoded);
  return url.toString();
}

export function decodeShareOfferParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('offer');
    if (!raw) return null;
    const jsonText = new TextDecoder().decode(base64UrlToBytes(raw));
    const parsed = JSON.parse(jsonText);
    if (!parsed || (!parsed.t && !parsed.d)) return null;
    return {
      title: String(parsed.t || 'Oferta compartida').trim(),
      description: String(parsed.d || '').trim(),
      sourceUrl: String(parsed.u || '').trim()
    };
  } catch {
    return null;
  }
}

export function loadStore() {
  let store = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.offers) && parsed.offers.length) {
        store = parsed;
      }
    }
  } catch {
    store = null;
  }

  if (!store) {
    const defaultPreset = OFFER_PRESETS.asir;
    const firstOffer = {
      id: makeId(),
      title: defaultPreset.title,
      description: defaultPreset.description,
      sourceUrl: '',
      createdAt: new Date().toISOString(),
      candidates: []
    };
    store = {
      activeOfferId: firstOffer.id,
      offers: [firstOffer]
    };
  }

  // Hydrate shared offer from ?offer=... if present
  const shared = decodeShareOfferParam();
  if (shared) {
    const existing = store.offers.find(
      (o) =>
        o.title.trim().toLowerCase() === shared.title.toLowerCase() &&
        o.description.trim() === shared.description
    );
    if (existing) {
      store.activeOfferId = existing.id;
    } else {
      const created = {
        id: makeId(),
        title: shared.title,
        description: shared.description,
        sourceUrl: shared.sourceUrl,
        createdAt: new Date().toISOString(),
        candidates: []
      };
      store.offers.unshift(created);
      store.activeOfferId = created.id;
    }
    // Clean URL query after importing so reloads don't duplicate
    const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }

  if (!store.offers.some((o) => o.id === store.activeOfferId)) {
    store.activeOfferId = store.offers[0].id;
  }

  saveStore(store);
  return { store, importedFromLink: Boolean(shared) };
}

export function saveStore(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function getActiveOffer(store) {
  return store.offers.find((o) => o.id === store.activeOfferId) || store.offers[0];
}

export function createOffer(store, { title = 'Nueva oferta de empleo', description = '', sourceUrl = '' } = {}) {
  const offer = {
    id: makeId(),
    title: title.trim() || 'Nueva oferta de empleo',
    description: description.trim(),
    sourceUrl: sourceUrl.trim(),
    createdAt: new Date().toISOString(),
    candidates: []
  };
  store.offers.unshift(offer);
  store.activeOfferId = offer.id;
  saveStore(store);
  return offer;
}

export function updateActiveOffer(store, patch) {
  const offer = getActiveOffer(store);
  if (!offer) return null;
  if (typeof patch.title === 'string') offer.title = patch.title;
  if (typeof patch.description === 'string') offer.description = patch.description;
  if (typeof patch.sourceUrl === 'string') offer.sourceUrl = patch.sourceUrl;
  saveStore(store);
  return offer;
}

export function deleteOffer(store, offerId) {
  if (store.offers.length <= 1) {
    // Keep at least one empty offer workspace
    const only = store.offers[0];
    only.title = 'Nueva oferta de empleo';
    only.description = '';
    only.sourceUrl = '';
    only.candidates = [];
    store.activeOfferId = only.id;
    saveStore(store);
    return store;
  }
  store.offers = store.offers.filter((o) => o.id !== offerId);
  if (store.activeOfferId === offerId) {
    store.activeOfferId = store.offers[0].id;
  }
  saveStore(store);
  return store;
}

function compactResultForStorage(result, sourceFilename = '') {
  const copy = { ...result };
  if (copy.local_input && typeof copy.local_input === 'object') {
    const { raw_preview: _drop, ...restLocal } = copy.local_input;
    copy.local_input = restLocal;
  }
  copy.source_filename = sourceFilename || copy.source_filename || '';
  copy.evaluated_at = copy.evaluated_at || copy.timestamp || new Date().toISOString();
  return copy;
}

export function addCandidateToOffer(store, offerId, result, sourceFilename = '') {
  const offer = store.offers.find((o) => o.id === offerId);
  if (!offer) return;
  const existing = (offer.candidates || []).find(
    (c) => c.candidate_id === result.candidate_id
  );
  const enriched = {
    ...compactResultForStorage(result, sourceFilename),
    identity_revealed: existing ? Boolean(existing.identity_revealed) : false,
    selected_for_interview: existing ? Boolean(existing.selected_for_interview) : false
  };
  offer.candidates = [
    enriched,
    ...(offer.candidates || []).filter((c) => c.candidate_id !== enriched.candidate_id)
  ];
  saveStore(store);
}

export function mergeBatchResultsIntoOffer(store, offerId, results = []) {
  const offer = store.offers.find((o) => o.id === offerId);
  if (!offer || !Array.isArray(results) || !results.length) return 0;

  const byId = new Map();
  for (const c of offer.candidates || []) {
    byId.set(c.candidate_id, c);
  }

  let addedCount = 0;
  for (const res of results) {
    if (!res || !res.candidate_id) continue;
    const prev = byId.get(res.candidate_id);
    if (!prev) addedCount += 1;
    byId.set(res.candidate_id, {
      ...compactResultForStorage(res, res.source_filename),
      identity_revealed: prev ? Boolean(prev.identity_revealed) : false,
      selected_for_interview: prev ? Boolean(prev.selected_for_interview) : false
    });
  }

  offer.candidates = Array.from(byId.values());
  saveStore(store);
  return addedCount;
}

export function setCandidateSelected(store, offerId, candidateId, selected) {
  const offer = store.offers.find((o) => o.id === offerId);
  if (!offer) return null;
  const target = (offer.candidates || []).find((c) => c.candidate_id === candidateId);
  if (!target) return null;
  target.selected_for_interview = Boolean(selected);
  if (target.selected_for_interview) {
    target.identity_revealed = true;
  }
  saveStore(store);
  return target;
}

export function setCandidateIdentityRevealed(store, offerId, candidateId, revealed) {
  const offer = store.offers.find((o) => o.id === offerId);
  if (!offer) return null;
  const target = (offer.candidates || []).find((c) => c.candidate_id === candidateId);
  if (!target) return null;
  target.identity_revealed = Boolean(revealed);
  saveStore(store);
  return target;
}

export function setOfferIdentitiesRevealed(store, offerId, { minScore = 0, revealed = true } = {}) {
  const offer = store.offers.find((o) => o.id === offerId);
  if (!offer) return 0;
  let updated = 0;
  for (const cand of offer.candidates || []) {
    const score = Number(cand.rehydrated_verdict?.score || 0);
    if (score >= minScore) {
      if (Boolean(cand.identity_revealed) !== Boolean(revealed)) {
        cand.identity_revealed = Boolean(revealed);
        updated += 1;
      }
    }
  }
  saveStore(store);
  return updated;
}

export function removeCandidateFromOffer(store, offerId, candidateId) {
  const offer = store.offers.find((o) => o.id === offerId);
  if (!offer) return;
  offer.candidates = (offer.candidates || []).filter((c) => c.candidate_id !== candidateId);
  saveStore(store);
}

export function clearOfferCandidates(store, offerId) {
  const offer = store.offers.find((o) => o.id === offerId);
  if (!offer) return;
  offer.candidates = [];
  saveStore(store);
}
