export type UserRole = 'hassan' | 'manager' | 'admin' | 'department' | 'purchases_manager';

export type PermissionLevel = 'full' | 'view' | 'none';

export interface UserPermissions {
  pos: PermissionLevel;
  orders: PermissionLevel;
  purchases: PermissionLevel;
  purchasing: PermissionLevel;
  inventory: PermissionLevel;
  finishedProducts: PermissionLevel;
  costs: PermissionLevel;
  employees: PermissionLevel;
  clients: PermissionLevel;
  customers: PermissionLevel;
  reports: PermissionLevel;
  maintenance: PermissionLevel;
  settings: PermissionLevel;
  sales: PermissionLevel;
  salesReps: PermissionLevel;
  invoices: PermissionLevel;
  signatures: PermissionLevel;
  messages: PermissionLevel;
  quotations: PermissionLevel;
  sectionPermissions?: Record<string, PermissionLevel>; // Section-based access permissions
}

export interface User {
  id: string;
  username: string;
  email?: string;
  password?: string;
  passwordHash?: string;
  role: UserRole;
  jobTitle?: string;
  permissions: UserPermissions;
  canExport?: boolean;
  canPrint?: boolean;
  signature?: string; // Base64 signature image
  emailSettings?: {
    email: string;
    password?: string;
    imapHost?: string;
    imapPort?: number;
    smtpHost?: string;
    smtpPort?: number;
    isActivated?: boolean;
    isLocalMode?: boolean;
  };
  createdBy?: string;
  updatedBy?: string;
}

export const isRestrictedManagerUser = (user?: Pick<User, 'username'> | null): boolean =>
  user?.username?.trim().toLowerCase() === 'hassan zanoun 2';

