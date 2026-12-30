import type { AccountingTabId } from './accountingTabId';

export type AccountingNavTarget = {
  tab: AccountingTabId;
  leaf?: string;
};

export type AccountingMenuLeaf = {
  id: string;
  labelKey: string;
} & AccountingNavTarget;

export type AccountingMenuSection = {
  /** عنوان القسم داخل القائمة المنسدلة (فارغ = بدون عنوان) */
  labelKey: string;
  items: AccountingMenuLeaf[];
};

export type AccountingMenuGroupIcon =
  | 'dashboard'
  | 'pen'
  | 'users'
  | 'building'
  | 'bookMarked'
  | 'clipboard'
  | 'spreadsheet'
  | 'sliders'
  | 'factory';

export type AccountingMenuGroup = {
  id: string;
  icon: AccountingMenuGroupIcon;
  labelKey: string;
  requiresQuotations?: boolean;
  sections?: AccountingMenuSection[];
  /** عناصر بدون تجميع تحت عنوان فرعي */
  flatItems?: AccountingMenuLeaf[];
};

/** يحدد ما إن كان التبويب/الورقة الحالية تنتمي لهذه المجموعة */
export function groupMatchesActive(
  group: AccountingMenuGroup,
  tab: AccountingTabId,
  leaf: string | undefined
): boolean {
  const targets: AccountingNavTarget[] = [];
  if (group.flatItems) {
    for (const it of group.flatItems) targets.push({ tab: it.tab, leaf: it.leaf });
  }
  if (group.sections) {
    for (const sec of group.sections) {
      for (const it of sec.items) targets.push({ tab: it.tab, leaf: it.leaf });
    }
  }
  return targets.some((t) => {
    if (t.tab !== tab) return false;
    if (t.leaf === undefined) return leaf === undefined || leaf === '';
    return t.leaf === leaf;
  });
}

function flattenGroup(group: AccountingMenuGroup): AccountingMenuLeaf[] {
  const out: AccountingMenuLeaf[] = [];
  if (group.flatItems) out.push(...group.flatItems);
  if (group.sections) {
    for (const sec of group.sections) out.push(...sec.items);
  }
  return out;
}

/** عنوان الشريط العلوي: مجموعة + عنصر */
export function findNavLabels(nav: AccountingNavTarget): { groupLabelKey: string; itemLabelKey: string } | null {
  for (const g of ACCOUNTING_SIDEBAR_MENU) {
    for (const it of flattenGroup(g)) {
      const leafMatch = (it.leaf ?? '') === (nav.leaf ?? '');
      if (it.tab === nav.tab && leafMatch) {
        return { groupLabelKey: g.labelKey, itemLabelKey: it.labelKey };
      }
    }
  }
  return null;
}

/** مفتاح ترجمة عنوان العنصر النشط */
export function findItemLabelKey(nav: AccountingNavTarget): string | undefined {
  return findNavLabels(nav)?.itemLabelKey;
}

export function isNavItemActive(item: AccountingMenuLeaf, nav: AccountingNavTarget): boolean {
  return item.tab === nav.tab && (item.leaf ?? '') === (nav.leaf ?? '');
}

