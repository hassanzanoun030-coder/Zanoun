/**
 * منطق المحاسبة: شجرة الحسابات، القيود، الأستاذ، ميزان المراجعة، تقارير مبسطة.
 */
import crypto from 'crypto';
import type {
  AccountingDatabase,
  ChartAccount,
  JournalEntry,
  JournalLine,
  JournalStatus,
  AccountType,
} from './types.js';
import { loadAccountingDb, saveAccountingDb, withAccountingLock } from './store.js';

const round2 = (n: number) => Math.round(n * 100) / 100;

export function listAccounts(dataRoot: string): ChartAccount[] {
  return loadAccountingDb(dataRoot).accounts;
}

export function getAccountById(db: AccountingDatabase, id: string) {
  return db.accounts.find((a) => a.id === id);
}

function nextCode(db: AccountingDatabase, parentId: string | null): string {
  const siblings = db.accounts.filter((a) => a.parentId === parentId);
  const maxNum = siblings.reduce((m, a) => {
    const n = parseInt(a.code.replace(/\D/g, ''), 10);
    return Number.isFinite(n) ? Math.max(m, n) : m;
  }, 0);
  const parent = parentId ? db.accounts.find((a) => a.id === parentId) : null;
  const prefix = parent ? parent.code : '';
  return `${prefix}${maxNum + 1}`;
}

export function createAccount(
  dataRoot: string,
  body: {
    nameAr: string;
    nameEn?: string;
    type: AccountType;
    parentId?: string | null;
    isPostable?: boolean;
  }
) {
  return withAccountingLock(dataRoot, (db) => {
    const parentId = body.parentId ?? null;
    if (parentId) {
      const p = getAccountById(db, parentId);
      if (!p) throw new Error('الحساب الأب غير موجود');
    }
    const code = nextCode(db, parentId);
    const level = parentId ? (getAccountById(db, parentId)!.level + 1) : 1;
    const t = new Date().toISOString();
    const acc: ChartAccount = {
      id: crypto.randomUUID(),
      code,
      nameAr: body.nameAr,
      nameEn: body.nameEn || body.nameAr,
      type: body.type,
      parentId,
      level,
      isPostable: body.isPostable ?? true,
      createdAt: t,
      updatedAt: t,
    };
    db.accounts.push(acc);
    db.nextAccountSeq += 1;
    return acc;
  });
}

export function updateAccount(
  dataRoot: string,
  id: string,
  patch: Partial<Pick<ChartAccount, 'nameAr' | 'nameEn' | 'isPostable' | 'defaultCostCenterId'>>
) {
  return withAccountingLock(dataRoot, (db) => {
    const acc = getAccountById(db, id);
    if (!acc) throw new Error('الحساب غير موجود');
    if (patch.nameAr != null) acc.nameAr = patch.nameAr;
    if (patch.nameEn != null) acc.nameEn = patch.nameEn;
    if (patch.isPostable != null) acc.isPostable = patch.isPostable;
    if (patch.defaultCostCenterId !== undefined) acc.defaultCostCenterId = patch.defaultCostCenterId;
    acc.updatedAt = new Date().toISOString();
    return acc;
  });
}

export function deleteAccount(dataRoot: string, id: string) {
  return withAccountingLock(dataRoot, (db) => {
    if (db.accounts.some((a) => a.parentId === id)) throw new Error('لا يمكن الحذف: يوجد حسابات فرعية');
    if (db.journals.some((j) => j.lines.some((l) => l.accountId === id)))
      throw new Error('لا يمكن الحذف: الحساب له حركات');
    const i = db.accounts.findIndex((a) => a.id === id);
    if (i === -1) throw new Error('الحساب غير موجود');
    db.accounts.splice(i, 1);
    return { ok: true };
  });
}

function validateBalanced(lines: JournalLine[]) {
  const d = round2(lines.reduce((s, l) => s + (l.debit || 0), 0));
  const c = round2(lines.reduce((s, l) => s + (l.credit || 0), 0));
  if (d !== c) throw new Error(`القيد غير متوازن: مدين ${d} دائن ${c}`);
  if (lines.length < 2) throw new Error('القيد يجب أن يحتوي سطرين على الأقل');
  for (const l of lines) {
    if ((l.debit > 0 && l.credit > 0) || (l.debit < 0 || l.credit < 0))
      throw new Error('كل سطر مدين أو دائن فقط وبقيم غير سالبة');
    if (l.debit === 0 && l.credit === 0) throw new Error('سطر بلا مبلغ');
  }
}