export interface Machine {
  id: string;
  name: string;
  type: string;
  status: 'working' | 'maintenance' | 'not_working';
  productionCapacity: string;
  model?: string;
  origin?: string;
  receiptDate?: string;
  operationDate?: string;
  stoppedDate?: string;
  operatingCostPerHour?: number;
  image?: string; // Base64 or URL
  technicalSpecs?: { key: string; value: string }[]; // Two-column specs table
  technicalSpecsDescription?: string;
  commonUsages?: { key: string; value: string }[]; // Two-column usages table
  commonUsagesDescription?: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface Section {
  id: string;
  name: string;
  nameAr?: string;
  nameEn?: string;
  icon: string;
  image?: string;
  username?: string;
  password?: string;
  passwordHash?: string;
  description?: string;
  workersCount?: number;
  operatingCostPerHour?: number;
  machines?: Machine[];
  managerEmail?: string;
  managerName?: string;
  notifyManager?: boolean;
  sortOrder?: number;
  createdBy?: string;
  updatedBy?: string;
}

export interface WorkPeriod {
  startDate: string;
  stopDate?: string;
  stopReason?: 'annual_leave' | 'medical_leave' | 'unpaid_leave' | 'emergency_leave' | 'contract_terminated' | 'other' | 'leave' | 'final';
}

export interface EmployeeAllowance {
  type: string;
  amount: number;
}

export interface SalaryAdjustment {
  date: string;
  oldSalary: number;
  newSalary: number;
  reason: string;
}

export type InventoryMovementSource = 'manual' | 'purchase' | 'order' | 'adjustment';

export interface InventoryMovementContext {
  source: InventoryMovementSource;
  reference?: string;
  notes?: string;
  unitCost?: number;
  supplierName?: string;
}

export interface InventoryMovement {
  id: string;
  date: string;
  productId: string;
  productName: string;
  direction: 'in' | 'out' | 'adjustment';
  source: InventoryMovementSource;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  stockBefore: number;
  stockAfter: number;
  supplierName?: string;
  reference?: string;
  notes?: string;
  createdBy?: string;
}

export interface Employee {
  id: string;
  name: string;
  position: string;
  employeeNumber?: string; // رقم الموظف
  nationality?: string; // الجنسية
  birthDate?: string; // تاريخ الميلاد
  maritalStatus?: string; // الحالة الاجتماعية
  qualification?: string; // المؤهل العلمي
  idNumber?: string; // رقم الهوية / الاقامة
  passportNumber?: string; // رقم جواز السفر
  bankAccountNumber?: string; // رقم الحساب البنكي
  trialPeriod?: string; // فترة التجربة
  salary: number;
  dailyRate: number;
  sectionId: string; // ID of the section they belong to
  contractStartDate?: string; // تاريخ بداية العقد
  contractEndDate?: string; // تاريخ نهاية العقد
  contractRenewal?: '1' | '2' | '3' | '4' | '5'; // تجديد العقد (سنوات)
  trialEndDate?: string; // تاريخ انتهاء فترة التجربة
  residencyExpiryDate?: string; // تاريخ انتهاء الإقامة
  passportExpiryDate?: string; // تاريخ انتهاء جواز السفر
  noticePeriod?: '1' | '2' | '3' | '4' | '5'; // فترة الاشعار (شهور)
  workPeriods?: WorkPeriod[]; // سجل فترات العمل
  monthlyExpenses?: number;
  photo?: string;
  attachmentFile?: string; // ملف PDF أو مرفق
  attachmentName?: string;
  phone?: string;
  email?: string;
  allowances?: EmployeeAllowance[]; // البدلات المستحقة
  contractProfession?: string; // اسم المهنة بالعقد
  iqamaCost?: number; // مبلغ الإقامة (للتكاليف فقط)
  salaryHistory?: SalaryAdjustment[]; // سجل تعديلات الراتب
  annualLeaveDays?: number; // رصيد الإجازات السنوية
  workSystem?: string; // نظام العمل
  createdBy?: string;
  updatedBy?: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  overtimeHours: number;
  overtimeStartTime?: string; // HH:mm
  overtimeEndTime?: string;   // HH:mm
  assignedSectionId?: string; // القسم الذي يعمل فيه الموظف اليوم فعلياً
  overtimeSectionId?: string; // القسم الذي يعمل فيه الموظف في الوقت الإضافي
  hours?: number; // ساعات التأخير أو الإذن
  deductionHours?: number;
  deductionReason?: string;
  isHoliday?: boolean;
  createdBy?: string;
  updatedBy?: string;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  cost: number;
  stock: number;
  tax?: number;
  image?: string;
  images?: string[];
  category: string;
  barcode?: string;
  unit?: string;
  description?: string;
  isNew?: boolean;
  minQuantity?: number;
  supplierName?: string;
  inventoryMovements?: InventoryMovement[];
  createdBy?: string;
  updatedBy?: string;
}

export interface Client {
  id: string;
  name: string;
  responsiblePerson?: string;
  phone: string;
  email: string;
  address?: string;
  type: 'customer' | 'supplier';
  createdBy?: string;
  updatedBy?: string;
  isNew?: boolean;
}

export interface SalesRepWorkPeriod {
  start: string;
  end?: string;
}

export interface SalesRep {
  id: string;
  name: string;
  phone1: string;
  phone2: string;
  email: string;
  photo?: string;
  hireDate?: string;
  stopDate?: string;
  workPeriods?: SalesRepWorkPeriod[];
  createdBy?: string;
  updatedBy?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  waste: number;
}

export interface Order {
  id: string;
  clientId: string;
  items: OrderItem[];
  total: number;
  date: string;
  status: 'pending' | 'completed';
  createdBy?: string;
  updatedBy?: string;
}

export interface OrderFile {
  name: string;
  type: string;
  data: string; // Base64 representation or URL
  size: number;
}

export type SectionItemStatus = 'pending' | 'running' | 'paused' | 'waiting_purchases' | 'completed';

export interface MachineAssignment {
  status: SectionItemStatus;
  lastStartTimestamp?: number;
  workMinutes?: number;
}

export interface PauseEntry {
  timestamp: number;
  reason: string;
}

export interface CompletionEntry {
  timestamp: number;
  completedBy: string; // Username of the manager/user who performed the quick complete
}

export interface TechnicianWorkSession {
  startTimestamp: number;
  endTimestamp: number;
}

export interface TechnicianWorkEntry {
  workMinutes: number;
  lastStartTimestamp?: number;
  workSessions?: TechnicianWorkSession[];
}

export interface OperationOrderItem {
  id: string;
  itemName: string;
  image?: string;
  images?: string[];
  quantity: number;
  unit?: string;
  unitPrice?: number;
  technicalSpecs: string;
  sections: string[]; 
  internalTasks?: string[];
  attachments?: OrderFile[]; 
  isSelected?: boolean;
  autoAddToProducts?: boolean;
  isPurchaseMarked?: boolean;
  isManufacturingMarked?: boolean;
  statusPerSection?: Record<string, SectionItemStatus>;
  statusUpdatedAtPerSection?: Record<string, number>;
  workMinutesPerSection?: Record<string, number>;
  lastStartTimestampPerSection?: Record<string, number>;
  actualStartTimestampPerSection?: Record<string, number>;
  actualEndTimestampPerSection?: Record<string, number>;
  suggestedMinutesPerSection?: Record<string, number>;
  lastPauseTimestampPerSection?: Record<string, number>;
  notifiedExceededPerSection?: Record<string, boolean>;
  notifiedPausedTooLongPerSection?: Record<string, boolean>;
  isOvertimePerSection?: Record<string, boolean>;
  // سجل التوقفات التراكمي لكل قسم
  pauseLogPerSection?: Record<string, PauseEntry[]>;
  machineAssignmentsPerSection?: Record<string, Record<string, MachineAssignment>>;
  technicianIdsPerSection?: Record<string, string[]>;
  technicianWorkPerSection?: Record<string, Record<string, TechnicianWorkEntry>>;
  producedQuantityPerSection?: Record<string, number>;
  isReceived?: boolean;
  receivedQuantity?: number;
  isIssued?: boolean;
  issuedQuantity?: number;
  issuedAt?: string;
  deliveredQuantity?: number;
  completionLogPerSection?: Record<string, CompletionEntry[]>; // New field to track who completed and when
}

export interface DelayRequest {
  id: string;
  reason: string;
  duration: string;
  status: 'pending' | 'approved' | 'rejected';
  timestamp: number;
  responseTimestamp?: number;
}

export interface DeliveryNote {
  id: string;
  date: string;
  recipientName: string;
  items: {
    itemId: string;
    itemName: string;
    quantity: number;
  }[];
  notes?: string;
}

export interface OperationOrder {
  id: string;
  orderNumber?: string;
  quotationId: string;
  quotationTotal?: number;
  clientName: string;
  registrationDate: string;
  registrationTimestamp?: number;
  deadline: string;
  startDate?: string;
  endDate?: string;
  items: OperationOrderItem[]; 
  /**
   * History of status changes. Each entry records the status, timestamp (ms), and optional user who made the change.
   */
  statusHistory?: { status: string; ts: number; by?: string }[];
  manualStatusOverride?: boolean;
  representative: string;
  sectionTasks?: Record<string, { task: string; quantity: number }[]>;
  completedSectionTasks?: Record<string, string[]>;
  status: 'pending' | 'in_progress' | 'completed' | 'delayed' | 'delivered';
  progress: number;
  deliveryTimestamp?: number;
  deliveryDate?: string;
  supplyRequestDate?: string;
  supplyRequestNumber?: string;
  purchaseRequestNumber?: string;
  invoiceNumber?: string;
  isNew?: boolean;
  isSent?: boolean;
  emailStatus?: 'sent' | 'failed';
  emailError?: string;
  delayRequest?: DelayRequest;
  totalPrice?: number;
  orderType?: 'order' | 'sample';
  sampleDelivered?: boolean;
  mergedIntoId?: string;
  deliveryNotes?: DeliveryNote[];
  manualMaterialCost?: number;
  manualLaborCost?: number;
  manualOperationCost?: number;
  createdBy?: string;
  updatedBy?: string;
}

export interface PurchaseRequestItem {
  id: string;
  itemName: string;
  quantity: number;
  unit?: string;
  specs: string;
  notes?: string;
  isReceived?: boolean; 
  isIssued?: boolean;
  receivedAt?: string;
  issuedAt?: string;
  status?: 'available' | 'not_available' | 'partial';
  unitPrice?: number;
  tax?: number;
  totalCost?: number;
  issuedQuantity?: number;
  availableQty?: number;
  invoiceNumber?: string;
}

export interface PurchaseRequestSnapshot {
  department: string;
  date: string;
  notes?: string;
  items: PurchaseRequestItem[];
}

export interface PurchaseRequestEditHistoryEntry {
  editedAt: number;
  editedBy?: string;
  previous: PurchaseRequestSnapshot;
}

export interface PurchaseRequest {
  id: string;
  department: string;
  items: PurchaseRequestItem[];
  status: 'sent' | 'received' | 'pending' | 'rejected';
  date: string;
  notes?: string;
  orderId?: string; 
  orderNumber?: string;
  purchaseOrderId?: string;
  quotationId?: string;
  clientName?: string;
  representative?: string;
  createdAt?: number;
  isNew?: boolean;
  isSent?: boolean;
  emailStatus?: 'sent' | 'failed' | 'pending';
  emailError?: string;
  orderType?: 'order' | 'sample';
  createdBy?: string;
  updatedBy?: string;
  editHistory?: PurchaseRequestEditHistoryEntry[];
}

export interface PurchaseOrderItem {
  id: string;
  requestItemId?: string;
  itemName: string;
  quantity: number;
  unit?: string;
  specs: string;
  status: 'available' | 'not_available' | 'partial';
  availableQty?: number;
  isIssued?: boolean;
  issuedQuantity?: number;
  issuedAt?: string;
  invoiceNumber?: string;
  unitPrice?: number;
  tax?: number;
  totalCost?: number;
}

export interface PurchaseOrder {
  id: string;
  requestId: string;
  orderId?: string;
  orderNumber?: string;
  clientName?: string;
  quotationId?: string;
  representative?: string;
  deliveryDate?: string;
  date: string;
  items: PurchaseOrderItem[];
  status: 'pending' | 'completed';
  isSent?: boolean;
  emailStatus?: 'sent' | 'failed' | 'pending';
  emailError?: string;
  orderType?: 'order' | 'sample';
  isExecuted?: boolean;
  isNew?: boolean;
  createdBy?: string;
  updatedBy?: string;
}

export interface CostSheet {
  orderId: string;
  laborHourlyRate: number;
  overheadFixed: number;
  manualAdjustments: { label: string, amount: number }[];
  materialCost?: number;
  productionCost?: number;
  netCost?: number;
  tax?: number;
  total?: number;
  varianceAlerts?: string[];
  details?: {
    materials: { name: string; quantity: number; unitCost: number; totalCost: number }[];
    production: {
      sectionName: string;
      hourlyRate: number;
      hours: number;
      cost: number;
      machineRuntimes?: {
        machineId: string;
        machineName?: string;
        status?: SectionItemStatus;
        workMinutes: number;
        hourlyRate: number;
        cost: number;
        lastStartTimestamp?: number;
      }[];
    }[];
  };
  notes: string;
  sectionOverrides?: Record<string, { 
    minutes?: number; 
    workers?: number; 
    addedWorkersSalaries?: number[]; 
  }>;
  isNew?: boolean;
  createdBy?: string;
  updatedBy?: string;
}

export interface MaintenanceRequest {
  id: string;
  machineId?: string;
  department: string;
  machineName: string;
  maintenanceType?: string;
  issue: string;
  workPerformed?: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'fixed' | 'rejected';
  date: string;
  isNew?: boolean;
  // New fields for detailed tracking
  endDate?: string;
  materialsUsed?: string;
  performedBy?: string;
  issueCause?: string;
  receivedBy?: string;
  isCompleted?: boolean;
  isSeenBySection?: boolean;
  createdBy?: string;
  updatedBy?: string;
}

export interface EmployeeDailyReportItem {
  id: string;
  employeeName: string;
  sectionName: string;
  orderId: string;
  quotationId?: string;
  clientName: string;
  representative?: string;
  status: string;
  orderStatus?: string;
  overtime?: number;
  hours?: number;
  date?: string;
}

export interface EmployeeMonthlyReportItem {
  id: string;
  name: string;
  position: string;
  department: string;
  workDays: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  overtime: number;
  salary: number;
  overtimeCost: number;
  allowancesCost: number;
  deductionsCost: number;
  totalDue: number;
}

export interface FinishedProduct {
  id: string;
  code: string; // Sequential starting from 1000
  name: string;
  clientName?: string;
  representative?: string;
  date?: string;
  quotationNumber?: string;
  isNew?: boolean;
  catalogIsNew?: boolean;
  catalogExcluded?: boolean;
  catalogExcludedImageKeys?: string[];
  image?: string;
  images?: string[];
  catalogImages?: ProductCatalogImage[];
  catalogDescription?: string;
  orderHistory?: {
    orderId: string;
    orderNumber?: string;
    quotationNumber?: string;
    clientName?: string;
    representative?: string;
    date: string;
    quantity: number;
    unitPrice?: number;
    createdAt?: number;
  }[];
  technicalSpecs: string;
  rawMaterials: { 
    id?: string;
    itemName: string; 
    quantity: number; 
    unit?: string;
    pricePerUnit?: number;
    isPercentage?: boolean;
  }[];
  sections: { 
    id?: string;
    sectionName: string; 
    minutes: number;
    workersCount?: number;
    machinesCount?: number;
    machines?: { id: string; machineId: string; hours: number }[];
  }[];
  minQuantity: number;
  stock: number;
  totalCost?: number;
  sellingPrice?: number;
  createdBy?: string;
  updatedBy?: string;
}

export interface ProductCatalogImage {
  id: string;
  image?: string;
  name: string;
  date: string;
  source: 'product' | 'manual';
  sourceKey?: string;
}

export interface AppNotification {
  id: string;
  commandId?: string;
  title: { ar: string, en: string };
  message: { ar: string, en: string };
  type: 'info' | 'warning' | 'success' | 'error';
  timestamp: Date;
  isRead: boolean;
  link?: string;
}

export interface OvertimeSession {
  startTime: number | null;
  endTime: number | null;
  isActive: boolean;
}

export interface OvertimeSessionRecord {
  id: string;
  startTime: number;
  endTime: number;
  date: string;
  employeeId?: string;
  employeeName?: string;
  createdBy?: string;
  updatedBy?: string;
}

export type NotificationSound =
  | 'classic'
  | 'digital'
  | 'chime'
  | 'modern'
  | 'crystal'
  | 'marimba'
  | 'gentle'
  | 'ripple'
  | 'bright'
  | 'custom';

export interface CommandSoundSetting {
  id: string;
  name: { ar: string, en: string };
  sound: NotificationSound;
  customSound?: string;
  volume?: number;
  preNotification?: PreNotificationSetting;
}

export interface PreNotificationSetting {
  enabled: boolean;
  sound: NotificationSound;
  customSound?: string;
  timeBefore: number; // in minutes
}

export interface MaterialPrice {
  id: string;
  materialName: string;
  materialImage?: string;
  price: number;
  unit: string;
  supplierName?: string;
  supplierPhone?: string;
  lastUpdated: string;
  category?: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface AppSettings {
  language: 'ar' | 'en';
  currency: string;
  logo: string;
  logoSize: number;
  printType: 'A4' | 'Thermal' | 'Custom';
  printOrientation: 'portrait' | 'landscape';
  customPrintWidth?: number; // in mm
  customPrintHeight?: number; // in mm
  notificationSound: NotificationSound;
  customNotificationSound?: string; // Base64 MP3
  // Correct: Use string type instead of literal '54321' to allow value updates.
  settingsPassword: string;
  theme: 'classic' | 'modern' | 'midnight' | 'ocean' | 'emerald' | 'sunset' | 'royal' | 'minimal' | 'crimson' | 'cyber';
  fontFamily: 'Cairo' | 'Inter' | 'Tajawal' | 'Almarai' | 'Roboto';
  
  // Signatures (Base64 Images or PDF data)
  productionManagerSignature?: string;
  warehouseManagerSignature?: string;
  purchasingManagerSignature?: string;
  costAccountantSignature?: string;
  
  // Font Customization
  iconFont: 'Cairo' | 'Inter' | 'Tajawal' | 'Almarai' | 'Roboto';
  iconFontSize: number;
  iconFontColor: string;
  
  pageFont: 'Cairo' | 'Inter' | 'Tajawal' | 'Almarai' | 'Roboto';
  pageFontSize: number;
  pageFontColor: string;
  
  menuFont: 'Cairo' | 'Inter' | 'Tajawal' | 'Almarai' | 'Roboto';
  menuSize: number;
  menuColor: string;
  
  dataFont: 'Cairo' | 'Inter' | 'Tajawal' | 'Almarai' | 'Roboto';
  dataFontSize: number;
  dataFontColor: string;
  // Font settings specific to the "registered" data cell in lists (e.g., registration date)
  registeredDataFontSize?: number;
  registeredDataFontColor?: string;
  
  // Size Customization
  pageIconSize: number;
  filterIconSize: number;
  mainMenuSize: number;
  topBarSize: number;
  filterBarSize: number;
  titleBarSize: number;
  toggleSize: number;
  toggleWidth: number;
  sidebarItemHeight: number;
  
  // Ticker (Marquee) Customization
  showMarquee: boolean;
  marqueeSpeed: number;
  marqueeOpacity: number;
  marqueeSize: number;

  // Filter Font Customization
  filterFont: 'Cairo' | 'Inter' | 'Tajawal' | 'Almarai' | 'Roboto';
  filterFontSize: number;
  filterFontColor: string;

  headingFont: 'Cairo' | 'Inter' | 'Tajawal' | 'Almarai' | 'Roboto';
  headingSize: number;
  headingColor: string;
  uiFont: 'Cairo' | 'Inter' | 'Tajawal' | 'Almarai' | 'Roboto';
  uiSize: number;
  uiColor: string;
  // Graphics quality preference: determines how the app uses GPU/DPI features
  // 'auto' lets the main process decide based on available resources
  graphicsQuality?: 'auto' | 'high' | 'low';
  fontSize: number;
  iconSize: number;
  orderViewMode: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'sheet';
  dashboardViewMode: 'standard' | 'compact' | 'list' | 'table' | 'icon' | 'harmony';
  defaultTax: number;
  backupPath: string;
  backupFrequency: 'daily' | 'weekly' | 'monthly';
  backupScheduleEnabled: boolean;
  backupScheduleTime: string; // HH:mm
  backupRetentionCount: number;
  lastBackupDate: string;
  idleTimeout: number;
  companyName: string;
  companyTagline?: string;
  companyAddress: string;
  companyPhone: string;
  companyWhatsApp: string;
  companyEmail: string;
  companyWebsite: string;
  companyTaxNumber: string;
  printHeader: string;
  printHeaderAr?: string;
  printHeaderEn?: string;
  printFooter: string;
  printFooterAr?: string;
  printFooterEn?: string;
  printTerms: string;
  printTermsAr?: string;
  printTermsEn?: string;
  printAdditionalNotes?: string;
  printAdditionalNotesAr?: string;
  printAdditionalNotesEn?: string;
  printPaymentInfo?: string;
  printPaymentInfoAr?: string;
  printPaymentInfoEn?: string;
  printSignature1: string;
  printSignature1Ar?: string;
  printSignature1En?: string;
  printSignature2: string;
  printSignature2Ar?: string;
  printSignature2En?: string;
  
  // Quotation Templates
  quotationTemplate: number;
  quotationStandardNotes: string;
  quotationStandardNotesAr?: string;
  quotationStandardNotesEn?: string;
  quotationStandardTerms: string;
  quotationStandardTermsAr?: string;
  quotationStandardTermsEn?: string;
  quotationStandardPayment: string;
  quotationStandardPaymentAr?: string;
  quotationStandardPaymentEn?: string;
  quotationStandardFooter: string;
  quotationStandardFooterAr?: string;
  quotationStandardFooterEn?: string;

  // Pro Forma Invoice Templates
  proFormaTemplate: number;
  proFormaStandardNotes: string;
  proFormaStandardNotesAr?: string;
  proFormaStandardNotesEn?: string;
  proFormaStandardTerms: string;
  proFormaStandardTermsAr?: string;
  proFormaStandardTermsEn?: string;
  proFormaStandardPayment: string;
  proFormaStandardPaymentAr?: string;
  proFormaStandardPaymentEn?: string;
  proFormaStandardFooter: string;
  proFormaStandardFooterAr?: string;
  proFormaStandardFooterEn?: string;
  
  quotationFontSize: number;
  proFormaFontSize: number;

  globalShiftStart: string;
  globalShiftEnd: string;
  globalBreakStart: string;
  globalBreakEnd: string;
  daysInMonth: number;
  workingHoursPerDay: number;
  weeklyHolidays: string[]; // e.g. ["Friday", "Saturday"]
  annualHolidays: { id: string; date: string; name: string }[];
  timeReminderSound: NotificationSound;
  customTimeReminderSound?: string; // Base64 MP3
  timeReminderInterval: number; // in minutes
  themeColors?: Record<string, { primary: string, secondary: string }>;
  overtimeSession?: OvertimeSession;
  overtimeRateRegular: number; // Percentage, e.g. 150
  overtimeRateHoliday: number; // Percentage, e.g. 200
  serverUrl?: string;
  isServerLinked?: boolean;
  dbServerName?: string;
  dbName?: string;
  dbUser?: string;
  dbPassword?: string;
  uiScale?: number;
  
  // Email Automation Settings
  emailAutomationEnabled: boolean;
  systemEmail: string;
  systemEmailPassword: string; // App password
  smtpHost: string;
  smtpPort: number;
  notifySalesRepOnStatusChange: boolean;
  notifyWarehouseOnNewSupplyOrder: boolean;
  notifyPurchasingOnNewRequest: boolean;
  notifyClientOnOrderCompletion: boolean;
  notifyCostAccountantOnOrderCompletion: boolean;
  notifyManagersOnNewOrder: boolean;
  notifyManagersOnOrderCompletion: boolean;
  notifyManagersOnStatus?: ('pending' | 'in_progress' | 'completed' | 'delayed' | 'delivered')[];
  notifyWarehouseOnLowStock: boolean;
  notifyHROnAttendance: boolean;
  notifyManagerOnReport: boolean;
  lowStockThreshold: number;
  repeatLowStockAlertDaily: boolean;
  lastLowStockDailySentDate?: string; // YYYY-MM-DD
  
  // Managers Info
  generalManagerName: string;
  generalManagerEmail: string;
  generalManagerPhone: string;
  
  executiveManagerName: string;
  executiveManagerEmail: string;
  executiveManagerPhone: string;
  
  planningManagerName: string;
  planningManagerEmail: string;
  planningManagerPhone: string;
  
  financialManagerName: string;
  financialManagerEmail: string;
  financialManagerPhone: string;
  
  accountsManagerName: string;
  accountsManagerEmail: string;
  accountsManagerPhone: string;
  
  costAccountantName: string;
  costAccountantEmail: string;
  costAccountantPhone: string;
  
  purchasingManagerName: string;
  purchasingManagerEmail: string;
  purchasingManagerPhone: string;
  
  warehouseManagerName: string;
  warehouseManagerEmail: string;
  warehouseManagerPhone: string;
  
  salesManagerName: string;
  salesManagerEmail: string;
  salesManagerPhone: string;
  
  maintenanceManagerName: string;
  maintenanceManagerEmail: string;
  maintenanceManagerPhone: string;
  
  hrManagerName: string;
  hrManagerEmail: string;
  hrManagerPhone: string;

  // Linked Emails per Page
  linkedEmails: Record<string, string[]>;

  // Report Automation Settings
  reportManagerEmail: string;
  reportManagerName: string;
  reportScheduleTime: string; // HH:mm
  automaticReportsEnabled: boolean;
  lastReportSentDate?: string; // YYYY-MM-DD
  developerNotified?: boolean;
  
  // Developer Settings
  developerLogo?: string;
  developerEmail?: string;
  developerAppPassword?: string;
  developerPhone?: string;
  developerName?: string;
  developerWebsite?: string;
  internetLocalMode?: boolean;
  projectPath?: string;
  
  // Advanced Sound Settings
  commandSounds: CommandSoundSetting[];
  snoozeDuration: number; // in minutes
  soundDuration: number; // in seconds
  preNotification: PreNotificationSetting;
  defaultTempPassword?: string;
  customManagers?: CustomManager[];
  annualLeaveSettings?: Record<string, number>;
  generalManagerSignature?: string;
  executiveManagerSignature?: string;
  planningManagerSignature?: string;
  financialManagerSignature?: string;
  accountsManagerSignature?: string;
  hrManagerSignature?: string;
  maintenanceManagerSignature?: string;
  salesManagerSignature?: string;
  sectionManagerSignature?: string;
  sectionManagerName?: string;
  productionManagerName?: string;
  productionManagerEmail?: string;
  productionManagerPhone?: string;
  autoDeleteMessagesDays?: number;
  stopSendingToManager?: boolean;
}

export interface CustomManager {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  signature?: string;
}

export type OrderFilterStatus = 'all' | 'running' | 'in_progress' | 'active' | 'pending' | 'completed' | 'delivered' | 'delayed';

export interface QuotationItem {
  id: string;
  itemName: string;
  quantity: number;
  unit?: string;
  price: number;
  net: number;
  tax: number;
  total: number;
  specifications?: string;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  clientId?: string;
  clientName: string;
  clientAddress?: string;
  clientPhone?: string;
  clientEmail?: string;
  date: string;
  validUntil: string;
  items: QuotationItem[];
  subtotal: number;
  tax: number;
  total: number;
  status: 'pending' | 'approved' | 'rejected' | 'in_factory' | 'produced' | 'draft' | 'sent' | 'accepted' | 'expired';
  representative?: string;
  representativeNumber?: string;
  representativePhone?: string;
  notes?: string;
  terms?: string;
  supplyRequestNumber?: string;
  purchaseRequestNumber?: string;
  invoiceNumber?: string;
  deliveryDate?: string;
  orderNumber?: string;
  sampleStatus?: 'pending' | 'in_progress' | 'completed' | 'delivered';
  createdBy?: string;
  updatedBy?: string;
  recipientSignature?: string;
  paymentInfo?: string;
  sampleOrderId?: string;
  createdAt?: number;
}

export interface EmailLog {
  id: string;
  to: string;
  subject: string;
  body: string;
  timestamp: number;
  status: 'success' | 'failure';
  errorMessage?: string;
  category: 'sales_reps' | 'warehouse' | 'purchasing' | 'clients' | 'maintenance' | 'general' | 'costs' | 'purchase_request' | 'operation_order';
  isRead?: boolean;
  attachments?: { name: string; data: string; type: string }[];
  link?: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface InboxMessage {
  id: string;
  to: string;
  from?: string;
  subject: string;
  body: string;
  html?: string;
  timestamp: number;
  isRead: boolean;
  attachments?: { name: string; data: string; type: string }[];
  category?: string;
  link?: string;
  createdBy?: string;
  updatedBy?: string;
}