export const ACCOUNTING_SIDEBAR_MENU: AccountingMenuGroup[] = [
  {
    id: 'dashboard',
    icon: 'dashboard',
    labelKey: 'acc_nav_dashboard',
    flatItems: [{ id: 'dash_home', labelKey: 'acc_nav_dashboard', tab: 'dashboard' }],
  },
  {
    id: 'quotations',
    icon: 'pen',
    labelKey: 'acc_nav_quotations',
    requiresQuotations: true,
    flatItems: [{ id: 'quotes_main', labelKey: 'acc_nav_quotations', tab: 'quotations' }],
  },
  {
    id: 'customers',
    icon: 'users',
    labelKey: 'acc_nav_customers',
    flatItems: [
      { id: 'cust_invoices', labelKey: 'acc_sub_cust_invoices', tab: 'customers', leaf: 'cust_invoices' },
      { id: 'cust_credit', labelKey: 'acc_sub_cust_credit', tab: 'customers', leaf: 'cust_credit' },
      { id: 'cust_payments', labelKey: 'acc_sub_cust_payments', tab: 'customers', leaf: 'cust_payments' },
      { id: 'cust_products', labelKey: 'acc_sub_cust_products', tab: 'customers', leaf: 'cust_products' },
      { id: 'cust_directory', labelKey: 'acc_sub_cust_directory', tab: 'customers', leaf: 'cust_directory' },
    ],
  },
  {
    id: 'vendors',
    icon: 'building',
    labelKey: 'acc_nav_vendors',
    flatItems: [
      { id: 'vend_bills', labelKey: 'acc_sub_vend_bills', tab: 'vendors', leaf: 'vend_bills' },
      { id: 'vend_refunds', labelKey: 'acc_sub_vend_refunds', tab: 'vendors', leaf: 'vend_refunds' },
      { id: 'vend_payments', labelKey: 'acc_sub_vend_payments', tab: 'vendors', leaf: 'vend_payments' },
      { id: 'vend_products', labelKey: 'acc_sub_vend_products', tab: 'vendors', leaf: 'vend_products' },
      { id: 'vend_suppliers', labelKey: 'acc_sub_vend_suppliers', tab: 'vendors', leaf: 'vend_suppliers' },
    ],
  },
  {
    id: 'accounting_core',
    icon: 'bookMarked',
    labelKey: 'acc_nav_accounting_menu',
    sections: [
      {
        labelKey: 'acc_sec_transactions',
        items: [{ id: 'acc_journal', labelKey: 'acc_sub_acc_journal', tab: 'journals' }],
      },
      {
        labelKey: 'acc_sec_assets_liab',
        items: [
          { id: 'acc_assets', labelKey: 'acc_sub_acc_assets', tab: 'journals', leaf: 'acc_assets' },
          { id: 'acc_loans', labelKey: 'acc_sub_acc_loans', tab: 'journals', leaf: 'acc_loans' },
        ],
      },
      {
        labelKey: 'acc_sec_closing',
        items: [
          { id: 'acc_reconcile', labelKey: 'acc_sub_acc_reconcile', tab: 'review', leaf: 'rev_reconcile' },
          { id: 'acc_tax_ret', labelKey: 'acc_sub_acc_tax_ret', tab: 'configuration', leaf: 'cfg_tax_returns' },
          { id: 'acc_closing_dates', labelKey: 'acc_sub_acc_closing_dates', tab: 'configuration', leaf: 'cfg_closing_dates' },
        ],
      },
    ],
  },
  {
    id: 'review',
    icon: 'clipboard',
    labelKey: 'acc_nav_review',
    sections: [
      {
        labelKey: 'acc_sec_control',
        items: [
          { id: 'rev_journal_items', labelKey: 'acc_sub_rev_journal_items', tab: 'review', leaf: 'rev_journal_items' },
          { id: 'rev_journal_audit', labelKey: 'acc_sub_rev_journal_audit', tab: 'review', leaf: 'rev_journal_audit' },
        ],
      },
      {
        labelKey: 'acc_sec_audit',
        items: [
          { id: 'rev_working', labelKey: 'acc_sub_rev_working_files', tab: 'review', leaf: 'rev_working' },
          { id: 'rev_annual', labelKey: 'acc_sub_rev_annual', tab: 'review', leaf: 'rev_annual' },
        ],
      },
      {
        labelKey: 'acc_sec_inventory_reports',
        items: [
          { id: 'rev_depreciation', labelKey: 'acc_sub_rev_depreciation', tab: 'review', leaf: 'rev_depreciation' },
          { id: 'rev_loans', labelKey: 'acc_sub_rev_loan_analysis', tab: 'review', leaf: 'rev_loan_analysis' },
          { id: 'rev_regularization', labelKey: 'acc_sub_rev_regularization', tab: 'review', leaf: 'rev_regularization' },
          { id: 'rev_def_rev', labelKey: 'acc_sub_rev_deferred_rev', tab: 'review', leaf: 'rev_def_rev' },
          { id: 'rev_def_exp', labelKey: 'acc_sub_rev_deferred_exp', tab: 'review', leaf: 'rev_def_exp' },
        ],
      },
      {
        labelKey: 'acc_sec_records',
        items: [{ id: 'rev_audit_log', labelKey: 'acc_sub_rev_audit_log', tab: 'review', leaf: 'rev_audit_log' }],
      },
    ],
  },
  {
    id: 'reports',
    icon: 'spreadsheet',
    labelKey: 'acc_nav_reporting',
    sections: [
      {
        labelKey: '',
        items: [
          { id: 'rep_stmt', labelKey: 'acc_sub_rep_account_stmt', tab: 'reports', leaf: 'rep_stmt' },
          { id: 'rep_bs', labelKey: 'acc_sub_rep_balance_sheet', tab: 'reports', leaf: 'rep_bs' },
          { id: 'rep_pl', labelKey: 'acc_sub_rep_pl', tab: 'reports', leaf: 'rep_pl' },
          { id: 'rep_cf', labelKey: 'acc_sub_rep_cashflow', tab: 'reports', leaf: 'rep_cf' },
        ],
      },
      {
        labelKey: 'acc_sec_ledgers',
        items: [
          { id: 'rep_trial', labelKey: 'acc_nav_trial', tab: 'trial' },
          { id: 'rep_gl', labelKey: 'acc_nav_ledger', tab: 'ledger' },
        ],
      },
      {
        labelKey: 'acc_sec_partner_rep',
        items: [
          { id: 'rep_partner_gl', labelKey: 'acc_sub_rep_partner_gl', tab: 'reports', leaf: 'rep_partner_gl' },
          { id: 'rep_aged_ar', labelKey: 'acc_sub_rep_aged_ar', tab: 'reports', leaf: 'rep_aged_ar' },
          { id: 'rep_aged_ap', labelKey: 'acc_sub_rep_aged_ap', tab: 'reports', leaf: 'rep_aged_ap' },
        ],
      },
      {
        labelKey: 'acc_sec_tax_finance',
        items: [
          { id: 'rep_tax', labelKey: 'acc_sub_rep_tax', tab: 'reports', leaf: 'rep_tax' },
          { id: 'rep_fin', labelKey: 'acc_sub_rep_financial', tab: 'reports', leaf: 'rep_fin' },
        ],
      },
      {
        labelKey: 'acc_sec_management',
        items: [
          { id: 'rep_inv_an', labelKey: 'acc_sub_rep_invoice_analysis', tab: 'reports', leaf: 'rep_inv_an' },
          { id: 'rep_analytic', labelKey: 'acc_sub_rep_analytic', tab: 'reports', leaf: 'rep_analytic' },
          { id: 'rep_exec', labelKey: 'acc_sub_rep_executive', tab: 'reports', leaf: 'rep_exec' },
        ],
      },
    ],
  },
  {
    id: 'configuration',
    icon: 'sliders',
    labelKey: 'acc_nav_configuration',
    sections: [
      {
        labelKey: 'acc_sec_settings_accounting',
        items: [
          { id: 'cfg_chart', labelKey: 'acc_sub_cfg_chart', tab: 'chart' },
          { id: 'cfg_taxes', labelKey: 'acc_sub_cfg_taxes', tab: 'configuration', leaf: 'cfg_taxes' },
          { id: 'cfg_journals', labelKey: 'acc_sub_cfg_journals', tab: 'configuration', leaf: 'cfg_journals' },
          { id: 'cfg_currencies', labelKey: 'acc_sub_cfg_currencies', tab: 'configuration', leaf: 'cfg_currencies' },
          { id: 'cfg_fiscal', labelKey: 'acc_sub_cfg_fiscal', tab: 'configuration', leaf: 'cfg_fiscal' },
          { id: 'cfg_multi_ledger', labelKey: 'acc_sub_cfg_multi_ledger', tab: 'configuration', leaf: 'cfg_multi_ledger' },
          { id: 'cfg_checks', labelKey: 'acc_sub_cfg_checks', tab: 'configuration', leaf: 'cfg_checks' },
          { id: 'cfg_depr_models', labelKey: 'acc_sub_cfg_depr_models', tab: 'configuration', leaf: 'cfg_depr_models' },
          { id: 'cfg_declaration_types', labelKey: 'acc_sub_cfg_declaration_types', tab: 'configuration', leaf: 'cfg_declaration_types' },
        ],
      },
      {
        labelKey: 'acc_sec_settings_invoicing',
        items: [
          { id: 'cfg_pay_terms', labelKey: 'acc_sub_cfg_payment_terms', tab: 'configuration', leaf: 'cfg_pay_terms' },
          { id: 'cfg_followup', labelKey: 'acc_sub_cfg_followup', tab: 'configuration', leaf: 'cfg_followup' },
          { id: 'cfg_prod_cats', labelKey: 'acc_sub_cfg_product_cats', tab: 'configuration', leaf: 'cfg_prod_cats' },
        ],
      },
      {
        labelKey: 'acc_sec_online_pay',
        items: [
          { id: 'cfg_pay_providers', labelKey: 'acc_sub_cfg_pay_providers', tab: 'configuration', leaf: 'cfg_pay_providers' },
          { id: 'cfg_pay_methods', labelKey: 'acc_sub_cfg_pay_methods', tab: 'configuration', leaf: 'cfg_pay_methods' },
        ],
      },
    ],
  },
  {
    id: 'production',
    icon: 'factory',
    labelKey: 'acc_nav_production',
    flatItems: [{ id: 'prod_main', labelKey: 'acc_nav_production', tab: 'production' }],
  },
];