export function listJournals(dataRoot: string, opts?: { status?: JournalStatus; from?: string; to?: string }) {
  let j = loadAccountingDb(dataRoot).journals;
  if (opts?.status) j = j.filter((x) => x.status === opts.status);
  if (opts?.from) j = j.filter((x) => x.date >= opts.from!);
  if (opts?.to) j = j.filter((x) => x.date <= opts.to!);
  return j.sort((a, b) => b.entryNumber - a.entryNumber);
}

export function createJournal(
  dataRoot: string,
  body: {
    date: string;
    descriptionAr: string;
    descriptionEn?: string;
    lines: Omit<JournalLine, 'id'>[];
    productionOrderId?: string | null;
    productionOrderNumber?: string | null;
    createdBy?: string | null;
  }
) {
  const lines: JournalLine[] = body.lines.map((l) => ({
    ...l,
    id: crypto.randomUUID(),
    debit: round2(l.debit || 0),
    credit: round2(l.credit || 0),
  }));
  validateBalanced(lines);

  return withAccountingLock(dataRoot, (db) => {
    for (const l of lines) {
      const acc = getAccountById(db, l.accountId);
      if (!acc) throw new Error('حساب غير موجود في القيد');
      if (!acc.isPostable) throw new Error(`الحساب ${acc.code} غير قابل للترحيل`);
    }
    const t = new Date().toISOString();
    const entry: JournalEntry = {
      id: crypto.randomUUID(),
      entryNumber: db.nextJournalNumber++,
      date: body.date,
      descriptionAr: body.descriptionAr,
      descriptionEn: body.descriptionEn,
      status: 'draft',
      lines,
      productionOrderId: body.productionOrderId ?? null,
      productionOrderNumber: body.productionOrderNumber ?? null,
      createdAt: t,
      updatedAt: t,
      createdBy: body.createdBy ?? null,
    };
    db.journals.push(entry);
    return entry;
  });
}

export function updateJournal(
  dataRoot: string,
  id: string,
  body: Partial<Pick<JournalEntry, 'date' | 'descriptionAr' | 'descriptionEn'>> & { lines?: Omit<JournalLine, 'id'>[] }
) {
  return withAccountingLock(dataRoot, (db) => {
    const j = db.journals.find((x) => x.id === id);
    if (!j) throw new Error('القيد غير موجود');
    if (j.status === 'posted') throw new Error('لا يمكن تعديل قيد مرحّل');
    if (body.date) j.date = body.date;
    if (body.descriptionAr != null) j.descriptionAr = body.descriptionAr;
    if (body.descriptionEn != null) j.descriptionEn = body.descriptionEn;
    if (body.lines) {
      const lines: JournalLine[] = body.lines.map((l) => ({
        ...l,
        id: crypto.randomUUID(),
        debit: round2(l.debit || 0),
        credit: round2(l.credit || 0),
      }));
      validateBalanced(lines);
      for (const l of lines) {
        const acc = getAccountById(db, l.accountId);
        if (!acc) throw new Error('حساب غير موجود');
        if (!acc.isPostable) throw new Error(`الحساب ${acc.code} غير قابل للترحيل`);
      }
      j.lines = lines;
    }
    j.updatedAt = new Date().toISOString();
    return j;
  });
}

export function deleteJournal(dataRoot: string, id: string) {
  return withAccountingLock(dataRoot, (db) => {
    const j = db.journals.find((x) => x.id === id);
    if (!j) throw new Error('القيد غير موجود');
    if (j.status === 'posted') throw new Error('لا يمكن حذف قيد مرحّل (استخدم قيد عكسي)');
    db.journals = db.journals.filter((x) => x.id !== id);
    return { ok: true };
  });
}

export function postJournal(dataRoot: string, id: string) {
  return withAccountingLock(dataRoot, (db) => {
    const j = db.journals.find((x) => x.id === id);
    if (!j) throw new Error('القيد غير موجود');
    if (j.status === 'posted') throw new Error('القيد مرحّل مسبقاً');
    validateBalanced(j.lines);
    j.status = 'posted';
    j.postedAt = new Date().toISOString();
    j.updatedAt = j.postedAt;
    return j;
  });
}

