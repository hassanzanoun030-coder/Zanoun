import { useSyncExternalStore } from 'react';

export interface AutocompleteState {
  activeFieldId: string | null;
  activeEntity: string | null;
  query: string;
  isOpen: boolean;
  requestVersion: number;
}

const closedState: AutocompleteState = {
  activeFieldId: null,
  activeEntity: null,
  query: '',
  isOpen: false,
  requestVersion: 0
};

let state = closedState;
const listeners = new Set<() => void>();

const publish = (nextState: AutocompleteState) => {
  state = nextState;
  listeners.forEach(listener => listener());
};

export const autocompleteManager = {
  getSnapshot: () => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  close: () => publish({ ...closedState, requestVersion: state.requestVersion + 1 }),
  focus: (fieldId: string) => {
    if (state.activeFieldId !== fieldId) {
      publish({ ...closedState, activeFieldId: fieldId, requestVersion: state.requestVersion + 1 });
    }
  },
  open: (fieldId: string, entity: string, query: string) => {
    publish({
      activeFieldId: fieldId,
      activeEntity: entity,
      query,
      isOpen: true,
      requestVersion: state.requestVersion + 1
    });
  }
};

export const useAutocompleteState = () => useSyncExternalStore(
  autocompleteManager.subscribe,
  autocompleteManager.getSnapshot,
  autocompleteManager.getSnapshot
);

export const normalizeAutocompleteText = (value: string) => value
  .trim()
  .toLocaleLowerCase()
  .normalize('NFD')
  .replace(/[\u064B-\u065F\u0670]/g, '')
  .replace(/[إأآ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي');
