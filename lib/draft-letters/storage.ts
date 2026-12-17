'use client';

import { SAMPLE_ADDRESS_BLOCKS } from '@/lib/draft-letters/sample-catalog';
import type {
  AddressBlockRecord,
  DraftLetterRecord,
  DraftLettersPersistedState,
} from '@/lib/draft-letters/types';

const STORAGE_KEY = 'draft-letters-v1';

function emptyState(): DraftLettersPersistedState {
  return {
    drafts: [],
    customAddressBlocks: [],
    sequenceByDocumentType: { Department: 858 },
  };
}

export function loadDraftLettersState(): DraftLettersPersistedState {
  if (typeof window === 'undefined') return emptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as DraftLettersPersistedState;
    return {
      drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
      customAddressBlocks: Array.isArray(parsed.customAddressBlocks)
        ? parsed.customAddressBlocks
        : [],
      sequenceByDocumentType:
        parsed.sequenceByDocumentType &&
        typeof parsed.sequenceByDocumentType === 'object'
          ? parsed.sequenceByDocumentType
          : { Department: 858 },
    };
  } catch {
    return emptyState();
  }
}

export function saveDraftLettersState(state: DraftLettersPersistedState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function getAllAddressBlocks(
  custom: AddressBlockRecord[],
): AddressBlockRecord[] {
  return [...SAMPLE_ADDRESS_BLOCKS, ...custom].filter((a) => a.active);
}

export function upsertDraft(
  state: DraftLettersPersistedState,
  draft: DraftLetterRecord,
): DraftLettersPersistedState {
  const idx = state.drafts.findIndex((d) => d.id === draft.id);
  const drafts =
    idx === -1
      ? [draft, ...state.drafts]
      : state.drafts.map((d, i) => (i === idx ? draft : d));
  return { ...state, drafts };
}

export function deleteDraft(
  state: DraftLettersPersistedState,
  id: string,
): DraftLettersPersistedState {
  return { ...state, drafts: state.drafts.filter((d) => d.id !== id) };
}

export function addCustomAddressBlock(
  state: DraftLettersPersistedState,
  block: AddressBlockRecord,
): DraftLettersPersistedState {
  return {
    ...state,
    customAddressBlocks: [...state.customAddressBlocks, block],
  };
}