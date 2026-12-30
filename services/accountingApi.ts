import { fetchApi } from '../src/services/api';

const BASE = '/api/accounting';

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const t = await res.text();
    try {
      const j = JSON.parse(t);
      throw new Error(j.error || t || res.statusText);
    } catch {
      throw new Error(t || res.statusText);
    }
  }
  return res.json() as Promise<T>;
}

export type AccountingMeta = {
  defaultVatRate: number;
  journalCount: number;
  postedCount: number;
  updatedAt: string;
};

export const accountingApi = {
  meta: async () => {
    const res = await fetchApi(`${BASE}/meta`);
    return json<AccountingMeta>(res);
  },

  listAccounts: async () => {
    const res = await fetchApi(`${BASE}/accounts`);
    return json<{ accounts: import('../accounting/types').ChartAccount[] }>(res);
  },

  createAccount: async (body: {
    nameAr: string;
    nameEn?: string;
    type: import('../accounting/types').AccountType;
    parentId?: string | null;
    isPostable?: boolean;
  }) => {
    const res = await fetchApi(`${BASE}/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return json(res);
  },

  updateAccount: async (id: string, patch: Record<string, unknown>) => {
    const res = await fetchApi(`${BASE}/accounts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    return json(res);
  },

  deleteAccount: async (id: string) => {
    const res = await fetchApi(`${BASE}/accounts/${id}`, { method: 'DELETE' });
    return json(res);
  },

  listJournals: async (q?: { status?: string; from?: string; to?: string }) => {
    const p = new URLSearchParams();
    if (q?.status) p.set('status', q.status);
    if (q?.from) p.set('from', q.from);
    if (q?.to) p.set('to', q.to);
    const qs = p.toString();
    const res = await fetchApi(`${BASE}/journals${qs ? `?${qs}` : ''}`);
    return json<{ journals: import('../accounting/types').JournalEntry[] }>(res);
  },

  createJournal: async (body: unknown) => {
    const res = await fetchApi(`${BASE}/journals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return json(res);
  },

  updateJournal: async (id: string, body: unknown) => {
    const res = await fetchApi(`${BASE}/journals/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return json(res);
  },

  deleteJournal: async (id: string) => {
    const res = await fetchApi(`${BASE}/journals/${id}`, { method: 'DELETE' });
    return json(res);
  },

  postJournal: async (id: string) => {
    const res = await fetchApi(`${BASE}/journals/${id}/post`, { method: 'POST' });
    return json(res);
  },

  ledger: async (accountId: string, from?: string, to?: string) => {
    const p = new URLSearchParams();
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    const qs = p.toString();
    const res = await fetchApi(`${BASE}/ledger/${accountId}${qs ? `?${qs}` : ''}`);
    return json(res);
  },

  trialBalance: async (date: string, mode?: string) => {
    const res = await fetchApi(`${BASE}/trial-balance?date=${encodeURIComponent(date)}&mode=${mode || 'before_close'}`);
    return json(res);
  },

  incomeStatement: async (from: string, to: string) => {
    const res = await fetchApi(
      `${BASE}/reports/income-statement?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
    );
    return json(res);
  },

  balanceSheet: async (asOf: string) => {
    const res = await fetchApi(`${BASE}/reports/balance-sheet?asOf=${encodeURIComponent(asOf)}`);
    return json(res);
  },

  fromProduction: async (body: {
    operationOrderId: string;
    operationOrderNumber: string;
    date: string;
    rawMaterialCost: number;
    laborAndOverheadCost: number;
    createdBy?: string | null;
  }) => {
    const res = await fetchApi(`${BASE}/journals/from-production`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return json(res);
  },

  setVatRate: async (rate: number) => {
    const res = await fetchApi(`${BASE}/settings/vat-rate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rate }),
    });
    return json(res);
  },
};
