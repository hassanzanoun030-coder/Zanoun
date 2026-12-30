import { z } from 'zod';

export const sanitizeOperationOrderItems = <T extends { itemName?: string | null; quantity?: number | null; sections?: string[] | null; technicalSpecs?: string | null; unit?: string | null }>(items: T[]) => {
  if (!Array.isArray(items)) return [];

  return items.filter((item) => {
    if (!item) return false;
    const itemName = typeof item.itemName === 'string' ? item.itemName.trim() : '';
    return itemName.length > 0;
  }).map((item) => ({
    ...item,
    itemName: typeof item.itemName === 'string' ? item.itemName.trim() : '',
    technicalSpecs: typeof item.technicalSpecs === 'string' ? item.technicalSpecs : '',
    unit: typeof item.unit === 'string' ? item.unit : '',
    sections: Array.isArray(item.sections) ? item.sections.filter(Boolean) : [],
    quantity: Number(item.quantity ?? 0) > 0 ? Number(item.quantity ?? 0) : 1,
  }));
};

export const operationOrderItemSchema = z.object({
  id: z.string(),
  itemName: z.string().min(1, 'Product name is required'),
  quantity: z.number().min(0.01, 'Quantity must be greater than 0'),
  unit: z.string().optional(),
  unitPrice: z.number().optional().default(0),
  technicalSpecs: z.string().optional().default(''),
  image: z.string().optional(),
  autoAddToProducts: z.boolean().optional().default(true),
  sections: z.array(z.string()).optional().default([]),
});

export const operationOrderSchema = z.object({
  id: z.string(),
  orderNumber: z.string().optional(),
  quotationId: z.string().optional(),
  quotationTotal: z.number().min(0, 'Quotation total must be positive').optional(),
  clientName: z.string().min(1, 'Client name is required'),
  registrationDate: z.string().min(1, 'Registration date is required'),
  deadline: z.string().min(1, 'Deadline is required'),
  representative: z.string().min(1, 'Representative is required'),
  items: z.array(operationOrderItemSchema).min(1, 'At least one item is required'),
  status: z.enum(['pending', 'in_progress', 'completed', 'delayed', 'delivered']).default('pending'),
  manualStatusOverride: z.boolean().optional(),
  progress: z.number().min(0).max(100).default(0),
}).refine((data) => {
  if (!data.quotationId || data.quotationId.trim() === '') {
    return data.quotationTotal != null;
  }
  return true;
}, {
  message: 'Quotation total is required when no quotation number is provided',
  path: ['quotationTotal']
});

export const formatOperationOrderValidationIssues = (issues: z.ZodIssue[], isAr = false) => {
  const formatField = (field: string, fallbackEn: string, fallbackAr: string) =>
    isAr ? fallbackAr : fallbackEn;

  const detailed = issues.map((issue) => {
    const path = issue.path || [];
    const first = String(path[0] || 'form');

    if (first === 'clientName') {
      return formatField('clientName', 'Client name is required', 'حقل اسم العميل مطلوب');
    }

    if (first === 'representative') {
      return formatField('representative', 'Representative is required', 'حقل المندوب مطلوب');
    }

    if (first === 'registrationDate') {
      return formatField('registrationDate', 'Registration date is required', 'تاريخ التسجيل مطلوب');
    }

    if (first === 'deadline') {
      return formatField('deadline', 'Deadline is required', 'تاريخ الاستحقاق مطلوب');
    }

    if (first === 'quotationId') {
      return formatField('quotationId', 'Quotation number is required', 'رقم عرض السعر مطلوب');
    }

    if (first === 'quotationTotal') {
      return formatField('quotationTotal', 'Quotation total is required when no quotation number is provided', 'إجمالي عرض السعر مطلوب عند عدم وجود رقم عرض السعر');
    }

    if (first === 'items') {
      if (path.length >= 3) {
        const index = Number(path[1] ?? 0) + 1;
        const subField = String(path[2] || '');
        const itemLabel = isAr ? `السلعة ${index}` : `Item ${index}`;
        const subLabel = subField === 'itemName'
          ? (isAr ? 'اسم المنتج' : 'Product name')
          : (subField === 'quantity' ? (isAr ? 'الكمية' : 'Quantity') : (isAr ? 'الحقل' : 'Field'));
        return `${itemLabel}: ${subLabel} ${isAr ? 'مطلوب' : 'is required'}`;
      }

      return formatField('items', 'At least one item is required', 'يجب إضافة منتج واحد على الأقل');
    }

    if (first === 'sections') {
      return formatField('sections', 'At least one section must be selected', 'يجب اختيار قسم واحد على الأقل');
    }

    return issue.message || (isAr ? 'خطأ في التحقق من الحقول' : 'Field validation error');
  });

  return detailed.join(' • ');
};