/** حركة الحساب — الأستاذ العام */
export function getLedger(
  dataRoot: string,
  accountId: string,
  opts: { from?: string; to?: string }
) {
  const db = loadAccountingDb(dataRoot);
  const acc = getAccountById(db, accountId);
  if (!acc) throw new Error('الحساب غير موجود');

  const from = opts.from || '1970-01-01';
  const to = opts.to || '9999-12-31';

  const posted = db.journals
    .filter((j) => j.status === 'posted' && j.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.entryNumber - b.entryNumber);

  const normalBalance = (t: AccountType) => (t === 'asset' || t === 'expense' ? 1 : -1);
  const sign = normalBalance(acc.type);

  let opening = 0;
  for (const j of posted) {
    if (j.date >= from) break;
    for (const l of j.lines) {
      if (l.accountId !== accountId) continue;
      opening += (l.debit - l.credit) * sign;
    }
  }
  opening = round2(opening);

  const rows: {
    date: string;
    entryNumber: number;
    description: string;
    debit: number;
    credit: number;
    balance: number;
    refType?: string | null;
    refId?: string | null;
  }[] = [];

  let run = opening;
  for (const j of posted) {
    if (j.date < from) continue;
    for (const l of j.lines) {
      if (l.accountId !== accountId) continue;
      const debit = l.debit;
      const credit = l.credit;
      const delta = round2((debit - credit) * sign);
      run = round2(run + delta);
      rows.push({
        date: j.date,
        entryNumber: j.entryNumber,
        description: j.descriptionAr,
        debit,
        credit,
        balance: run,
        refType: l.refType,
        refId: l.refId,
      });
    }
  }

  return {
    account: acc,
    openingBalance: opening,
    lines: rows,
    closingBalance: run,
  };
}

/** ميزان المراجعة */
export function getTrialBalance(dataRoot: string, asOf: string, _mode: 'before_close' | 'after_close' = 'before_close') {
  const db = loadAccountingDb(dataRoot);
  const posted = db.journals.filter((j) => j.status === 'posted' && j.date <= asOf);

  const totals = new Map<string, { debit: number; credit: number }>();
  for (const j of posted) {
    for (const l of j.lines) {
      const cur = totals.get(l.accountId) || { debit: 0, credit: 0 };
      cur.debit += l.debit;
      cur.credit += l.credit;
      totals.set(l.accountId, cur);
    }
  }

  const rows = db.accounts
    .filter((a) => a.isPostable)
    .map((a) => {
      const t = totals.get(a.id) || { debit: 0, credit: 0 };
      const debit = round2(t.debit);
      const credit = round2(t.credit);
      return {
        accountId: a.id,
        code: a.code,
        nameAr: a.nameAr,
        nameEn: a.nameEn,
        type: a.type,
        debit,
        credit,
      };
    })
    .filter((r) => r.debit !== 0 || r.credit !== 0);

  const sumD = round2(rows.reduce((s, r) => s + r.debit, 0));
  const sumC = round2(rows.reduce((s, r) => s + r.credit, 0));
  return { asOf, rows, totalDebit: sumD, totalCredit: sumC, balanced: sumD === sumC };
}

/** قائمة الدخل المبسطة */
export function getIncomeStatement(dataRoot: string, from: string, to: string) {
  const db = loadAccountingDb(dataRoot);
  const posted = db.journals.filter((j) => j.status === 'posted' && j.date >= from && j.date <= to);
  const byAccount = new Map<string, { debit: number; credit: number }>();
  for (const j of posted) {
    for (const l of j.lines) {
      const cur = byAccount.get(l.accountId) || { debit: 0, credit: 0 };
      cur.debit += l.debit;
      cur.credit += l.credit;
      byAccount.set(l.accountId, cur);
    }
  }

  let revenue = 0;
  let expense = 0;
  const detail: { code: string; nameAr: string; amount: number }[] = [];

  for (const a of db.accounts.filter((x) => x.isPostable)) {
    const m = byAccount.get(a.id);
    if (!m) continue;
    if (a.type === 'revenue') {
      const amt = round2(m.credit - m.debit);
      revenue += amt;
      if (amt) detail.push({ code: a.code, nameAr: a.nameAr, amount: amt });
    }
    if (a.type === 'expense') {
      const amt = round2(m.debit - m.credit);
      expense += amt;
      if (amt) detail.push({ code: a.code, nameAr: a.nameAr, amount: -amt });
    }
  }

  const net = round2(revenue - expense);
  return { from, to, revenue: round2(revenue), expense: round2(expense), net, detail };
}

