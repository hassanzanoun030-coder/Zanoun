/** تبويبات واجهة المحاسبة — مستقل عن الصفحات لتفادي التبعيات الدائرية */
export type AccountingTabId =
  | 'dashboard'
  | 'quotations'
  | 'customers'
  | 'vendors'
  | 'chart'
  | 'journals'
  | 'ledger'
  | 'trial'
  | 'review'
  | 'reports'
  | 'configuration'
  | 'production';