export type OperationOrderSchema = z.infer<typeof operationOrderSchema>;
export type OperationOrderItemSchema = z.infer<typeof operationOrderItemSchema>;

export const formatEmployeeValidationIssues = (issues: z.ZodIssue[], isAr = false) => {
  const fieldLabels: Record<string, { ar: string; en: string }> = {
    name: { ar: 'الاسم الكامل', en: 'Full name' },
    position: { ar: 'المسمى الوظيفي', en: 'Job title' },
    employeeNumber: { ar: 'رقم الموظف', en: 'Employee number' },
    nationality: { ar: 'الجنسية', en: 'Nationality' },
    birthDate: { ar: 'تاريخ الميلاد', en: 'Date of birth' },
    maritalStatus: { ar: 'الحالة الاجتماعية', en: 'Marital status' },
    qualification: { ar: 'المؤهل العلمي', en: 'Qualification' },
    idNumber: { ar: 'رقم الهوية', en: 'ID number' },
    passportNumber: { ar: 'رقم جواز السفر', en: 'Passport number' },
    bankAccountNumber: { ar: 'رقم الحساب البنكي', en: 'Bank account number' },
    trialPeriod: { ar: 'فترة التجربة', en: 'Trial period' },
    phone: { ar: 'رقم الهاتف', en: 'Phone number' },
    email: { ar: 'البريد الإلكتروني', en: 'Email' },
    salary: { ar: 'الراتب', en: 'Salary' },
    monthlyExpenses: { ar: 'المصاريف الشهرية', en: 'Monthly expenses' },
    iqamaCost: { ar: 'تكلفة الإقامة', en: 'Residency cost' },
    contractProfession: { ar: 'المهنة بالعقد', en: 'Contract profession' },
    sectionId: { ar: 'القسم', en: 'Section' },
    contractStartDate: { ar: 'تاريخ بداية العقد', en: 'Contract start date' },
    contractEndDate: { ar: 'تاريخ نهاية العقد', en: 'Contract end date' },
    contractRenewal: { ar: 'مدة تجديد العقد', en: 'Contract renewal period' },
    trialEndDate: { ar: 'تاريخ انتهاء التجربة', en: 'Trial end date' },
    residencyExpiryDate: { ar: 'تاريخ انتهاء الإقامة', en: 'Residency expiry date' },
    passportExpiryDate: { ar: 'تاريخ انتهاء جواز السفر', en: 'Passport expiry date' },
    noticePeriod: { ar: 'فترة الإشعار', en: 'Notice period' },
    photo: { ar: 'الصورة الشخصية', en: 'Photo' },
    attachmentFile: { ar: 'المرفق', en: 'Attachment' },
    attachmentName: { ar: 'اسم المرفق', en: 'Attachment name' },
    type: { ar: 'نوع البدل', en: 'Allowance type' },
    amount: { ar: 'قيمة البدل', en: 'Allowance amount' },
    startDate: { ar: 'تاريخ بداية العمل', en: 'Work start date' },
    stopDate: { ar: 'تاريخ نهاية العمل', en: 'Work end date' },
    stopReason: { ar: 'سبب التوقف', en: 'Stop reason' },
  };

  return issues.map(issue => {
    const path = issue.path;
    const field = String(path[path.length - 1] || '');
    const label = fieldLabels[field]?.[isAr ? 'ar' : 'en']
      || (isAr ? 'البيان' : 'Field');
    const group = path[0] === 'allowances' || path[0] === 'workPeriods'
      ? `${isAr ? (path[0] === 'allowances' ? 'البدل' : 'فترة العمل') : (path[0] === 'allowances' ? 'Allowance' : 'Work period')} ${Number(path[1] || 0) + 1}: `
      : '';

    if (issue.code === 'invalid_type') {
      const isMissing = /received (?:undefined|null)/i.test(issue.message);
      return isMissing
        ? `${group}${label} ${isAr ? 'مطلوب' : 'is required'}`
        : `${group}${label}: ${isAr ? 'القيمة المدخلة غير صالحة' : 'invalid value'}`;
    }

    if (issue.code === 'too_small') {
      if (field === 'name') return isAr ? 'يجب ألا يقل الاسم الكامل عن 3 أحرف' : 'Full name must be at least 3 characters';
      if (field === 'position') return isAr ? 'المسمى الوظيفي مطلوب' : 'Job title is required';
      if (field === 'sectionId') return isAr ? 'يجب اختيار القسم' : 'A section must be selected';
      if (field === 'salary') return isAr ? 'يجب أن يكون الراتب صفرًا أو أكثر' : 'Salary must be zero or more';
      return `${group}${label}: ${isAr ? 'القيمة أقل من الحد المسموح' : 'value is below the allowed minimum'}`;
    }

    if (issue.code === 'invalid_format' && field === 'email') {
      return isAr ? 'صيغة البريد الإلكتروني غير صحيحة' : 'Email address is not valid';
    }

    return `${group}${label}: ${isAr ? 'القيمة المدخلة غير صالحة' : 'invalid value'}`;
  }).join(isAr ? '، ' : '; ');
};