/** ميزانية عمومية مبسطة — أصول وخصوم وحقوق من أرصدة الحسابات؛ صافي الأرباح من قائمة الدخل حتى التاريخ (غير مغلق تلقائياً على الحساب 32) */
export function getBalanceSheet(dataRoot: string, asOf: string) {
  const db = loadAccountingDb(dataRoot);
  const posted = db.journals.filter((j) => j.status === 'posted' && j.date <= asOf);
  const byAccount = new Map<string, { debit: number; credit: number }>();
  for (const j of posted) {
    for (const l of j.lines) {
      const cur = byAccount.get(l.accountId) || { debit: 0, credit: 0 };
      cur.debit += l.debit;
      cur.credit += l.credit;
      byAccount.set(l.accountId, cur);
    }
  }

  const pack = (type: AccountType) => {
    let sum = 0;
    const lines: { code: string; nameAr: string; balance: number }[] = [];
    for (const a of db.accounts.filter((x) => x.isPostable && x.type === type)) {
      const m = byAccount.get(a.id);
      if (!m) continue;
      let bal = 0;
      if (type === 'asset' || type === 'expense') bal = round2(m.debit - m.credit);
      else bal = round2(m.credit - m.debit);
      if (bal === 0) continue;
      sum += bal;
      lines.push({ code: a.code, nameAr: a.nameAr, balance: bal });
    }
    return { total: round2(sum), lines };
  };

  const assets = pack('asset');
  const liabilities = pack('liability');
  const equity = pack('equity');
  const inc = getIncomeStatement(dataRoot, '1970-01-01', asOf);
  const equityAndPl = round2(equity.total + inc.net);
  return {
    asOf,
    assets,
    liabilities,
    equity,
    cumulativeNetIncome: inc.net,
    equityPlusNetIncome: equityAndPl,
    /** فرق بسيط يوضح عدم إقفال الميزانية تلقائياً */
    check: round2(assets.total - (liabilities.total + equityAndPl)),
  };
}

/** قيد تلقائي من أمر إنتاج: خصم خام، WIP، تكلفة تقديرية */
export function createProductionJournalDraft(
  dataRoot: string,
  body: {
    operationOrderId: string;
    operationOrderNumber: string;
    date: string;
    rawMaterialCost: number;
    laborAndOverheadCost: number;
    wipAccountCode?: string;
    rmAccountCode?: string;
    expenseManufacturingCode?: string;
    createdBy?: string | null;
  }
) {
  const db = loadAccountingDb(dataRoot);
  const findByCode = (code: string) => {
    const a = db.accounts.find((x) => x.code === code);
    if (!a) throw new Error(`حساب غير موجود في الشجرة: ${code}`);
    return a;
  };

  const wip = findByCode(body.wipAccountCode || '14');
  const rm = findByCode(body.rmAccountCode || '13');
  const mfg = findByCode(body.expenseManufacturingCode || '52');

  const raw = round2(body.rawMaterialCost || 0);
  const labor = round2(body.laborAndOverheadCost || 0);

  const lines: Omit<JournalLine, 'id'>[] = [];
  if (raw > 0) {
    lines.push({
      accountId: wip.id,
      debit: raw,
      credit: 0,
      refType: 'operation_order',
      refId: body.operationOrderId,
      memo: 'ترحيل مواد خام لأمر إنتاج',
    });
    lines.push({
      accountId: rm.id,
      debit: 0,
      credit: raw,
      refType: 'operation_order',
      refId: body.operationOrderId,
      memo: 'خصم مخزون مواد خام',
    });
  }
  if (labor > 0) {
    lines.push({
      accountId: wip.id,
      debit: labor,
      credit: 0,
      refType: 'operation_order',
      refId: body.operationOrderId,
      memo: 'تكلفة أجور وتشغيل مخصصة للأمر',
    });
    lines.push({
      accountId: mfg.id,
      debit: 0,
      credit: labor,
      refType: 'operation_order',
      refId: body.operationOrderId,
      memo: 'مصروف تشغيل',
    });
  }

  if (lines.length === 0) throw new Error('لا توجد مبالغ لإنشاء القيد');

  return createJournal(dataRoot, {
    date: body.date,
    descriptionAr: `قيد إنتاج — أمر ${body.operationOrderNumber}`,
    descriptionEn: `Production entry — order ${body.operationOrderNumber}`,
    lines,
    productionOrderId: body.operationOrderId,
    productionOrderNumber: body.operationOrderNumber,
    createdBy: body.createdBy,
  });
}

export function setDefaultVatRate(dataRoot: string, rate: number) {
  return withAccountingLock(dataRoot, (db) => {
    db.defaultVatRate = rate;
    return { defaultVatRate: rate };
  });
}

export function getAccountingMeta(dataRoot: string) {
  const db = loadAccountingDb(dataRoot);
  return {
    defaultVatRate: db.defaultVatRate,
    updatedAt: db.updatedAt,
    journalCount: db.journals.length,
    postedCount: db.journals.filter((j) => j.status === 'posted').length,
  };
}
