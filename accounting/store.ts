import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { AccountingDatabase, ChartAccount } from './types';

const DB_VERSION = 1 as const;

function nowIso() {
  return new Date().toISOString();
}

function defaultChart(): ChartAccount[] {
  const t = nowIso();
  const rows: Omit<ChartAccount, 'id'>[] = [
    { code: '1', nameAr: 'الأصول', nameEn: 'Assets', type: 'asset', parentId: null, level: 1, isPostable: false, createdAt: t, updatedAt: t },
    { code: '11', nameAr: 'الصندوق', nameEn: 'Cash on hand', type: 'asset', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '12', nameAr: 'البنوك', nameEn: 'Banks', type: 'asset', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '13', nameAr: 'مخزون المواد الخام', nameEn: 'Raw materials inventory', type: 'asset', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '14', nameAr: 'إنتاج تحت التشغيل', nameEn: 'WIP', type: 'asset', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '15', nameAr: 'مخزون المنتج التام', nameEn: 'Finished goods', type: 'asset', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '2', nameAr: 'الخصوم', nameEn: 'Liabilities', type: 'liability', parentId: null, level: 1, isPostable: false, createdAt: t, updatedAt: t },
    { code: '21', nameAr: 'الموردون', nameEn: 'Accounts payable', type: 'liability', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '22', nameAr: 'ضريبة القيمة المضافة مستحقة', nameEn: 'VAT payable', type: 'liability', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '3', nameAr: 'حقوق الملكية', nameEn: 'Equity', type: 'equity', parentId: null, level: 1, isPostable: false, createdAt: t, updatedAt: t },
    { code: '31', nameAr: 'رأس المال', nameEn: 'Capital', type: 'equity', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '32', nameAr: 'أرباح محتجزة', nameEn: 'Retained earnings', type: 'equity', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '4', nameAr: 'الإيرادات', nameEn: 'Revenue', type: 'revenue', parentId: null, level: 1, isPostable: false, createdAt: t, updatedAt: t },
    { code: '41', nameAr: 'إيرادات المبيعات', nameEn: 'Sales revenue', type: 'revenue', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '5', nameAr: 'المصروفات', nameEn: 'Expenses', type: 'expense', parentId: null, level: 1, isPostable: false, createdAt: t, updatedAt: t },
    { code: '51', nameAr: 'تكلفة المواد المستهلكة', nameEn: 'Material consumption', type: 'expense', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '52', nameAr: 'أجور وتشغيل', nameEn: 'Labor & manufacturing OH', type: 'expense', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
    { code: '53', nameAr: 'مصروفات عمومية', nameEn: 'G&A expenses', type: 'expense', parentId: null, level: 2, isPostable: true, createdAt: t, updatedAt: t },
  ];

  /** ربط الأب بالمعرّف بعد توليد المعرفات */
  const byCode = new Map<string, string>();
  const accounts: ChartAccount[] = rows.map((r) => {
    const id = crypto.randomUUID();
    byCode.set(r.code, id);
    return { ...r, id, parentId: null };
  });

  const rootByType: Partial<Record<string, string>> = {};
  for (const a of accounts) {
    if (a.code.length === 1) rootByType[a.type] = a.id;
  }
  for (const a of accounts) {
    if (a.code.length === 1) continue;
    const first = a.code[0];
    const parent = accounts.find((x) => x.code === first);
    if (parent) a.parentId = parent.id;
  }
  return accounts;
}

export function emptyDb(): AccountingDatabase {
  const accounts = defaultChart();
  return {
    version: DB_VERSION,
    accounts,
    costCenters: [],
    journals: [],
    cashboxes: [],
    banks: [],
    defaultVatRate: 14,
    nextAccountSeq: accounts.length + 1,
    nextJournalNumber: 1,
    closedPeriodsEnd: [],
    updatedAt: nowIso(),
  };
}

export function getAccountingDir(dataRoot: string) {
  return path.join(dataRoot, 'accounting');
}

export function getAccountingFilePath(dataRoot: string) {
  return path.join(getAccountingDir(dataRoot), 'accounting-db.json');
}

export function loadAccountingDb(dataRoot: string): AccountingDatabase {
  const file = getAccountingFilePath(dataRoot);
  try {
    if (!fs.existsSync(file)) {
      const dir = getAccountingDir(dataRoot);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const fresh = emptyDb();
      fs.writeFileSync(file, JSON.stringify(fresh, null, 2), 'utf8');
      return fresh;
    }
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw) as AccountingDatabase;
    if (!parsed.accounts?.length) {
      const fresh = emptyDb();
      fs.writeFileSync(file, JSON.stringify(fresh, null, 2), 'utf8');
      return fresh;
    }
    return parsed;
  } catch (e) {
    console.error('[Accounting] load failed, using empty DB', e);
    return emptyDb();
  }
}

export function saveAccountingDb(dataRoot: string, db: AccountingDatabase) {
  const file = getAccountingFilePath(dataRoot);
  const dir = getAccountingDir(dataRoot);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  db.updatedAt = nowIso();
  fs.writeFileSync(file, JSON.stringify(db, null, 2), 'utf8');
}

/** قفل بسيط للكتابة المتزامنة */
export async function withAccountingLock<T>(dataRoot: string, fn: (db: AccountingDatabase) => T): Promise<T> {
  const lockFile = path.join(getAccountingDir(dataRoot), '.write-lock');
  const maxWait = 5000;
  const start = Date.now();
  while (fs.existsSync(lockFile)) {
    if (Date.now() - start > maxWait) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  try {
    fs.writeFileSync(lockFile, String(process.pid), 'utf8');
    const db = loadAccountingDb(dataRoot);
    const result = fn(db);
    saveAccountingDb(dataRoot, db);
    return result;
  } finally {
    try {
      if (fs.existsSync(lockFile)) fs.unlinkSync(lockFile);
    } catch {
      /* ignore */
    }
  }
}