export const employeeSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(3, 'Name must be at least 3 characters'),
  position: z.string().min(2, 'Position is required'),
  employeeNumber: z.string().optional(),
  nationality: z.string().optional(),
  birthDate: z.string().optional(),
  maritalStatus: z.string().optional(),
  qualification: z.string().optional(),
  idNumber: z.string().optional(),
  passportNumber: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  trialPeriod: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email('Invalid email address').optional().or(z.literal('')),
  salary: z.number().min(0, 'Salary must be a positive number'),
  monthlyExpenses: z.number().min(0).optional().default(0),
  iqamaCost: z.number().min(0).optional().default(0),
  contractProfession: z.string().optional(),
  sectionId: z.string().min(1, 'Section is required'),
  contractStartDate: z.string().optional(),
  contractEndDate: z.string().optional(),
  contractRenewal: z.enum(['1', '2', '3', '4', '5']).optional(),
  trialEndDate: z.string().optional(),
  residencyExpiryDate: z.string().optional(),
  passportExpiryDate: z.string().optional(),
  noticePeriod: z.enum(['1', '2', '3', '4', '5']).optional(),
  photo: z.string().optional(),
  attachmentFile: z.string().optional(),
  attachmentName: z.string().optional(),
  allowances: z.array(z.object({
    type: z.string(),
    amount: z.number()
  })).optional().default([]),
  workPeriods: z.array(z.object({
    startDate: z.string(),
    stopDate: z.string().optional(),
    stopReason: z.enum(['annual_leave','medical_leave','unpaid_leave','emergency_leave','contract_terminated','other','leave','final']).optional()
  })).optional().default([]),
});

export type EmployeeSchema = z.infer<typeof employeeSchema>;

export const purchaseRequestItemSchema = z.object({
  id: z.string(),
  itemName: z.string().min(1, 'Item name is required'),
  quantity: z.number().min(0.01, 'Quantity must be greater than 0'),
  unit: z.string().optional(),
  specs: z.string().optional().default(''),
  isReceived: z.boolean().optional().default(false),
  isIssued: z.boolean().optional().default(false),
  receivedAt: z.string().optional(),
  issuedAt: z.string().optional(),
  availableQty: z.number().optional(),
  status: z.enum(['available', 'not_available', 'partial']).optional(),
  unitPrice: z.number().optional().default(0),
  tax: z.number().optional().default(0),
  totalCost: z.number().optional().default(0),
  issuedQuantity: z.number().optional(),
});

export const purchaseRequestSchema = z.object({
  id: z.string(),
  department: z.string().min(1, 'Department is required'),
  items: z.array(purchaseRequestItemSchema).min(1, 'At least one item is required'),
  status: z.enum(['sent', 'received', 'pending', 'rejected']).default('pending'),
  date: z.string().min(1, 'Date is required'),
  notes: z.string().optional(),
  orderId: z.string().optional(),
  orderNumber: z.string().optional(),
  purchaseOrderId: z.string().optional(),
  quotationId: z.string().optional(),
  clientName: z.string().optional(),
  representative: z.string().optional(),
  createdAt: z.number().optional(),
  isNew: z.boolean().optional().default(true),
  isSent: z.boolean().optional(),
  emailStatus: z.enum(['sent', 'failed', 'pending']).optional(),
  emailError: z.string().optional(),
});

export type PurchaseRequestSchema = z.infer<typeof purchaseRequestSchema>;
export type PurchaseRequestItemSchema = z.infer<typeof purchaseRequestItemSchema>;
