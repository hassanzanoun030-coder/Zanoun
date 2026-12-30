/**
 * أنواع نظام المحاسبة — Zanoun Accounting Module
 * تخزين ملف JSON تحت مجلد بيانات التطبيق (جاهز للترحيل لاحقاً إلى SQLite).
 */

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export type JournalStatus = 'draft' | 'posted';

export interface ChartAccount {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  type: AccountType;
  parentId: string | null;
  level: number;
  isPostable: boolean;
  /** مركز تكلفة افتراضي اختياري */
  defaultCostCenterId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CostCenter {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface JournalLine {
  id: string;
  accountId: string;
  debit: number;
  credit: number;
  costCenterId?: string | null;
  /** مرجع: فاتورة، أمر إنتاج، سند، إلخ */
  refType?: string | null;
  refId?: string | null;
  memo?: string;
}

export interface JournalEntry {
  id: string;
  entryNumber: number;
  date: string; // YYYY-MM-DD
  descriptionAr: string;
  descriptionEn?: string;
  status: JournalStatus;
  lines: JournalLine[];
  /** ربط بأمر إنتاج */
  productionOrderId?: string | null;
  productionOrderNumber?: string | null;
  createdAt: string;
  updatedAt: string;
  postedAt?: string | null;
  createdBy?: string | null;
}

export interface Cashbox {
  id: string;
  nameAr: string;
  nameEn: string;
  accountId: string;
}

export interface BankAccount {
  id: string;
  nameAr: string;
  nameEn: string;
  accountId: string;
  iban?: string;
}

export interface AccountingDatabase {
  version: 1;
  accounts: ChartAccount[];
  costCenters: CostCenter[];
  journals: JournalEntry[];
  cashboxes: Cashbox[];
  banks: BankAccount[];
  /** نسبة ضريبة القيمة المضافة الافتراضية */
  defaultVatRate: number;
  nextAccountSeq: number;
  nextJournalNumber: number;
  /** فترات إقفال مبسطة */
  closedPeriodsEnd: string[];
  updatedAt: string;
}
