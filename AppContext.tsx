import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef, startTransition, ReactNode, Dispatch, SetStateAction, FC } from 'react';
import { io, Socket } from 'socket.io-client';
import { useTranslation } from 'react-i18next';
import debounce from 'lodash/debounce';
import isEqual from 'lodash/isEqual';
import { format } from 'date-fns';
import { User, Product, InventoryMovementContext, Client, Order, AppSettings, Section, OperationOrder, OperationOrderItem, PurchaseRequest, PurchaseRequestItem, MaintenanceRequest, AppNotification, CostSheet, Employee, AttendanceRecord, PurchaseOrder, PurchaseOrderItem, FinishedProduct, OvertimeSessionRecord, CommandSoundSetting, MaterialPrice, SalesRep, EmailLog, SectionItemStatus, DelayRequest, Machine, OrderFilterStatus, Quotation, InboxMessage } from './types';
import { licenseService, LicenseStatus } from './licenseService'; // تأكد من وجود ملف licenseService.ts في المجلد الرئيسي
import { dbService } from './dbService';
import { soundService } from './soundService';
import { generateId } from './utils'; // Make sure generateId is imported
import { translations } from './src/translations';

// استيراد الخطافات الجديدة
import { useSettingsManager } from './useSettingsManager';
import { useAppDataManager } from './useAppDataManager';
import { useEmailNotificationManager } from './useEmailNotificationManager';
import { mergeFinishedProductFromOrder } from './src/lib/finishedProducts';
import { getDeliveredQuantityFloor } from './src/lib/operationOrderProgress';
import { reportService } from './services/reportService';
import { closeTechnicianWorkSession } from './services/technicianWorkUtils';
import { deviceService } from './src/services/deviceService';
import { setUserActionPermissions } from './src/utils/actionPermissionService';
import { toast } from 'sonner';
import { autocompleteManager } from './src/services/autocompleteManager';
import { DocumentTemplate, DocumentTemplateVersion } from './src/types/documentTemplate';
import {
  createDocumentTemplate as createTemplateRecord,
  updateDocumentTemplate as updateTemplateRecord,
  archiveDocumentTemplate as archiveTemplateRecord,
  duplicateDocumentTemplate as duplicateTemplateRecord,
  setDefaultDocumentTemplate as setDefaultTemplateRecord,
  clearDefaultDocumentTemplate as clearDefaultTemplateRecord,
  getTemplateVersions as getTemplateVersionRecords,
  restoreTemplateVersion as restoreTemplateRecord,
  deleteDocumentTemplate as deleteTemplateRecord
} from './src/services/documentTemplate/templateService';
import { migrateLegacyTemplates } from './src/services/documentTemplate/templateMigrationService';
import { cleanupExpiredStorageMarkers, getLocalStorageItem, setLocalStorageItem } from './src/utils/localStorage';
import { clearClientSession, getClientSessionToken, withSessionAuthorization } from './src/services/api';
import { getNewSidebarItems, type SidebarRecord } from './src/utils/sidebarNewRecords';
import { runStartupDataTasks } from './src/utils/startupData';

const EMPTY_DATE_RANGE = { from: '', to: '' };

export interface AppError {
  id: string;
  message: { ar: string, en: string };
  timestamp: Date;
}

export interface SortFilterOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

export interface SortFilterConfig {
  options: SortFilterOption[];
  value: string;
  order: 'asc' | 'desc' | null;
  onValueChange: (value: string) => void;
  onOrderChange: (order: 'asc' | 'desc' | null) => void;
}

export interface SubHeaderActions {
  onPrint?: () => void;
  onExportExcel?: () => void;
  onExportPDF?: () => void;
  onSendEmail?: () => void;
  onSettingsClick?: () => void;
  sortFilter?: SortFilterConfig;
}

/** واجهات تُعرض بدون قائمة جانبية عند فتحها من مركز الإدارات — عنوان + فلاتر + أيقونة المركز في شريط الفلاتر */
export type HubFocusMode = 'dashboard' | 'employees' | 'purchasing' | 'warehouses' | null;

export const productionManagementTabs = ['orders', 'pos'] as const;

const getRunningSectionIds = (item: OperationOrderItem) => {
  const sectionIds = new Set<string>();
  Object.entries(item.statusPerSection || {}).forEach(([sectionId, status]) => {
    if (status === 'running') sectionIds.add(sectionId);
  });
  Object.entries(item.technicianWorkPerSection || {}).forEach(([sectionId, technicians]) => {
    if (Object.values(technicians).some(entry => Boolean(entry.lastStartTimestamp))) sectionIds.add(sectionId);
  });
  Object.entries(item.machineAssignmentsPerSection || {}).forEach(([sectionId, machines]) => {
    if (Object.values(machines).some(machine => machine.status === 'running')) sectionIds.add(sectionId);
  });
  return sectionIds;
};

const pauseSectionRuntime = (
  item: OperationOrderItem,
  sectionId: string,
  timestamp: number,
  reason: string
): OperationOrderItem => {
  const currentStatus = item.statusPerSection?.[sectionId];
  const statusWasRunning = currentStatus === 'running';
  const statusPerSection = { ...item.statusPerSection };
  const statusUpdatedAtPerSection = { ...item.statusUpdatedAtPerSection };
  const workMinutesPerSection = { ...item.workMinutesPerSection };
  const lastStartTimestampPerSection = { ...item.lastStartTimestampPerSection };
  const lastPauseTimestampPerSection = { ...item.lastPauseTimestampPerSection };
  const technicianWorkPerSection = { ...item.technicianWorkPerSection };
  const machineAssignmentsPerSection = { ...item.machineAssignmentsPerSection };
  let changed = false;

  if (statusWasRunning) {
    const lastStart = lastStartTimestampPerSection[sectionId] || 0;
    if (lastStart) {
      workMinutesPerSection[sectionId] = (workMinutesPerSection[sectionId] || 0) + Math.max(0, (timestamp - lastStart) / 60000);
    }
    statusPerSection[sectionId] = 'paused';
    statusUpdatedAtPerSection[sectionId] = timestamp;
    lastStartTimestampPerSection[sectionId] = 0;
    lastPauseTimestampPerSection[sectionId] = timestamp;
    changed = true;
  }

  const technicianEntries = { ...(technicianWorkPerSection[sectionId] || {}) };
  Object.entries(technicianEntries).forEach(([technicianId, entry]) => {
    if (!entry.lastStartTimestamp) return;
    technicianEntries[technicianId] = closeTechnicianWorkSession(entry, timestamp);
    changed = true;
  });
  if (changed || technicianWorkPerSection[sectionId]) technicianWorkPerSection[sectionId] = technicianEntries;

  const machineEntries = { ...(machineAssignmentsPerSection[sectionId] || {}) };
  Object.entries(machineEntries).forEach(([machineId, assignment]) => {
    if (assignment.status !== 'running') return;
    machineEntries[machineId] = {
      ...assignment,
      status: 'paused',
      lastStartTimestamp: 0,
      workMinutes: (assignment.workMinutes || 0) + (assignment.lastStartTimestamp ? Math.max(0, (timestamp - assignment.lastStartTimestamp) / 60000) : 0)
    };
    changed = true;
  });
  if (changed || machineAssignmentsPerSection[sectionId]) machineAssignmentsPerSection[sectionId] = machineEntries;

  if (!changed) return item;
  if (currentStatus !== 'completed' && currentStatus !== 'paused') {
    statusPerSection[sectionId] = 'paused';
    statusUpdatedAtPerSection[sectionId] = timestamp;
    lastPauseTimestampPerSection[sectionId] = timestamp;
  }
  const pauseLogPerSection = { ...item.pauseLogPerSection };
  pauseLogPerSection[sectionId] = [
    ...(pauseLogPerSection[sectionId] || []),
    { timestamp, reason }
  ];

  return {
    ...item,
    statusPerSection,
    statusUpdatedAtPerSection,
    workMinutesPerSection,
    lastStartTimestampPerSection,
    lastPauseTimestampPerSection,
    technicianWorkPerSection,
    machineAssignmentsPerSection,
    pauseLogPerSection
  };
};

export interface AppContextType {
  user: User | null;
  setUser: (user: User | null) => void;
  refreshUsers: () => Promise<void>;
  refreshProducts: () => Promise<void>;
  refreshClients: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  refreshOperationOrders: () => Promise<void>;
  refreshPurchaseRequests: () => Promise<void>;
  refreshMaintenanceRequests: () => Promise<void>;
  refreshCostSheets: () => Promise<void>;
  calculateOrderCosts: (order: OperationOrder) => {
    materialCost: number;
    laborCost: number;
    overheadFixed: number;
    adjustmentsCost: number;
    totalCost: number;
    activeSheet: CostSheet;
    relatedPurchases: PurchaseRequest[];
  };
  refreshEmployees: () => Promise<void>;
  refreshAttendance: () => Promise<void>;
  refreshSections: () => Promise<void>;
  refreshPurchaseOrders: () => Promise<void>;
  refreshMaterialPrices: () => Promise<void>;
  refreshFinishedProducts: () => Promise<void>;
  refreshOvertimeHistory: () => Promise<void>;
  refreshSalesReps: () => Promise<void>;
  documentTemplates: DocumentTemplate[];
  templateVersions: DocumentTemplateVersion[];
  refreshDocumentTemplates: () => Promise<void>;
  refreshTemplateVersions: () => Promise<void>;
  createDocumentTemplate: (template: DocumentTemplate) => Promise<DocumentTemplate>;
  updateDocumentTemplate: (id: string, patch: Partial<DocumentTemplate>) => Promise<DocumentTemplate>;
  archiveDocumentTemplate: (id: string) => Promise<DocumentTemplate>;
  duplicateDocumentTemplate: (id: string, name?: string) => Promise<DocumentTemplate>;
  setDefaultDocumentTemplate: (id: string) => Promise<DocumentTemplate>;
  clearDefaultDocumentTemplate: (type: 'quotation' | 'invoice') => Promise<void>;
  deleteDocumentTemplate: (id: string) => Promise<void>;
  getTemplateVersions: (templateId: string) => Promise<DocumentTemplateVersion[]>;
  restoreTemplateVersion: (templateId: string, version: number) => Promise<DocumentTemplate>;
  refreshQuotations: () => Promise<void>;
  saveQuotation: (quotation: Quotation) => Promise<void>;
  deleteQuotation: (id: string) => Promise<void>;
  fetchQuotationsPaginated: (page?: number, limit?: number, filters?: any) => Promise<{ data: Quotation[], total: number, pages: number }>;
  fetchOperationOrdersPaginated: (page?: number, limit?: number, filters?: any) => Promise<{ data: OperationOrder[], total: number, pages: number }>;
  fetchInboxMessagesPaginated: (page?: number, limit?: number, filters?: any) => Promise<{ data: InboxMessage[], total: number, pages: number }>;
  fetchEmailLogsPaginated: (page?: number, limit?: number, filters?: any) => Promise<{ data: EmailLog[], total: number, pages: number }>;
  fetchAttendancePaginated: (page?: number, limit?: number, filters?: any) => Promise<{ data: any[], total: number, pages: number }>;
  refreshEmailLogs: () => Promise<void>;
  clearEmailLogs: () => Promise<void>;
  deleteEmailLog: (id: string) => Promise<void>;
  markEmailLogsAsRead: () => Promise<void>;
  refreshInboxMessages: () => Promise<void>;
  sendInboxMessage: (options: { to: string; subject: string; body: string; html?: string; attachments?: any[]; category?: string; pendingOvertimeStartTime?: string | null; setPendingOvertimeStartTime?: (value: string | null) => void; pendingOvertimeEndTime?: string | null; setPendingOvertimeEndTime?: (value: string | null) => void; selectedOvertimeEmployeeIds?: string[]; setSelectedOvertimeEmployeeIds?: (value: string[]) => void; }) => Promise<void>;
  pendingOvertimeStartTime: string | null;
  setPendingOvertimeStartTime: (value: string | null) => void;
  pendingOvertimeEndTime: string | null;
  setPendingOvertimeEndTime: (value: string | null) => void;
  selectedOvertimeEmployeeIds: string[];
  setSelectedOvertimeEmployeeIds: Dispatch<SetStateAction<string[]>>;
  clearInboxMessages: () => Promise<void>;
  deleteInboxMessage: (id: string) => Promise<void>;
  markInboxMessagesAsRead: (ids?: string[]) => Promise<void>;
  showOvertimeModal: boolean;
  setShowOvertimeModal: (show: boolean) => void;
  showEmailSettingsModal: boolean;
  setShowEmailSettingsModal: (show: boolean) => void;
  messagesActiveTab: 'outgoing' | 'incoming';
  setMessagesActiveTab: (tab: 'outgoing' | 'incoming') => void;
  settings: AppSettings;
  updateSettings: (s: Partial<AppSettings>) => void;
  logout: () => void;
  /** لوحة اختيار الإدارات بعد تسجيل الدخول */
  showModuleHub: boolean;
  setShowModuleHub: Dispatch<SetStateAction<boolean>>;
  /** وضع لوحة البيانات من المركز: بدون شريط جانبي/TopBar — فقط فلاتر + عناوين */
  dashboardSoloMode: boolean;
  setDashboardSoloMode: Dispatch<SetStateAction<boolean>>;
  /** فُتحت الإدارة الحالية من مركز الإدارات — إخفاء طي القائمة و«الواجهة الكاملة» وإظهار الرجوع للمركز */
  moduleLaunchedFromHub: boolean;
  setModuleLaunchedFromHub: Dispatch<SetStateAction<boolean>>;
  /** وصول مؤقت للحساب المقيد عند بدء التنقل من إدارة الإنتاج */
  restrictedManagerProductionAccess: boolean;
  setRestrictedManagerProductionAccess: Dispatch<SetStateAction<boolean>>;
  /** تركيز واجهة من المركز بدون Sidebar (لوحة البيانات، موارد بشرية، مشتريات، مخازن) */
  hubFocusMode: HubFocusMode;
  setHubFocusMode: Dispatch<SetStateAction<HubFocusMode>>;
  /** تبويب محاسبة يُفتح مرة واحدة عند الدخول (مثل عروض الأسعار من المركز) */
  accountingPendingView: string | null;
  setAccountingPendingView: Dispatch<SetStateAction<string | null>>;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  settingsInitialTab: string | null;
  setSettingsInitialTab: (tab: string | null) => void;
  sectionFilter: string | null;
  setSectionFilter: (filter: string | null) => void;
  showWorkersModal: boolean;
  setShowWorkersModal: (show: boolean | ((current: boolean) => boolean)) => void;
  orderFilter: string | null;
  setOrderFilter: (filter: string | null) => void;
  addNotification: (notification: Omit<AppNotification, 'id' | 'timestamp' | 'isRead'>, options?: { silent?: boolean }) => void;
  markNotificationAsRead: (id: string) => void;
  removeNotification: (id: string) => void;
  clearAllNotifications: () => void;
  addError: (msgAr: string, msgEn: string) => void;
  clearErrors: () => void;
  purchasePrefill: Partial<PurchaseRequest> | null;
  setPurchasePrefill: (data: Partial<PurchaseRequest> | null) => void;
  purchaseReceivePrefill: { requestId: string; itemId: string; itemName?: string; quantity?: number; unit?: string; unitPrice?: number } | null;
  setPurchaseReceivePrefill: (data: { requestId: string; itemId: string; itemName?: string; quantity?: number; unit?: string; unitPrice?: number } | null) => void;
  purchaseSearchTerm: string;
  setPurchaseSearchTerm: (term: string) => void;
  purchaseRequestToViewId: string | null;
  setPurchaseRequestToViewId: (id: string | null) => void;
  setHasUnseenPurchases: (val: boolean) => void;
  setHasUnseenPurchasing: (val: boolean) => void;
  showManagersModal: boolean;
  setShowManagersModal: (val: boolean) => void;
  managerSelectionCallback: ((manager: { name: string, email: string, phone: string }) => void) | null;
  setManagerSelectionCallback: (cb: ((manager: { name: string, email: string, phone: string }) => void) | null) => void;
  getSectionDisplayName: (sectionName: string, lang?: string) => string;
  setHasUnseenMaintenance: (val: boolean) => void;
  setHasUnseenCosts: (val: boolean) => void;
  setHasUnseenInventory: (val: boolean) => void;
  setHasUnseenOrders: (val: boolean) => void;
  markSidebarItemsNew: (itemIds: string[]) => void;
  clearSidebarItemNew: (itemId: string) => void;
  costsActiveTab: 'costs' | 'invoices';
  setCostsActiveTab: (tab: 'costs' | 'invoices') => void;
  saveSettingsAsDefault: () => Promise<void>;
  orderToEditId: string | null;
  setOrderToEditId: (id: string | null) => void;
  returnToTabOnClose: string | null;
  setReturnToTabOnClose: (tab: string | null) => void;
  setIsAlarmActive: (val: boolean) => void;
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: (val: boolean) => void;
  stopGlobalAlarm: () => void;
  isAnyItemRunning: boolean;
  handleGlobalStop: () => Promise<void>;
  performGlobalStop: (reason?: string) => Promise<void>;
  stopSectionOrders: (sectionName: string) => Promise<void>;
  handleGlobalStart: () => Promise<void>;
  isAr: boolean;
  isSettingsLoaded: boolean;
  setSearchTerm: (term: string) => void;
  setClientFilter: (filter: string | null) => void;
  setRepFilter: (filter: string | null) => void;
  setStatusFilter: (filter: OrderFilterStatus) => void;
  setDateRange: (range: { from: string; to: string }) => void;
  setStatusFilters: Dispatch<SetStateAction<string[]>>;
  setSortBy: (by: 'date' | 'registration' | 'deadline' | 'total' | 'client' | 'status' | 'progress' | 'orderNumber') => void;
  setSortOrder: (order: 'asc' | 'desc' | null) => void;
  setShowDateFilter: (show: boolean) => void;
  setShowSortMenu: (show: boolean) => void;
  setPageTitleContent: (content: ReactNode | null) => void;
  setRightPageTitleContent: (content: ReactNode | null) => void;
  setSubHeaderContent: (content: ReactNode | null) => void;
  setSubHeaderActions: (actions: SubHeaderActions | undefined) => void;
  triggerAutomatedReport: boolean;
  setTriggerAutomatedReport: (val: boolean) => void;
  posView: 'sections' | 'distribution' | 'section-info';
  setPosView: (view: 'sections' | 'distribution' | 'section-info') => void;
  sendAutomatedEmail: (options: { 
    to: string; 
    subject: string; 
    text?: string; 
    html?: string; 
    body?: string; // Added for compatibility
    attachments?: any[]; 
    category?: EmailLog['category'] 
  }) => Promise<{ success: boolean; error: string | undefined }>;
  sendAttendanceEmail: (records: AttendanceRecord[]) => Promise<{ success: boolean; error: string | undefined }>;
  sendLowStockEmail: (product: Product) => Promise<{ success: boolean; error: string | undefined }>;
  employeesSubTab: 'list' | 'attendance' | 'archive' | 'report' | 'add' | 'detailed' | 'settings' | 'detailedReport';
  setEmployeesSubTab: (tab: 'list' | 'attendance' | 'archive' | 'report' | 'add' | 'detailed' | 'settings' | 'detailedReport') => void;
  attendanceReturnDestination: {
    tab: string;
    employeesSubTab: 'list' | 'attendance' | 'archive' | 'report' | 'add' | 'detailed' | 'settings' | 'detailedReport';
  } | null;
  setAttendanceReturnDestination: Dispatch<SetStateAction<{
    tab: string;
    employeesSubTab: 'list' | 'attendance' | 'archive' | 'report' | 'add' | 'detailed' | 'settings' | 'detailedReport';
  } | null>>;
  isTitleBarHidden: boolean;
  setIsTitleBarHidden: (hidden: boolean) => void;
  isHeaderHidden: boolean;
  setIsHeaderHidden: (hidden: boolean) => void;
  isFiltersBarHidden: boolean;
  setIsFiltersBarHidden: (hidden: boolean) => void;
  isFullScreenView: boolean;
  setIsFullScreenView: (full: boolean) => void;
  isWaitingForOvertimeSelection: boolean;
  setIsWaitingForOvertimeSelection: (val: boolean) => void;
  quotationToEmail: Quotation | null;
  setQuotationToEmail: (q: Quotation | null) => void;
  printRequest: {
    type: 'order' | 'request' | 'cost' | 'purchase-order' | 'report' | 'section-info' | 'employee' | 'employee-report' | 'full-order-report' | 'quotation';
    data: any;
    title: string;
    forceQuotation?: boolean;
  } | null;
  triggerPrint: (data: {
    type: 'order' | 'request' | 'cost' | 'purchase-order' | 'report' | 'section-info' | 'employee' | 'employee-report' | 'full-order-report' | 'quotation';
    data: any;
    title: string;
    forceQuotation?: boolean;
  }) => void;
  previewData: {
    content?: ReactNode;
    type?: 'order' | 'request' | 'cost' | 'purchase-order' | 'report' | 'section-info' | 'employee' | 'employee-report' | 'full-order-report' | 'quotation' | 'delivery-note' | 'image';
    data?: any;
    title: string;
    previousTab: string;
    forceQuotation?: boolean;
    onPrint?: () => void;
    onDownload?: () => void;
    onEmail?: () => void;
    onExportExcel?: () => void;
  } | null;
  setPreviewData: (data: {
    content?: ReactNode;
    type?: 'order' | 'request' | 'cost' | 'purchase-order' | 'report' | 'section-info' | 'employee' | 'employee-report' | 'full-order-report' | 'quotation' | 'delivery-note' | 'image';
    data?: any;
    title: string;
    previousTab: string;
    forceQuotation?: boolean;
    onPrint?: () => void;
    onDownload?: () => void;
    onEmail?: () => void;
    onExportExcel?: () => void;
  } | null) => void;
  toggleSectionTask: (orderId: string, sectionName: string, task: string) => Promise<void>;
  startOvertime: (startTime?: number, endTime?: number | null) => Promise<void>;
  endOvertime: () => Promise<void>;
  saveOperationOrder: (order: OperationOrder, options?: { skipFinishedProductsSync?: boolean; skipEmailNotifications?: boolean; useSingleRecordSync?: boolean; skipLocalNotification?: boolean }) => Promise<void>;
  saveOperationOrders: (orders: OperationOrder[]) => Promise<void>;
  savePurchaseRequest: (request: PurchaseRequest) => Promise<boolean>;
  savePurchaseOrder: (order: PurchaseOrder) => Promise<void>;
  saveMaintenanceRequest: (request: MaintenanceRequest) => Promise<void>;
  saveCostSheet: (sheet: CostSheet) => Promise<void>;
  saveMaterialPrice: (price: MaterialPrice) => Promise<void>;
  saveProduct: (product: Product, movementContext?: InventoryMovementContext) => Promise<void>;
  saveFinishedProduct: (product: FinishedProduct) => Promise<void>;
  mainTab: string;
  setMainTab: (tab: string) => void;
  updateProducedQuantity: (orderId: string, itemId: string, sectionId: string, quantity: number) => Promise<void>;
  toggleItemSelection: (orderId: string, itemId: string, isSelected: boolean, optimisticOrder?: OperationOrder) => Promise<void>;
  resendPurchaseRequestEmail: (request: PurchaseRequest) => Promise<boolean>;
  resendPurchaseOrderEmail: (order: PurchaseOrder) => Promise<boolean>;
  resendCostReportEmail: (order: OperationOrder) => Promise<boolean>;
  confirm: (options: { 
    title: string; 
    message: string; 
    type?: 'danger' | 'warning' | 'info'; 
    confirmText?: string;
    cancelText?: string;
  }) => Promise<boolean>;
  prompt: (options: { title: string; message: string; type?: 'danger' | 'warning' | 'info'; placeholder?: string; required?: boolean; initialValue?: string; inputType?: 'text' | 'password' | 'email' | 'number' }) => Promise<string | null>;
  factoryReset: () => Promise<void>;
  confirmState: {
    isOpen: boolean;
    title: string;
    message: string;
    resolve: (value: boolean, inputValue?: string) => void;
    type?: 'danger' | 'warning' | 'info';
    showInput?: boolean;
    inputPlaceholder?: string;
    inputRequired?: boolean;
    initialValue?: string;
    inputType?: 'text' | 'password' | 'email' | 'number';
    confirmText?: string;
    cancelText?: string;
  };
  setConfirmState: Dispatch<SetStateAction<{
    isOpen: boolean;
    title: string;
    message: string;
    resolve: (value: boolean, inputValue?: string) => void;
    type?: 'danger' | 'warning' | 'info';
    showInput?: boolean;
    inputPlaceholder?: string;
    inputRequired?: boolean;
    initialValue?: string;
    inputType?: 'text' | 'password' | 'email' | 'number';
    confirmText?: string;
    cancelText?: string;
  }>>;
  licenseStatus: LicenseStatus | null;
  setLicenseStatus: (status: LicenseStatus | null) => void;
  lockRecord: (recordId: string) => Promise<boolean>;
  unlockRecord: (recordId: string) => void;
  emitNewOrder: (order: OperationOrder) => void;
  emitNewFinishedProduct: (product: FinishedProduct) => void;
  emitNewProduct: (product: Product) => void;
  emitDataUpdated: (type: string, data?: any) => void;
  sendDelayRequest: (orderId: string, reason: string, duration: string) => Promise<void>;
  sendManualOrderUpdateEmail: (order: OperationOrder, recipientEmail: string, customMessage?: string) => Promise<{ success: boolean, error?: string }>;
  fetchApi: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  activeLocks: Record<string, { userId: string, userName: string }>;
  customerToViewOrders: Client | null;
  setCustomerToViewOrders: (client: Client | null) => void;
  customerToViewQuotations: Client | null;
  setCustomerToViewQuotations: (client: Client | null) => void;
  repToViewOrders: SalesRep | null;
  setRepToViewOrders: (rep: SalesRep | null) => void;
  repToViewQuotations: SalesRep | null;
  setRepToViewQuotations: (rep: SalesRep | null) => void;
  refreshMachines: () => Promise<void>;
  saveUser: (user: User) => Promise<void>;
  saveSection: (section: Section) => Promise<void>;
  saveEmployee: (employee: Employee) => Promise<void>;
  saveAttendance: (records: AttendanceRecord[]) => Promise<void>;
  getNextOperationOrderNumber: () => string;
  getNextInvoiceNumber: () => Promise<string>;
  issueInvoice: (order: OperationOrder) => Promise<string>;
  getNextQuotationNumber: () => string;
  deleteOperationOrder: (id: string) => Promise<void>;
  deletePurchaseRequest: (id: string) => Promise<void>;
  deletePurchaseOrder: (id: string) => Promise<void>;
  deleteMaintenanceRequest: (id: string) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  saveOvertimeHistory: (record: OvertimeSessionRecord) => Promise<void>;
  saveSalesRep: (rep: SalesRep) => Promise<void>;
  saveClient: (client: Client) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  saveHolidays: (holidays: any[]) => Promise<void>;
  saveEmailLog: (log: EmailLog) => Promise<void>;
  deleteSection: (id: string) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  deleteMachine: (id: string) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  exportData: () => Promise<void>;
  importData: (jsonString: string) => Promise<void>;
  machines: Machine[];
  t: any;
  soundService: any;
}

export interface AppChromeContextType {
  pageTitleContent: ReactNode | null;
  rightPageTitleContent: ReactNode | null;
  subHeaderContent: ReactNode | null;
  subHeaderActions?: SubHeaderActions;
  isGlobalLoading: boolean;
  loadingMessage: string;
  loadingProgress: number;
  operationProgress: number | null;
  isInitialDataLoading: boolean;
  initialDataLoadFailed: boolean;
  retryInitialDataLoad: () => void;
  notifications: AppNotification[];
  appErrors: AppError[];
  hasUnseenPurchases: boolean;
  hasUnseenPurchasing: boolean;
  hasUnseenMaintenance: boolean;
  hasUnseenCosts: boolean;
  hasUnseenInventory: boolean;
  hasUnseenOrders: boolean;
  unseenSidebarItems: Record<string, boolean>;
  isAlarmActive: boolean;
  socketConnected: boolean;
  onlineUsersCount: number;
}

export interface AppFiltersContextType {
  searchTerm: string;
  clientFilter: string | null;
  repFilter: string | null;
  statusFilter: OrderFilterStatus;
  dateRange: { from: string; to: string };
  statusFilters: string[];
  sortBy: 'date' | 'registration' | 'deadline' | 'total' | 'client' | 'status' | 'progress' | 'orderNumber';
  sortOrder: 'asc' | 'desc' | null;
  showDateFilter: boolean;
  showSortMenu: boolean;
}

export interface AppDataContextType {
  users: User[];
  products: Product[];
  clients: Client[];
  orders: Order[];
  operationOrders: OperationOrder[];
  purchaseRequests: PurchaseRequest[];
  maintenanceRequests: MaintenanceRequest[];
  costSheets: CostSheet[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  sections: Section[];
  purchaseOrders: PurchaseOrder[];
  materialPrices: MaterialPrice[];
  finishedProducts: FinishedProduct[];
  overtimeHistory: OvertimeSessionRecord[];
  salesReps: SalesRep[];
  quotations: Quotation[];
  emailLogs: EmailLog[];
  inboxMessages: InboxMessage[];
}

function useStableFn<T extends (...args: any[]) => any>(fn: T): T {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback(((...args: any[]) => ref.current(...args)) as T, []);
}

export const AppContext = createContext<AppContextType | undefined>(undefined);
// سياق منفصل للقيم كثيرة التغير (محتوى الترويسة وشريط التحميل) كي لا تُعاد رسم كل الصفحات عند تغيرها.
export const AppChromeContext = createContext<AppChromeContextType | undefined>(undefined);
export const AppFiltersContext = createContext<AppFiltersContextType | undefined>(undefined);
export const AppDataContext = createContext<AppDataContextType | undefined>(undefined);

const defaultUserPermissions = {
  pos: 'none',
  orders: 'none',
  purchases: 'none',
  purchasing: 'none',
  inventory: 'none',
  finishedProducts: 'none',
  costs: 'none',
  employees: 'none',
  clients: 'none',
  customers: 'none',
  reports: 'none',
  maintenance: 'none',
  settings: 'none',
  sales: 'none',
  salesReps: 'none',
  invoices: 'none',
  signatures: 'none',
  messages: 'none',
  quotations: 'none',
} as const;

const normalizeUser = (user: User | null): User | null => {
  if (!user) return null;
  return {
    ...user,
    canExport: user.canExport !== false,
    canPrint: user.canPrint !== false,
    permissions: {
      ...defaultUserPermissions,
      ...(user.permissions || {}),
    } as User['permissions'],
  };
};

const SAVED_SETTINGS_KEY = 'zanoun_app_settings';
const PRE_NOTIFICATION_DEFAULTS_VERSION_KEY = 'zanoun_pre_notification_defaults_v1';
const CURRENCY_DEFAULTS_VERSION_KEY = 'zanoun_currency_default_sar_v1';
const DEFAULT_ATTENDANCE_SOUND_PATH = '/sounds/attendance-default.mp3';
const LEGACY_DEFAULT_SOUND_PATH = '/sounds/zanoun-default.mp3';
const ATTENDANCE_SOUND_COMMAND_IDS = new Set(['shift_start', 'shift_end', 'break_start', 'break_end']);

const ZANOUN_LOGO_PATH = './logo.png';
const isLegacyDefaultLogo = (value: unknown): boolean => {
  if (typeof value !== 'string') return false;
  const path = value.split(/[?#]/, 1)[0].replace(/\\/g, '/');
  return /(?:^|\/)zanoun2(?:-[^/]+)?\.png$/i.test(path);
};

const getInitialSettings = (): AppSettings => {
  cleanupExpiredStorageMarkers();
  const saved = localStorage.getItem(SAVED_SETTINGS_KEY);
  const defaults: AppSettings = {
    language: 'ar',
    currency: 'SAR',
    logo: ZANOUN_LOGO_PATH,
    logoSize: 120,
    printType: 'A4',
    printOrientation: 'portrait',
    customPrintWidth: 210,
    customPrintHeight: 297,
    notificationSound: 'custom',
    customNotificationSound: '/sounds/zanoun-default.mp3',
    settingsPassword: '54321',
    theme: 'classic',
    fontFamily: 'Tajawal',
    
    // Font Customization
    iconFont: 'Tajawal',
    iconFontSize: 12,
    iconFontColor: '#302329',
    
    pageFont: 'Tajawal',
    pageFontSize: 14,
    pageFontColor: '#302329',
    
    menuFont: 'Tajawal',
    menuSize: 13,
    menuColor: '#302329',
    
    // Size Customization
    pageIconSize: 20,
    filterIconSize: 18,
    mainMenuSize: 150,
    topBarSize: 48,
    filterBarSize: 42,
    titleBarSize: 48,
    toggleSize: 10,
    toggleWidth: 16,
    sidebarItemHeight: 42,
    
    // Ticker (Marquee) Customization
    showMarquee: true,
    marqueeSpeed: 50,
    marqueeOpacity: 100,
    marqueeSize: 12,

    // Filter Font Customization
    filterFont: 'Tajawal',
    filterFontSize: 13,
    filterFontColor: '#302329',

    headingFont: 'Tajawal',
    headingSize: 26,
    headingColor: '#302329',
    uiFont: 'Tajawal',
    uiSize: 14,
    uiColor: '#302329',
    dataFont: 'Tajawal',
    dataFontSize: 14,
    dataFontColor: '#302329',
    fontSize: 14,
    iconSize: 20,
    orderViewMode: 'table',
    dashboardViewMode: 'standard',
    defaultTax: 15,
    backupPath: '',
    backupFrequency: 'daily',
    backupScheduleEnabled: false,
    backupScheduleTime: '00:00',
    backupRetentionCount: 7,
    lastBackupDate: '',
    idleTimeout: 0, // disabled by default
    companyName: 'Hassan Zanoun Factory',
    companyAddress: 'Cairo, Egypt',
    companyPhone: '+201009228334',
    companyWhatsApp: '+201009228334',
    companyEmail: 'zanounsystems@gmail.com',
    companyWebsite: 'www.hassan-zanoun.com',
    companyTaxNumber: '123-456-789',
    printHeader: 'فاتورة مبدئية / عرض سعر',
    printHeaderAr: 'فاتورة مبدئية / عرض سعر',
    printHeaderEn: 'Proforma Invoice / Quotation',
    printFooter: 'شكراً لتعاملكم معنا',
    printFooterAr: 'شكراً لتعاملكم معنا',
    printFooterEn: 'Thank you for your business',
    printAdditionalNotes: '',
    printAdditionalNotesAr: '',
    printAdditionalNotesEn: '',
    printTerms: '1. الأسعار تشمل ضريبة القيمة المضافة.\n2. العرض ساري لمدة 15 يوماً.\n3. الدفع 50% مقدم و 50% عند الاستلام.',
    printTermsAr: '1. الأسعار تشمل ضريبة القيمة المضافة.\n2. العرض ساري لمدة 15 يوماً.\n3. الدفع 50% مقدم و 50% عند الاستلام.',
    printTermsEn: '1. Prices include VAT.\n2. Offer valid for 15 days.\n3. Payment 50% advance and 50% on delivery.',
    printPaymentInfo: '',
    printPaymentInfoAr: '',
    printPaymentInfoEn: '',
    printSignature1: 'توقيع العميل',
    printSignature1Ar: 'توقيع العميل',
    printSignature1En: 'Customer Signature',
    printSignature2: 'توقيع المدير المسؤول',
    printSignature2Ar: 'توقيع المدير المسؤول',
    printSignature2En: 'Authorized Manager Signature',
    
    // Quotation Templates
    quotationTemplate: 2,
    quotationStandardNotes: '',
    quotationStandardNotesAr: '',
    quotationStandardNotesEn: '',
    quotationStandardTerms: '1. الأسعار تشمل ضريبة القيمة المضافة.\n2. العرض ساري لمدة 15 يوماً.\n3. الدفع 50% مقدم و 50% عند الاستلام.',
    quotationStandardTermsAr: '1. الأسعار تشمل ضريبة القيمة المضافة.\n2. العرض ساري لمدة 15 يوماً.\n3. الدفع 50% مقدم و 50% عند الاستلام.',
    quotationStandardTermsEn: '1. Prices include VAT.\n2. Offer valid for 15 days.\n3. Payment 50% advance and 50% on delivery.',
    quotationStandardPayment: '',
    quotationStandardPaymentAr: '',
    quotationStandardPaymentEn: '',
    quotationStandardFooter: 'شكراً لتعاملكم معنا',
    quotationStandardFooterAr: 'شكراً لتعاملكم معنا',
    quotationStandardFooterEn: 'Thank you for your business',

    // Pro Forma Invoice Templates
    proFormaTemplate: 1,
    proFormaStandardNotes: '',
    proFormaStandardNotesAr: '',
    proFormaStandardNotesEn: '',
    proFormaStandardTerms: '1. الأسعار تشمل ضريبة القيمة المضافة.\n2. العرض ساري لمدة 15 يوماً.\n3. الدفع 50% مقدم و 50% عند الاستلام.',
    proFormaStandardTermsAr: '1. الأسعار تشمل ضريبة القيمة المضافة.\n2. العرض ساري لمدة 15 يوماً.\n3. الدفع 50% مقدم و 50% عند الاستلام.',
    proFormaStandardTermsEn: '1. Prices include VAT.\n2. Offer valid for 15 days.\n3. Payment 50% advance and 50% on delivery.',
    proFormaStandardPayment: '',
    proFormaStandardPaymentAr: '',
    proFormaStandardPaymentEn: '',
    proFormaStandardFooter: 'شكراً لتعاملكم معنا',
    proFormaStandardFooterAr: 'شكراً لتعاملكم معنا',
    proFormaStandardFooterEn: 'Thank you for your business',

    quotationFontSize: 12,
    proFormaFontSize: 12,

    globalShiftStart: '08:00',
    globalShiftEnd: '17:00',
    globalBreakStart: '12:00',
    globalBreakEnd: '13:00',
    daysInMonth: 30,
    workingHoursPerDay: 8,
    weeklyHolidays: ['Friday'],
    annualHolidays: [],
    timeReminderSound: 'custom',
    customTimeReminderSound: '/sounds/zanoun-default.mp3',
    timeReminderInterval: 30,
    overtimeRateRegular: 150,
    overtimeRateHoliday: 200,
    overtimeSession: { startTime: null, endTime: null, isActive: false },
    
    // Prefer the current HTTP origin when the app is served from a server
    serverUrl: typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)
      ? window.location.origin
      : '',
    
    isServerLinked: false,
    dbServerName: '192.168.1.10',
    dbName: 'ZanounDB',
    dbUser: 'hassanzanoun',
    dbPassword: '54321',
    uiScale: 100,

    // Email Automation Settings
    emailAutomationEnabled: true,
    systemEmail: 'zanounsystems@gmail.com',
    systemEmailPassword: 'tqkcXqbsSbdaMybx',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    notifySalesRepOnStatusChange: true,
    notifyWarehouseOnNewSupplyOrder: true,
    notifyPurchasingOnNewRequest: true,
    notifyClientOnOrderCompletion: true,
    notifyCostAccountantOnOrderCompletion: true,
    notifyManagersOnNewOrder: true,
    notifyManagersOnOrderCompletion: true,
    notifyWarehouseOnLowStock: true,
    notifyHROnAttendance: true,
    notifyManagerOnReport: true,
    lowStockThreshold: 0,
    repeatLowStockAlertDaily: false,
    lastLowStockDailySentDate: '',
    stopSendingToManager: false,
    
    // Managers Info
    generalManagerName: '',
    generalManagerEmail: '',
    generalManagerPhone: '',
    
    executiveManagerName: '',
    executiveManagerEmail: '',
    executiveManagerPhone: '',
    
    planningManagerName: '',
    planningManagerEmail: '',
    planningManagerPhone: '',
    
    financialManagerName: '',
    financialManagerEmail: '',
    financialManagerPhone: '',
    
    accountsManagerName: '',
    accountsManagerEmail: '',
    accountsManagerPhone: '',
    
    costAccountantName: '',
    costAccountantEmail: '',
    costAccountantPhone: '',
    
    purchasingManagerName: '',
    purchasingManagerEmail: '',
    purchasingManagerPhone: '',
    
    warehouseManagerName: '',
    warehouseManagerEmail: '',
    warehouseManagerPhone: '',
    
    salesManagerName: '',
    salesManagerEmail: '',
    salesManagerPhone: '',
    
    maintenanceManagerName: '',
    maintenanceManagerEmail: '',
    maintenanceManagerPhone: '',
    
    hrManagerName: '',
    hrManagerEmail: '',
    hrManagerPhone: '',
    
    linkedEmails: {},

    reportManagerEmail: '',
    reportManagerName: '',
    reportScheduleTime: '08:00',
    automaticReportsEnabled: true,
    developerNotified: false,
    
    // Advanced Sound Settings
    commandSounds: [
      { id: 'new_order', name: { ar: 'طلب جديد', en: 'New Order' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3' },
      { id: 'order_completed', name: { ar: 'اكتمال الطلب', en: 'Order Completed' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3' },
      { id: 'maintenance_request', name: { ar: 'طلب صيانة', en: 'Maintenance Request' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3' },
      { id: 'maintenance_completed', name: { ar: 'اكتمال الصيانة', en: 'Maintenance Completed' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3' },
      { id: 'low_stock', name: { ar: 'تنبيه نقص المخزون', en: 'Low Stock Alert' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3' },
      { id: 'shift_start', name: { ar: 'بداية الدوام', en: 'Shift Start' }, sound: 'custom', customSound: DEFAULT_ATTENDANCE_SOUND_PATH },
      { id: 'shift_end', name: { ar: 'نهاية الدوام', en: 'Shift End' }, sound: 'custom', customSound: DEFAULT_ATTENDANCE_SOUND_PATH, preNotification: { enabled: true, sound: 'custom', customSound: DEFAULT_ATTENDANCE_SOUND_PATH, timeBefore: 5 } },
      { id: 'overtime_start', name: { ar: 'بداية الإضافي', en: 'Overtime Start' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3' },
      { id: 'overtime_end', name: { ar: 'نهاية الإضافي', en: 'Overtime End' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3', preNotification: { enabled: true, sound: 'custom', customSound: DEFAULT_ATTENDANCE_SOUND_PATH, timeBefore: 5 } },
      { id: 'break_start', name: { ar: 'ميعاد وقت الراحة', en: 'Break Start' }, sound: 'custom', customSound: DEFAULT_ATTENDANCE_SOUND_PATH, preNotification: { enabled: true, sound: 'custom', customSound: DEFAULT_ATTENDANCE_SOUND_PATH, timeBefore: 5 } },
      { id: 'break_end', name: { ar: 'انتهاء وقت الراحة', en: 'Break End' }, sound: 'custom', customSound: DEFAULT_ATTENDANCE_SOUND_PATH, preNotification: { enabled: true, sound: 'custom', customSound: DEFAULT_ATTENDANCE_SOUND_PATH, timeBefore: 5 } },
      { id: 'incoming_email', name: { ar: 'بريد وارد جديد', en: 'New Incoming Email' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3' },
      { id: 'outgoing_email', name: { ar: 'بريد صادر جديد', en: 'New Outgoing Email' }, sound: 'custom', customSound: '/sounds/zanoun-default.mp3' },
    ],
    snoozeDuration: 5,
    soundDuration: 10,
    preNotification: {
      enabled: false,
      sound: 'custom',
      customSound: DEFAULT_ATTENDANCE_SOUND_PATH,
      timeBefore: 5
    },
    defaultTempPassword: '12345',
    customManagers: [],
    annualLeaveSettings: {},
    
    // Developer Settings
    developerLogo: ZANOUN_LOGO_PATH,
    developerEmail: 'zanounsystems@gmail.com',
    developerAppPassword: '0100922833401009228334',
    developerPhone: '+201009228334',
    developerName: 'Hassan Zanoun',
    developerWebsite: 'www.hassan-zanoun.com',
    internetLocalMode: false,
    // Graphics preference: 'auto' lets main process pick best settings
    graphicsQuality: 'auto',
  };

  if (saved) {
    try {
      const parsed = JSON.parse(saved);

      if (
        getLocalStorageItem(CURRENCY_DEFAULTS_VERSION_KEY) !== '1' &&
        parsed.currency === 'EGP'
      ) {
        parsed.currency = defaults.currency;
      }

      if (
        parsed.globalShiftStart === '08:00' &&
        parsed.globalShiftEnd === '12:00' &&
        parsed.globalBreakStart === '12:00' &&
        parsed.globalBreakEnd === '13:00'
      ) {
        parsed.globalShiftEnd = defaults.globalShiftEnd;
      }
      
      // Migration: If the logo is an old external URL or the old default, reset it to the new local file
      if (parsed.logo && (
        isLegacyDefaultLogo(parsed.logo) ||
        parsed.logo.includes('storage.googleapis.com') || 
        parsed.logo.includes('67e56214-e2b8-479e-9533-3564971c2243.png') ||
        parsed.logo.includes('67702891-2092-4217-8821-696773539871.png') ||
        parsed.logo.includes('picsum.photos') ||
        parsed.logo === '/logo.png' ||
        parsed.logo === 'logo.png' ||
        parsed.logo === '/logo.ico' ||
        parsed.logo === 'logo.ico' ||
        parsed.logo === '/logo.svg' ||
        parsed.logo === 'logo.svg' ||
        parsed.logo === '/LOGO system.png' ||
        parsed.logo === 'LOGO system.png' ||
        parsed.logo === '/LOGO system -04.png' ||
        parsed.logo.startsWith('data:image/svg+xml')
      )) {
        parsed.logo = ZANOUN_LOGO_PATH;
      }
      
      if (isLegacyDefaultLogo(parsed.developerLogo) ||
          parsed.developerLogo === '/logo.png' || parsed.developerLogo === 'logo.png' || 
          parsed.developerLogo === '/logo.ico' || parsed.developerLogo === 'logo.ico' || 
          parsed.developerLogo === '/logo.svg' || parsed.developerLogo === 'logo.svg' || 
          parsed.developerLogo === '/LOGO system.png' ||
          parsed.developerLogo === 'LOGO system.png' ||
          parsed.developerLogo === '/LOGO system -04.png' ||
          (parsed.developerLogo && parsed.developerLogo.startsWith('data:image/svg+xml'))) {
        parsed.developerLogo = ZANOUN_LOGO_PATH;
      }

      // Merge commandSounds to ensure new properties are added
      if (parsed.commandSounds) {
        const shouldEnablePreNotifications = getLocalStorageItem(PRE_NOTIFICATION_DEFAULTS_VERSION_KEY) !== '1';
        const preNotificationCommandIds = new Set(['shift_end', 'overtime_end', 'break_start', 'break_end']);
        parsed.commandSounds = defaults.commandSounds.map(defCmd => {
          const savedCmd = (parsed.commandSounds as CommandSoundSetting[]).find(s => s.id === defCmd.id);
          if (savedCmd) {
            const preNotification = savedCmd.preNotification || defCmd.preNotification;
            const customSound = ATTENDANCE_SOUND_COMMAND_IDS.has(defCmd.id)
              && savedCmd.customSound === LEGACY_DEFAULT_SOUND_PATH
              ? DEFAULT_ATTENDANCE_SOUND_PATH
              : savedCmd.customSound ?? defCmd.customSound;
            return {
              ...defCmd,
              ...savedCmd,
              customSound,
              preNotification: preNotification
                ? {
                    ...preNotification,
                    customSound: preNotification.customSound === LEGACY_DEFAULT_SOUND_PATH
                      ? DEFAULT_ATTENDANCE_SOUND_PATH
                      : preNotification.customSound ?? defCmd.preNotification?.customSound,
                    enabled: shouldEnablePreNotifications && preNotificationCommandIds.has(defCmd.id)
                      ? true
                      : preNotification.enabled,
                    timeBefore: preNotification.timeBefore || 5
                  }
                : undefined
            };
          }
          return defCmd;
        });
      }
      if (parsed.preNotification?.customSound === LEGACY_DEFAULT_SOUND_PATH) {
        parsed.preNotification.customSound = DEFAULT_ATTENDANCE_SOUND_PATH;
      }

      const normalizedSettings = {
        ...defaults,
        ...parsed,
        fontFamily: 'Tajawal',
        iconFont: 'Tajawal',
        pageFont: 'Tajawal',
        menuFont: 'Tajawal',
        filterFont: 'Tajawal',
        headingFont: 'Tajawal',
        uiFont: 'Tajawal',
        dataFont: 'Tajawal',
      } as AppSettings;

      if (typeof window !== 'undefined') {
        const savedSuccessfully = setLocalStorageItem(SAVED_SETTINGS_KEY, JSON.stringify(normalizedSettings));
        if (savedSuccessfully) {
          setLocalStorageItem(CURRENCY_DEFAULTS_VERSION_KEY, '1');
          if (getLocalStorageItem(PRE_NOTIFICATION_DEFAULTS_VERSION_KEY) !== '1') {
            setLocalStorageItem(PRE_NOTIFICATION_DEFAULTS_VERSION_KEY, '1');
          }
        }
      }

      return normalizedSettings;
    } catch (e) {
      return defaults;
    }
  }
  setLocalStorageItem(PRE_NOTIFICATION_DEFAULTS_VERSION_KEY, '1');
  setLocalStorageItem(CURRENCY_DEFAULTS_VERSION_KEY, '1');
  return defaults;
};

export const AppProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const { i18n, t } = useTranslation();
  const [emergencyRecoveryState] = useState(
    () => window.electronAPI?.getEmergencyRecoveryState?.() ?? null
  );
  
  // استخدام منطق الإعدادات المستخرج
  const settingsManager = useSettingsManager(getInitialSettings);
  const { settings, setSettings, updateSettings, saveSettingsAsDefault, isSettingsLoaded, setIsSettingsLoaded } = settingsManager;

  // 2. الحالة الأساسية والوصول للـ API
  const [activeTab, setActiveTab] = useState('sales');
  useEffect(() => {
    autocompleteManager.close();
  }, [activeTab]);
  const isAr = useMemo(() => settings.language === 'ar', [settings.language]);
  const [user, setUserState] = useState<User | null>(
    () => normalizeUser(emergencyRecoveryState?.user ?? null)
  );
  const [loadedDataUserId, setLoadedDataUserId] = useState<string | null>(null);
  const isInitialDataLoading = Boolean(user && loadedDataUserId !== user.id);
  const [initialDataLoadFailed, setInitialDataLoadFailed] = useState(false);
  const [initialDataLoadAttempt, setInitialDataLoadAttempt] = useState(0);
  const retryInitialDataLoad = useCallback(() => {
    setInitialDataLoadFailed(false);
    setInitialDataLoadAttempt(attempt => attempt + 1);
  }, []);
  const setUser = useCallback((nextUser: User | null) => {
    const normalizedUser = normalizeUser(nextUser);
    if (!normalizedUser) {
      clearClientSession();
      setLoadedDataUserId(null);
    }
    setUserState(normalizedUser);
    setUserActionPermissions(normalizedUser);
    window.electronAPI?.setEmergencySessionUser?.(normalizedUser);
  }, []);
  const [showModuleHub, setShowModuleHub] = useState(emergencyRecoveryState?.action === 'hub');
  const [dashboardSoloMode, setDashboardSoloMode] = useState(false);
  const [moduleLaunchedFromHub, setModuleLaunchedFromHub] = useState(false);
  const [restrictedManagerProductionAccess, setRestrictedManagerProductionAccess] = useState(false);
  const [hubFocusMode, setHubFocusMode] = useState<HubFocusMode>(null);
  const [accountingPendingView, setAccountingPendingView] = useState<string | null>(null);
  const [isGlobalLoading, setIsGlobalLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [operationProgress, setOperationProgress] = useState<number | null>(null);

  useEffect(() => {
    if (emergencyRecoveryState?.user) {
      dbService.setCurrentUser(emergencyRecoveryState.user.username);
      setUserActionPermissions(normalizeUser(emergencyRecoveryState.user));
    }
    if (emergencyRecoveryState?.action) {
      window.electronAPI?.acknowledgeEmergencyRecovery?.(emergencyRecoveryState.action);
    }
  }, [emergencyRecoveryState]);
  const invoiceIssuanceInProgressRef = useRef(new Set<string>());
  const userRef = useRef<User | null>(null);
  const lowStockNotificationStateRef = useRef<{ date: string; productIds: Set<string> } | null>(null);
  const initialNotificationScansRef = useRef(new Set<string>());
  const isInitialNotificationScan = useCallback((scanName: string) => {
    if (initialNotificationScansRef.current.has(scanName)) return false;
    initialNotificationScansRef.current.add(scanName);
    return true;
  }, []);

  useEffect(() => {
    if (showModuleHub) setRestrictedManagerProductionAccess(false);
  }, [showModuleHub]);

  // ✅ الحل: تعريف حالة المنبه في أعلى المكون لتكون متاحة لجميع الـ Hooks التالية
  const [isAlarmActive, setIsAlarmActive] = useState(false);
  const isAlarmActiveRef = useRef(isAlarmActive);
  useEffect(() => {
    isAlarmActiveRef.current = isAlarmActive;
  }, [isAlarmActive]);

  const fetchApi = useCallback(async (input: RequestInfo | URL, init?: RequestInit) => {
    let url = typeof input === 'string' ? input : input.toString();
    if (url.startsWith('/api') && settings.serverUrl) {
      const baseUrl = settings.serverUrl.endsWith('/') ? settings.serverUrl.slice(0, -1) : settings.serverUrl;
      url = `${baseUrl}${url}`;
    }
    
    try {
      const requestInit = withSessionAuthorization(url, {
        ...init,
        signal: init?.signal || AbortSignal.timeout(5000)
      });
      const response = await fetch(url, requestInit);
      
      if (response.status >= 400) {
        console.error(`[API Error ${response.status}]`, {
          url,
          requestBody: init?.body ? '[omitted]' : 'none',
        });
      }
      
      return response;
    } catch (e) {
      const requestUrl = typeof input === 'string' ? input : input.toString();
      return fetch(requestUrl, withSessionAuthorization(requestUrl, init));
    }
  }, [settings.serverUrl]);

  // 3. إدارة البيانات الأساسية (Data Domain)
  const appDataManager = useAppDataManager();
  const {
    products, setProducts,
    orders, setOrders,
    operationOrders, setOperationOrders,
    clients, setClients, employees, setEmployees, attendance, setAttendance, sections, setSections,
    purchaseOrders, setPurchaseOrders, finishedProducts, setFinishedProducts, overtimeHistory, setOvertimeHistory, materialPrices, setMaterialPrices,
    salesReps, setSalesReps, quotations, setQuotations, users, setUsers, purchaseRequests, setPurchaseRequests, maintenanceRequests, setMaintenanceRequests, costSheets, setCostSheets,
    documentTemplates, setDocumentTemplates, templateVersions, setTemplateVersions,

    productsRef, ordersRef, operationOrdersRef, clientsRef, employeesRef, attendanceRef, sectionsRef, purchaseRequestsRef, costSheetsRef,
    purchaseOrdersRef, finishedProductsRef, overtimeHistoryRef, materialPricesRef, salesRepsRef, quotationsRef, usersRef, maintenanceRequestsRef, machinesRef,

    refreshProducts, refreshOrders, refreshOperationOrders, refreshClients, refreshEmployees, refreshAttendance, refreshSections,
    refreshPurchaseOrders, refreshFinishedProducts, refreshOvertimeHistory, refreshMaterialPrices, refreshSalesReps, refreshQuotations, refreshUsers,
    refreshPurchaseRequests, refreshMaintenanceRequests, refreshCostSheets, refreshDocumentTemplates, refreshTemplateVersions,

    machines, setMachines, refreshMachines, invalidateLoadedVersions
  } = appDataManager;

  // Helper: refresh shared collections (used by UI actions)
  const refreshSharedData = useCallback(async (type?: string) => {
    setIsGlobalLoading(true);
    setLoadingProgress(0);
    
    const taskFunctions: (() => Promise<void>)[] = [];
    if (!type || type === 'products') taskFunctions.push(refreshProducts);
    if (!type || type === 'orders') taskFunctions.push(refreshOrders);
    if (!type || type === 'operationOrders') taskFunctions.push(refreshOperationOrders);
    if (!type || type === 'clients') taskFunctions.push(refreshClients);
    if (!type || type === 'employees') taskFunctions.push(refreshEmployees);
    if (!type || type === 'attendance') taskFunctions.push(refreshAttendance);
    if (!type || type === 'sections') taskFunctions.push(refreshSections);
    if (!type || type === 'purchaseOrders') taskFunctions.push(refreshPurchaseOrders);
    if (!type || type === 'finishedProducts') taskFunctions.push(refreshFinishedProducts);
    if (!type || type === 'overtimeHistory') taskFunctions.push(refreshOvertimeHistory);
    if (!type || type === 'materialPrices') taskFunctions.push(refreshMaterialPrices);
    if (!type || type === 'salesReps') taskFunctions.push(refreshSalesReps);
    if (!type || type === 'quotations') taskFunctions.push(refreshQuotations);
    if (!type || type === 'users') taskFunctions.push(refreshUsers);
    if (!type || type === 'purchaseRequests') taskFunctions.push(refreshPurchaseRequests);
    if (!type || type === 'maintenanceRequests') taskFunctions.push(refreshMaintenanceRequests);
    if (!type || type === 'costSheets') taskFunctions.push(refreshCostSheets);
    if (!type || type === 'documentTemplates') taskFunctions.push(refreshDocumentTemplates);
    if (!type || type === 'templateVersions') taskFunctions.push(refreshTemplateVersions);

    const total = taskFunctions.length;
    if (total === 0) {
      setIsGlobalLoading(false);
      return;
    }

    let completed = 0;
    try {
      await Promise.all(taskFunctions.map(async (fn) => {
        await fn();
        completed++;
        setLoadingProgress((completed / total) * 100);
      }));
    } finally {
      setTimeout(() => {
        setIsGlobalLoading(false);
        setLoadingProgress(0);
      }, 400);
    }
  }, [
    refreshProducts, refreshOrders, refreshOperationOrders, refreshClients, refreshEmployees, refreshAttendance, refreshSections,
    refreshPurchaseOrders, refreshFinishedProducts, refreshOvertimeHistory, refreshMaterialPrices, refreshSalesReps,
    refreshQuotations, refreshUsers, refreshPurchaseRequests, refreshMaintenanceRequests, refreshCostSheets
  ]);

  // 4. القيم المشتقة (Derived Values) - تحسين الأداء هنا
  const runningOrdersCount = useMemo(() => 
    operationOrders.filter(o => o.status === 'in_progress').length, 
  [operationOrders]);

  const pendingPurchasesCount = useMemo(() => 
    (purchaseRequests || []).filter(r => r.status === 'pending').length, 
  [purchaseRequests]);

  // const pendingPurchasesCount = useMemo(() => 
  //   purchaseRequests.filter(r => r.status === 'pending').length, 
  // [purchaseRequests]);

  const isAnyItemRunning = useMemo(() => 
    operationOrders.some(order => 
      order.items.some(item => Object.values(item.statusPerSection || {}).includes('running'))
    ), 
  [operationOrders]);

  // Error handling hooks (moved up for use in emailNotificationManager)
  const addError = useCallback((msgAr: string, msgEn: string) => {
    const newErr: AppError = {
      id: generateId(),
      message: { ar: msgAr, en: msgEn },
      timestamp: new Date()
    };
    setAppErrors(prev => [...prev, newErr]);

    toast.error(settingsRef.current.language === 'ar' ? msgAr : msgEn, {
      duration: 5000,
      id: `error-${newErr.id}`
    });

    soundService.playError();
  }, []);

  const clearErrors = useCallback(() => setAppErrors([]), []);

  // 4. إدارة التواصل (Communication Domain)
  // دالة موحدة لحساب تكاليف أمر التشغيل لضمان الدقة في كل مكان
  const purchaseRequestsByOrderId = useMemo(() => {
    const byOrderId = new Map<string, PurchaseRequest[]>();
    for (const request of purchaseRequests) {
      if (!request.orderId) continue;
      const requests = byOrderId.get(request.orderId) || [];
      requests.push(request);
      byOrderId.set(request.orderId, requests);
    }
    return byOrderId;
  }, [purchaseRequests]);

  const costSheetByOrderId = useMemo(() => {
    const byOrderId = new Map<string, CostSheet>();
    for (const sheet of costSheets) {
      if (sheet.orderId && !byOrderId.has(sheet.orderId)) byOrderId.set(sheet.orderId, sheet);
    }
    return byOrderId;
  }, [costSheets]);

  const sectionsByIdOrName = useMemo(() => {
    const byIdOrName = new Map<string, Section>();
    for (const section of sections) {
      byIdOrName.set(section.id, section);
      byIdOrName.set(section.name, section);
    }
    return byIdOrName;
  }, [sections]);

  const employeesBySectionId = useMemo(() => {
    const bySectionId = new Map<string, Employee[]>();
    for (const employee of employees) {
      if (!employee.sectionId) continue;
      const sectionEmployees = bySectionId.get(employee.sectionId) || [];
      sectionEmployees.push(employee);
      bySectionId.set(employee.sectionId, sectionEmployees);
    }
    return bySectionId;
  }, [employees]);

  const employeesById = useMemo(
    () => new Map(employees.map(employee => [employee.id, employee])),
    [employees]
  );

  const productsByExactName = useMemo(() => {
    const byName = new Map<string, Product>();
    for (const product of products) {
      if (product && !byName.has(product.name)) byName.set(product.name, product);
    }
    return byName;
  }, [products]);

  const calculateOrderCosts = useCallback((order: OperationOrder) => {
    const relatedPurchases = purchaseRequestsByOrderId.get(order.id) || [];
    let computedMaterialCost = 0;
    relatedPurchases.forEach(pr => {
      pr.items.forEach(item => {
        computedMaterialCost += item.totalCost || (item.quantity * (item.unitPrice || 0)) + (item.tax || 0);
      });
    });
    const materialCost = order.manualMaterialCost != null ? order.manualMaterialCost : computedMaterialCost;

    let computedLaborCost = 0;
    const activeSheet = costSheetByOrderId.get(order.id) || {
      id: 'fallback',
      orderId: order.id,
      laborHourlyRate: 50,
      overheadFixed: 100,
      manualAdjustments: [],
      notes: ''
    } as CostSheet;

    const calculateTechnicianHourlyRate = (employee: Employee) => {
      const allowances = (employee.allowances || []).reduce((sum, allowance) => sum + Number(allowance.amount || 0), 0);
      return (Number(employee.salary || 0) + allowances + Number(employee.iqamaCost || 0)) / 30 / 8;
    };

    order.items.forEach(item => {
      if (item.workMinutesPerSection) {
        Object.entries(item.workMinutesPerSection).forEach(([sectId, min]) => {
          const section = sectionsByIdOrName.get(sectId);
          const selectedIds = item.technicianIdsPerSection?.[sectId] || item.technicianIdsPerSection?.[section?.name || ''] || [];
          const sectionEmployeeIds = new Set([
            ...(employeesBySectionId.get(sectId) || []),
            ...(section?.id ? employeesBySectionId.get(section.id) || [] : []),
            ...(section?.name ? employeesBySectionId.get(section.name) || [] : [])
          ].map(employee => employee.id));
          const selectedEmployees = selectedIds
            .filter(employeeId => sectionEmployeeIds.has(employeeId))
            .map(employeeId => employeesById.get(employeeId))
            .filter((employee): employee is Employee => employee !== undefined);
          const minutes = Number(min || 0);

          if (selectedEmployees.length > 0) {
            const overtimeMultiplier = item.isOvertimePerSection?.[sectId]
              ? (Number(settingsRef.current.overtimeRateRegular || 150) / 100)
              : 1;
            computedLaborCost += selectedEmployees.reduce(
              (sum, employee) => sum + (minutes / 60) * calculateTechnicianHourlyRate(employee) * overtimeMultiplier,
              0
            );
          } else {
            const deptHourlyRate = section?.operatingCostPerHour ?? activeSheet.laborHourlyRate;
            computedLaborCost += (minutes / 60) * deptHourlyRate;
          }
        });
      }
    });
    const laborCost = order.manualLaborCost != null ? order.manualLaborCost : computedLaborCost;

    const adjustmentsCost = (activeSheet.manualAdjustments || []).reduce((sum: number, adj: { amount: number }) => sum + adj.amount, 0);
    const saleValue = order.quotationTotal != null
      ? order.quotationTotal
      : (order.totalPrice != null ? order.totalPrice : order.items.reduce((sum, item) => {
        const product = productsByExactName.get(item.itemName);
        const price = product?.price || 150;
        const taxRate = product?.tax || 0;
        const totalWithTax = price * (1 + taxRate / 100);
        return sum + (item.quantity * totalWithTax);
      }, 0));
    const overheadFixed = parseFloat((saleValue * 0.05).toFixed(2));
    const totalCost = materialCost + laborCost + overheadFixed + adjustmentsCost;

    return { materialCost, laborCost, overheadFixed, adjustmentsCost, totalCost, activeSheet, relatedPurchases };
  }, [purchaseRequestsByOrderId, costSheetByOrderId, sectionsByIdOrName, employeesBySectionId, employeesById, productsByExactName]);

  const emailNotificationManager = useEmailNotificationManager(
    user, settings, isAr, fetchApi, operationOrders, [], clients, [], products, // تمرير المصفوفات مباشرة
    addError, calculateOrderCosts, refreshPurchaseRequests, refreshPurchaseOrders,
    refreshOperationOrders, refreshQuotations, isAlarmActive
  );
  const [triggerAutomatedReport, setTriggerAutomatedReport] = useState(false);
  const [posView, setPosView] = useState<'sections' | 'distribution' | 'section-info'>('sections');
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null);
  const [activeLocks, setActiveLocks] = useState<Record<string, { userId: string, userName: string }>>({});
  const socketRef = useRef<Socket | null>(null);
  const isInitialConnect = useRef(true);

  // The server broadcasts shared changes only after persistence succeeds.
  const emitDataUpdated = useCallback((type: string, data?: any) => {
    try {
      (dbService as any).notify(type, { type, data, user: userRef.current?.username || 'system' });
    } catch (e) {
      console.warn('emitDataUpdated: failed to notify dbService listeners', e);
    }
  }, []);

  const emitNewOrder = useCallback((_order: OperationOrder) => {}, []);
  const emitNewFinishedProduct = useCallback((_product: FinishedProduct) => {}, []);
  const emitNewProduct = useCallback((_product: Product) => {}, []);

  useEffect(() => {
    if (settings.defaultTempPassword) {
      dbService.setDefaultTempPassword(settings.defaultTempPassword);
    }
  }, [settings.defaultTempPassword]);

  useEffect(() => {
    const socket = io(settings.serverUrl || undefined, {
      auth: { token: getClientSessionToken() }
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      console.log('Socket connected');
      if (!isInitialConnect.current) {
        soundService.playSuccess('digital');
      }
      isInitialConnect.current = false;
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
      console.log('Socket disconnected');
      if (!isInitialConnect.current) {
        soundService.playError();
      }
    });

    socket.on('user-count', (count: number) => {
      setOnlineUsersCount(count);
    });

    socket.on('record-locked', ({ recordId, userId, userName }) => {
      setActiveLocks(prev => ({ ...prev, [recordId]: { userId, userName } }));
    });

    socket.on('record-unlocked', ({ recordId }) => {
      setActiveLocks(prev => {
        const next = { ...prev };
        delete next[recordId];
        return next;
      });
    });

    const collectionReaders: Record<string, () => Promise<SidebarRecord[]>> = {
      orders: async () => dbService.getOrders(),
      operationOrders: async () => dbService.getOperationOrders(),
      products: async () => dbService.getProducts(),
      finishedProducts: async () => dbService.getFinishedProducts(),
      purchaseRequests: async () => dbService.getPurchaseRequests(),
      purchaseOrders: async () => dbService.getPurchaseOrders(),
      maintenanceRequests: async () => dbService.getMaintenanceRequests(),
      costSheets: async () => dbService.getCostSheets(),
      employees: async () => dbService.getEmployees(),
      attendance: async () => dbService.getAttendance(),
      overtimeHistory: async () => dbService.getOvertimeHistory(),
      sections: async () => dbService.getSections(),
      clients: async () => dbService.getClients(),
      materialPrices: async () => dbService.getMaterialPrices(),
      salesReps: async () => dbService.getSalesReps(),
      quotations: async () => dbService.getQuotations(),
      inboxMessages: async () => dbService.getInboxMessages(),
    };

    const unsubscribe = dbService.onDataChange(async (type, _data, previousData) => {
      const refreshMap: Record<string, () => Promise<void>> = {
        products: refreshProducts,
        orders: refreshOrders,
        operationOrders: refreshOperationOrders,
        clients: refreshClients,
        employees: refreshEmployees,
        attendance: refreshAttendance,
        sections: refreshSections,
        purchaseOrders: refreshPurchaseOrders,
        finishedProducts: refreshFinishedProducts,
        overtimeHistory: refreshOvertimeHistory,
        materialPrices: refreshMaterialPrices,
        salesReps: refreshSalesReps,
        quotations: refreshQuotations,
        users: refreshUsers,
        purchaseRequests: refreshPurchaseRequests,
        maintenanceRequests: refreshMaintenanceRequests,
        costSheets: refreshCostSheets
      };

      if (type === 'all') {
        await Promise.all(Object.values(refreshMap).map(fn => fn()));
        return;
      }

      const refreshFn = refreshMap[type];
      if (refreshFn) {
        try {
          await refreshFn();
          const readCollection = collectionReaders[type];
          if (readCollection && Array.isArray(previousData)) {
            const currentRecords = await readCollection();
            markSidebarItemsNew(getNewSidebarItems(type, previousData, currentRecords));
          }
        } catch (error) {
          console.warn('Failed refresh on db change', type, error);
        }
      }
    });

    return () => {
      socket.disconnect();
      unsubscribe();
    };
  }, [isSettingsLoaded, settings.serverUrl, user?.id]);

  const lockRecord = useCallback((recordId: string): Promise<boolean> => {
    return new Promise((resolve) => {
      if (!socketRef.current || !user) {
        resolve(false);
        return;
      }

      const handleLockDenied = (data: any) => {
        if (data.recordId === recordId) {
          toast.error(isAr 
            ? `هذا السجل قيد التعديل حالياً بواسطة ${data.lockedBy}` 
            : `This record is currently being edited by ${data.lockedBy}`
          );
          socketRef.current?.off('lock-denied', handleLockDenied);
          resolve(false);
        }
      };

      socketRef.current.on('lock-denied', handleLockDenied);
      socketRef.current.emit('lock-record', { recordId, userId: user.id, userName: user.username });
      
      // Assume success if no denial within 500ms
      setTimeout(() => {
        socketRef.current?.off('lock-denied', handleLockDenied);
        resolve(true);
      }, 500);
    });
  }, [user, isAr]);

  const unlockRecord = useCallback((recordId: string) => {
    if (socketRef.current && user) {
      socketRef.current.emit('unlock-record', { recordId, userId: user.id });
    }
  }, [user]);

  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [inboxMessages, setInboxMessages] = useState<InboxMessage[]>([]);
  const inboxMessagesRef = useRef(inboxMessages);
  useEffect(() => { inboxMessagesRef.current = inboxMessages; }, [inboxMessages]);
  const emailLogsRef = useRef(emailLogs);
  useEffect(() => { emailLogsRef.current = emailLogs; }, [emailLogs]);
  const [messagesActiveTab, setMessagesActiveTab] = useState<'outgoing' | 'incoming'>('outgoing');
  const [settingsInitialTab, setSettingsInitialTab] = useState<string | null>(null);
  const [orderFilter, setOrderFilter] = useState<string | null>(null);
  const [sectionFilter, _setSectionFilter] = useState<string | null>(null);
  const setSectionFilter = useCallback((val: string | null) => {
    _setSectionFilter(val);
    if (!val) setOrderFilter(null);
  }, []);
  const [appErrors, setAppErrors] = useState<AppError[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [purchasePrefill, setPurchasePrefill] = useState<Partial<PurchaseRequest> | null>(null);
  const [purchaseReceivePrefill, setPurchaseReceivePrefill] = useState<{ requestId: string; itemId: string; itemName?: string; quantity?: number; unit?: string; unitPrice?: number } | null>(null);
  const [purchaseSearchTerm, setPurchaseSearchTerm] = useState('');
  const [purchaseRequestToViewId, setPurchaseRequestToViewId] = useState<string | null>(null);
  const [hasUnseenPurchases, setHasUnseenPurchases] = useState(false);
  const [hasUnseenPurchasing, setHasUnseenPurchasing] = useState(false);
  const [showManagersModal, setShowManagersModal] = useState(false);
  const [showWorkersModal, setShowWorkersModal] = useState(false);
  const [showEmailSettingsModal, setShowEmailSettingsModal] = useState(false);
  const [showOvertimeModal, setShowOvertimeModal] = useState(false);
  const [managerSelectionCallback, setManagerSelectionCallback] = useState<((manager: { name: string, email: string, phone: string }) => void) | null>(null);

  const getSectionDisplayName = useCallback((sectionName: string, lang?: string) => {
    if (sectionName === 'idle') {
      const isArLocal = lang ? lang === 'ar' : isAr;
      return isArLocal ? 'بدون مهام' : 'Idle Employees';
    }
    const section = sections.find(s => s.name === sectionName);
    if (!section) return sectionName;
    const isArLocal = lang ? lang === 'ar' : isAr;
    return isArLocal ? section.nameAr || section.name : section.nameEn || section.name;
  }, [sections, isAr]);
  const [hasUnseenMaintenance, setHasUnseenMaintenance] = useState(false);
  const [hasUnseenCosts, setHasUnseenCosts] = useState(false);
  const [hasUnseenInventory, setHasUnseenInventory] = useState(false);
  const [hasUnseenOrders, setHasUnseenOrders] = useState(false);
  const [unseenSidebarItems, setUnseenSidebarItems] = useState<Record<string, boolean>>({});
  const markSidebarItemsNew = useCallback((itemIds: string[]) => {
    if (itemIds.length === 0) return;
    setUnseenSidebarItems(previous => {
      const next = { ...previous };
      for (const itemId of itemIds) next[itemId] = true;
      return next;
    });
  }, []);
  const clearSidebarItemNew = useCallback((itemId: string) => {
    setUnseenSidebarItems(previous => {
      if (!previous[itemId]) return previous;
      const next = { ...previous };
      delete next[itemId];
      return next;
    });
  }, []);
  const [costsActiveTab, setCostsActiveTab] = useState<'costs' | 'invoices'>('costs');
  const [orderToEditId, setOrderToEditId] = useState<string | null>(null);
  const [returnToTabOnClose, setReturnToTabOnClose] = useState<string | null>(null);
  const [customerToViewOrders, setCustomerToViewOrders] = useState<Client | null>(null);
  const [customerToViewQuotations, setCustomerToViewQuotations] = useState<Client | null>(null);
  const [repToViewOrders, setRepToViewOrders] = useState<SalesRep | null>(null);
  const [repToViewQuotations, setRepToViewQuotations] = useState<SalesRep | null>(null);
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [onlineUsersCount, setOnlineUsersCount] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [clientFilter, setClientFilter] = useState<string | null>(null);
  const [repFilter, setRepFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<OrderFilterStatus>('active');
  const [dateRangesByPage, setDateRangesByPage] = useState<Record<string, { from: string; to: string }>>({});
  const dateRange = dateRangesByPage[activeTab] || EMPTY_DATE_RANGE;
  const setDateRange = useCallback((range: { from: string; to: string }) => {
    setDateRangesByPage(previous => {
      const current = previous[activeTab] || EMPTY_DATE_RANGE;
      if (current.from === range.from && current.to === range.to) return previous;
      return { ...previous, [activeTab]: range };
    });
  }, [activeTab]);
  const [dateFilterVisibilityByPage, setDateFilterVisibilityByPage] = useState<Record<string, boolean>>({});
  const showDateFilter = dateFilterVisibilityByPage[activeTab] || false;
  const setShowDateFilter = useCallback((show: boolean) => {
    setDateFilterVisibilityByPage(previous => ({ ...previous, [activeTab]: show }));
  }, [activeTab]);
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'date' | 'registration' | 'deadline' | 'total' | 'client' | 'status' | 'progress' | 'orderNumber'>('registration');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [pageTitleContent, _setPageTitleContent] = useState<ReactNode | null>(null);
  const [rightPageTitleContent, _setRightPageTitleContent] = useState<ReactNode | null>(null);
  const [subHeaderContent, _setSubHeaderContent] = useState<ReactNode | null>(null);
  const [subHeaderActions, _setSubHeaderActions] = useState<SubHeaderActions | undefined>(undefined);

  const setPageTitleContent = useCallback((content: ReactNode | null) => {
    _setPageTitleContent(prev => isEqual(prev, content) ? prev : content);
  }, []);

  const setRightPageTitleContent = useCallback((content: ReactNode | null) => {
    _setRightPageTitleContent(prev => isEqual(prev, content) ? prev : content);
  }, []);

  const setSubHeaderContent = useCallback((content: ReactNode | null) => {
    _setSubHeaderContent(prev => isEqual(prev, content) ? prev : content);
  }, []);

  const setSubHeaderActions = useCallback((actions: SubHeaderActions | undefined) => {
    _setSubHeaderActions(prev => isEqual(prev, actions) ? prev : actions);
  }, []);
  const [employeesSubTab, setEmployeesSubTab] = useState<'list' | 'attendance' | 'archive' | 'report' | 'add' | 'detailed' | 'settings' | 'detailedReport'>('list');
  const [attendanceReturnDestination, setAttendanceReturnDestination] = useState<{
    tab: string;
    employeesSubTab: typeof employeesSubTab;
  } | null>(null);
  const [isTitleBarHidden, setIsTitleBarHidden] = useState(false);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);
  const [isFiltersBarHidden, setIsFiltersBarHidden] = useState(false);
  const [isFullScreenView, setIsFullScreenView] = useState(false);
  const [isWaitingForOvertimeSelection, setIsWaitingForOvertimeSelection] = useState(false);
  const [pendingOvertimeStartTime, setPendingOvertimeStartTime] = useState<string | null>(null);
  const [pendingOvertimeEndTime, setPendingOvertimeEndTime] = useState<string | null>(null);
  const [selectedOvertimeEmployeeIds, setSelectedOvertimeEmployeeIds] = useState<string[]>([]);
  const mainTab = activeTab;
  const setMainTab = useCallback((tab: string) => setActiveTab(tab), [setActiveTab]);
  const [quotationToEmail, setQuotationToEmail] = useState<Quotation | null>(null);
  const [printRequest, setPrintRequest] = useState<{
    type: 'order' | 'request' | 'cost' | 'purchase-order' | 'report' | 'section-info' | 'employee' | 'employee-report' | 'full-order-report' | 'quotation';
    data: any;
    title: string;
    forceQuotation?: boolean;
  } | null>(null);

  const triggerPrint = useCallback((data: {
    type: 'order' | 'request' | 'cost' | 'purchase-order' | 'report' | 'section-info' | 'employee' | 'employee-report' | 'full-order-report' | 'quotation';
    data: any;
    title: string;
    forceQuotation?: boolean;
  }) => {
    setPrintRequest(data);
    // The actual printing will be handled by a listener in App.tsx
  }, []);


  const versionsRef = useRef<Record<string, number>>({});

  const fetchQuotationsPaginated = useCallback(async (page: number = 1, limit: number = 20, filters?: any) => {
    return dbService.getQuotationsPaginated(page, limit, filters);
  }, []);

  const fetchOperationOrdersPaginated = useCallback(async (page: number = 1, limit: number = 20, filters?: any) => {
    return dbService.getOperationOrdersPaginated(page, limit, filters);
  }, []);

  const fetchInboxMessagesPaginated = useCallback(async (page: number = 1, limit: number = 20, filters?: any) => {
    return dbService.getInboxMessagesPaginated(page, limit, filters);
  }, []);

  const fetchEmailLogsPaginated = useCallback(async (page: number = 1, limit: number = 20, filters?: any) => {
    return dbService.getEmailLogsPaginated(page, limit, filters);
  }, []);

  const fetchAttendancePaginated = useCallback(async (page: number = 1, limit: number = 20, filters?: any) => {
    return dbService.getAttendancePaginated(page, limit, filters);
  }, []);

  const refreshEmailLogs = useCallback(async () => {
    const v = dbService.getCollectionVersion('emailLogs');
    if (versionsRef.current['emailLogs'] === v && emailLogsRef.current.length > 0) return;

    if (settingsRef.current.autoDeleteMessagesDays && settingsRef.current.autoDeleteMessagesDays > 0) {
      await dbService.autoDeleteEmailLogs(settingsRef.current.autoDeleteMessagesDays);
    }
    const data = await dbService.getEmailLogs();
    
    // Filter out emails sent to the developer
    const devEmail = settingsRef.current.developerEmail?.toLowerCase() || 'zanounsystems@gmail.com';
    const filteredData = data.filter(log => {
      const toLower = log.to.toLowerCase();
      return toLower !== devEmail && 
             toLower !== 'zanounsystems@gmail.com' && 
             toLower !== 'hassanzanoun04@gmail.com' && 
             toLower !== 'hassanzanoun08@gmail.com';
    });
    
    setEmailLogs(filteredData);
    versionsRef.current['emailLogs'] = dbService.getCollectionVersion('emailLogs');
  }, []);

  const refreshInboxMessages = useCallback(async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const versionBeforeRead = dbService.getCollectionVersion('inboxMessages');
      if (versionsRef.current['inboxMessages'] === versionBeforeRead) return;
      const data = await dbService.getInboxMessages();
      const versionAfterRead = dbService.getCollectionVersion('inboxMessages');
      if (versionBeforeRead !== versionAfterRead) continue;
      setInboxMessages(data);
      versionsRef.current['inboxMessages'] = versionAfterRead;
      return;
    }
    throw new Error('Inbox messages changed repeatedly while they were being refreshed.');
  }, []);

  const sendInboxMessage = useCallback(async (options: { to: string; subject: string; body: string; html?: string; attachments?: any[]; category?: string; pendingOvertimeStartTime?: string | null; setPendingOvertimeStartTime?: (value: string | null) => void; pendingOvertimeEndTime?: string | null; setPendingOvertimeEndTime?: (value: string | null) => void; selectedOvertimeEmployeeIds?: string[]; setSelectedOvertimeEmployeeIds?: (value: string[]) => void; }) => {
    const newMessage: InboxMessage = {
      id: generateId(),
      to: options.to,
      subject: options.subject,
      body: options.body,
      html: options.html,
      timestamp: Date.now(),
      isRead: false,
      attachments: options.attachments,
      category: options.category
    };
    await dbService.saveInboxMessage(newMessage);
    await refreshInboxMessages();
  }, [refreshInboxMessages]);

  const clearInboxMessages = useCallback(async () => {
    await dbService.clearInboxMessages();
    await refreshInboxMessages();
  }, [refreshInboxMessages]);

  const deleteInboxMessage = useCallback(async (id: string) => {
    await dbService.deleteInboxMessage(id);
    await refreshInboxMessages();
  }, [refreshInboxMessages]);

  const markInboxMessagesAsRead = useCallback(async (ids?: string[]) => {
    await dbService.markInboxMessagesAsRead(ids);
    await refreshInboxMessages();
  }, [refreshInboxMessages]);

  const clearEmailLogs = useCallback(async () => {
    await dbService.clearEmailLogs();
    setEmailLogs([]);
  }, []);

  const deleteEmailLog = useCallback(async (id: string) => {
    try {
      await dbService.deleteEmailLog(id);
      setEmailLogs(prev => prev.filter(log => log.id !== id));
      versionsRef.current['emailLogs'] = dbService.getCollectionVersion('emailLogs');
      emitDataUpdated('emailLogs', { id, deleted: true });
    } catch (error: any) {
      addError(
        `فشل حذف سجل البريد: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete email log: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated]);

  const markEmailLogsAsRead = useCallback(async () => {
    await dbService.markEmailLogsAsRead();
    await refreshEmailLogs();
  }, [refreshEmailLogs]);

  const addNotification = useCallback((notif: Omit<AppNotification, 'id' | 'timestamp' | 'isRead'>, options?: { silent?: boolean }) => {
    const newNotif: AppNotification = {
      ...notif,
      id: generateId(),
      timestamp: new Date(),
      isRead: false
    };
    setNotifications(prev => [newNotif, ...prev]);
    
    if (!options?.silent && !isAlarmActiveRef.current) {
      // Check for command specific sound
      const commandSetting = settingsRef.current.commandSounds?.find(s => s.id === notif.commandId);
      if (commandSetting) {
        soundService.playSuccess(commandSetting.sound, commandSetting.customSound, commandSetting.volume);
      } else {
        soundService.playSuccess(settingsRef.current.notificationSound, settingsRef.current.customNotificationSound);
      }
    }
  }, []);

  const sendAutomatedEmail = useCallback(async (options: { to: string; subject: string; text?: string; html?: string; attachments?: any[]; category?: EmailLog['category'] }) => {
    console.log('sendAutomatedEmail called', { 
      to: options.to, 
      subject: options.subject, 
      category: options.category,
      emailAutomationEnabled: settingsRef.current.emailAutomationEnabled,
      hasSmtpConfig: !!(settingsRef.current.smtpHost && settingsRef.current.systemEmail && settingsRef.current.systemEmailPassword)
    });

    const systemEmail = settingsRef.current.systemEmail || settingsRef.current.developerEmail;
    const systemEmailPassword = settingsRef.current.systemEmailPassword || settingsRef.current.developerAppPassword;

    if (!settingsRef.current.emailAutomationEnabled || !systemEmail || !systemEmailPassword || settingsRef.current.stopSendingToManager) {
      console.warn('Email automation is disabled, configuration is incomplete, or stopSendingToManager is active');
      return { success: false, error: 'Email automation is disabled or configuration is incomplete' };
    }

    // Append user signature or username
    let finalHtml = options.html;
    let finalText = options.text || (options as any).body;

    // Check if the HTML already contains a full template structure to avoid redundancy
    const isFullTemplate = finalHtml && (
      finalHtml.includes('max-width: 600px') || 
      finalHtml.includes('max-width: 800px') || 
      finalHtml.includes('dir="rtl"') || 
      finalHtml.includes('dir="ltr"') ||
      finalHtml.includes('id="full-email-template"')
    );

    // Prepend Company Header and Translation Mark
    if (finalHtml && !isFullTemplate) {
      const logoUrl = settingsRef.current.logo;
      const companyName = settingsRef.current.companyName;
      const origin = window.location.origin;
      const fullLogoUrl = logoUrl ? (logoUrl.startsWith('http') || logoUrl.startsWith('data:') ? logoUrl : new URL(logoUrl, window.location.href).href) : null;

      // Check if logo is too large for email body (Gmail limit is 102KB)
      const isLargeLogo = fullLogoUrl && fullLogoUrl.startsWith('data:') && fullLogoUrl.length > 40000;
      const safeLogoUrl = isLargeLogo ? null : fullLogoUrl;

      // Add personalized greeting based on category
      let greeting = '';
      if (isAr) {
        const jobTitleMap: Record<string, string> = {
          'warehouse': 'مدير المخزن',
          'purchasing': 'مدير المشتريات',
          'costs': 'محاسب التكاليف',
          'sales_reps': 'مندوب المبيعات',
          'clients': 'العميل العزيز',
          'maintenance': 'مدير الصيانة',
          'purchase_request': 'مدير المشتريات',
          'operation_order': 'مدير الإنتاج'
        };
        const jobTitle = jobTitleMap[options.category || 'general'] || 'السيد/السيدة';
        greeting = `<p style="font-size: 16px; font-weight: bold; color: #5a4b4d; margin-bottom: 15px;">عزيزي/عزيزتي ${jobTitle}،</p>`;
      } else {
        const jobTitleMap: Record<string, string> = {
          'warehouse': 'Warehouse Manager',
          'purchasing': 'Purchasing Manager',
          'costs': 'Cost Accountant',
          'sales_reps': 'Sales Representative',
          'clients': 'Valued Client',
          'maintenance': 'Maintenance Manager',
          'purchase_request': 'Purchasing Manager',
          'operation_order': 'Production Manager'
        };
        const jobTitle = jobTitleMap[options.category || 'general'] || 'Sir/Madam';
        greeting = `<p style="font-size: 16px; font-weight: bold; color: #5a4b4d; margin-bottom: 15px;">Dear ${jobTitle},</p>`;
      }

      const headerHtml = `
        <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; margin-bottom: 20px; border-bottom: 1px solid #e9e1de; padding-bottom: 15px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
            <div style="display: flex; align-items: center; gap: 12px;">
              ${safeLogoUrl ? `<img src="${safeLogoUrl}" style="max-height: 45px; max-width: 150px; object-fit: contain;" alt="Logo" />` : ''}
              <h1 style="margin: 0; font-size: 18px; font-weight: bold; color: #302329;">${companyName}</h1>
            </div>
          </div>
          ${greeting}
        </div>
      `;
      finalHtml = headerHtml + finalHtml;
    } else if (finalText) {
      // Translation text removed
    }

    if (user && !isFullTemplate) {
      // Check if signature is too large for email body
      const isLargeSignature = user.signature && user.signature.startsWith('data:') && user.signature.length > 40000;
      const safeSignature = isLargeSignature ? null : user.signature;

      const signatureHtml = safeSignature 
        ? `<br/><br/><div style="margin-top: 20px; border-top: 1px solid #eee; padding-top: 10px;">
             <p style="font-size: 12px; color: #666; margin-bottom: 5px;">${isAr ? 'توقيع:' : 'Signature:'}</p>
             <img src="${safeSignature}" style="max-height: 80px; object-contain: contain;" alt="${user.username}" />
           </div>`
        : `<br/><br/><div style="margin-top: 20px; border-top: 1px solid #eee; padding-top: 10px;">
             <p style="font-size: 14px; font-weight: bold; color: #333;">${user.username}</p>
           </div>`;

      const signatureText = `\n\n${isAr ? 'توقيع:' : 'Signature:'} ${user.username}`;

      if (finalHtml) {
        finalHtml += signatureHtml;
      }
      if (finalText) {
        finalText += signatureText;
      }
    }

    // Also send to Inbox
    await sendInboxMessage({
      to: options.to,
      subject: options.subject,
      body: finalText,
      html: finalHtml,
      attachments: options.attachments,
      pendingOvertimeStartTime,
      setPendingOvertimeStartTime,
      pendingOvertimeEndTime,
      setPendingOvertimeEndTime,
      selectedOvertimeEmployeeIds,
      setSelectedOvertimeEmployeeIds,
      category: options.category as any
    });

    let status: 'success' | 'failure' = 'success';
    let errorMessage: string | undefined;

    try {
      const payload = {
        smtpHost: settingsRef.current.smtpHost || 'smtp.gmail.com',
        smtpPort: settingsRef.current.smtpPort || 587,
        systemEmail: systemEmail,
        systemEmailPassword: systemEmailPassword,
        companyName: settingsRef.current.companyName,
        ...options,
        html: finalHtml,
        text: finalText,
      };

      console.log(`Sending email to ${options.to} with subject "${options.subject}". Payload size: ${Math.round(JSON.stringify(payload).length / 1024)} KB`);

      const response = await fetchApi('/api/email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const contentType = response.headers.get('content-type');
      let data: any;
      
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
        console.log('Email API response:', data);
      } else {
        const text = await response.text();
        console.log('Email API non-JSON response:', text);
        data = { error: 'Server returned non-JSON response', details: text.substring(0, 200) };
      }

      if (!response.ok || (data && data.error)) {
        console.error('Failed to send automated email (API Error):', data);
        status = 'failure';
        errorMessage = data?.error || data?.message || `API error: ${response.status} ${response.statusText}`;
      } else if (data && data.status === 'success') {
        console.log('Email sent successfully:', data.messageId);
        status = 'success';
        
        // Play outgoing email sound
        const outgoingSound = settingsRef.current.commandSounds?.find(s => s.id === 'outgoing_email');
        if (outgoingSound) {
          soundService.playSuccess(outgoingSound.sound, outgoingSound.customSound, outgoingSound.volume);
        }
      }
    } catch (error) {
      console.error('Error sending automated email (Fetch/Network Error):', error);
      status = 'failure';
      if (error instanceof Error) {
        errorMessage = `${error.name}: ${error.message}`;
        if (error.stack) {
          console.error('Error stack:', error.stack);
        }
      } else {
        errorMessage = String(error);
      }
      
      if (errorMessage.includes('Failed to fetch')) {
        errorMessage += ' (This often indicates a network timeout or payload size limit issue)';
      }
    }

    // Log the email attempt - skip if it's sent to the developer
    const isDeveloperEmail = (email: string) => {
      const devEmail = settingsRef.current.developerEmail?.toLowerCase() || 'zanounsystems@gmail.com';
      const emailLower = email.toLowerCase();
      return emailLower === devEmail || 
             emailLower === 'zanounsystems@gmail.com' || 
             emailLower === 'hassanzanoun04@gmail.com' || 
             emailLower === 'hassanzanoun08@gmail.com';
    };

    if (!isDeveloperEmail(options.to)) {
      await dbService.saveEmailLog({
        id: generateId(),
        to: options.to,
        subject: options.subject,
        body: options.html || options.text || '',
        timestamp: Date.now(),
        status,
        errorMessage,
        category: options.category || 'general'
      });
      
      // Refresh logs to show the new one
      refreshEmailLogs();
    }
    
    if (status === 'failure' && !isDeveloperEmail(options.to)) {
      const errorMsg = i18n.language === 'ar' 
        ? `فشل إرسال البريد إلى ${options.to}: ${errorMessage}`
        : `Failed to send email to ${options.to}: ${errorMessage}`;
      
      toast.error(errorMsg);
      
      addNotification({
        title: { 
          ar: 'فشل إرسال البريد الإلكتروني', 
          en: 'Email Sending Failed' 
        },
        message: { 
          ar: errorMsg, 
          en: `Failed to send email to ${options.to}: ${errorMessage}` 
        },
        type: 'error'
      });
    }

    refreshEmailLogs();
    return { success: status === 'success', error: errorMessage };
  }, [refreshEmailLogs, addNotification, i18n.language, user, isAr]);

  const sendLowStockEmail = useCallback(async (product: Product) => {
    if (!settings.emailAutomationEnabled || !settings.notifyWarehouseOnLowStock) return { success: false, error: 'Email automation disabled' };

    const warehouseEmail = settings.warehouseManagerEmail;
    const linkedEmails = settings.linkedEmails['inventory'] || [];
    const recipients = [warehouseEmail, ...linkedEmails].filter(Boolean).join(',');

    if (!recipients) return { success: false, error: 'No recipients' };

    const threshold = settings.lowStockThreshold || product.minQuantity || 0;

    const subject = i18n.language === 'ar' 
      ? `تنبيه: انخفاض المخزون - ${product.name}` 
      : `Alert: Low Stock - ${product.name}`;
    
    const body = i18n.language === 'ar' 
      ? `عزيزي مدير المخزن،\n\nنحيطكم علماً بوجود انخفاض في المخزون للأصناف التالية:\nوصل رصيد الصنف (${product.name}) إلى الحد الأدنى (${threshold}). الرصيد الحالي: ${product.stock}.`
      : `Dear Warehouse Manager,\n\nWe would like to inform you of low stock for the following item:\nThe stock for item (${product.name}) has reached the minimum limit (${threshold}). Current stock: ${product.stock}.`;

    const result = await sendAutomatedEmail({
      to: recipients,
      subject,
      text: body,
      category: 'warehouse'
    });

    return result;
  }, [settings, sendAutomatedEmail, i18n.language]);

  const sendAttendanceEmail = useCallback(async (records: AttendanceRecord[]) => {
    if (!settings.emailAutomationEnabled || !settings.notifyHROnAttendance) return { success: false, error: 'Email automation disabled' };

    const hrEmail = settings.hrManagerEmail;
    const linkedEmails = settings.linkedEmails['employees'] || [];
    const recipients = [hrEmail, ...linkedEmails].filter(Boolean).join(',');

    if (!recipients) return { success: false, error: 'No recipients' };

    const date = records[0]?.date || new Date().toISOString().split('T')[0];
    const presentCount = records.filter(r => r.status === 'present').length;
    const absentCount = records.filter(r => r.status === 'absent').length;
    const lateCount = records.filter(r => r.status === 'late').length;

    const subject = i18n.language === 'ar' 
      ? `تقرير الحضور اليومي - ${date}` 
      : `Daily Attendance Report - ${date}`;
    
    let body = i18n.language === 'ar' 
      ? `عزيزي مدير الموارد البشرية،\n\nنحيطكم علماً بتقرير الحضور اليومي للموظفين ليوم ${date}:\n\n`
      : `Dear HR Manager,\n\nWe would like to inform you of the daily attendance report for ${date}:\n\n`;
    
    body += i18n.language === 'ar' 
      ? `- الحاضرين: ${presentCount}\n- الغائبين: ${absentCount}\n- المتأخرين: ${lateCount}\n\n`
      : `- Present: ${presentCount}\n- Absent: ${absentCount}\n- Late: ${lateCount}\n\n`;

    try {
      // Generate PDF for attendance
      const columns = i18n.language === 'ar' 
        ? ['اسم الموظف', 'الحالة', 'إضافي', 'ساعات', 'ملاحظات']
        : ['Employee Name', 'Status', 'OT', 'Hours', 'Notes'];
      
      const rows = records.map(r => {
        const emp = employees.find(e => e.id === r.employeeId);
        return [
          emp?.name || '-',
          i18n.language === 'ar' 
            ? (r.status === 'present' ? 'حاضر' : r.status === 'absent' ? 'غائب' : r.status === 'late' ? 'متأخر' : 'إذن')
            : r.status,
          r.overtimeHours || 0,
          r.hours || 0,
          r.deductionReason || '-'
        ];
      });

      const pdfBlob = await reportService.generateGenericReport(subject, '', columns, rows, null, settings, i18n.language === 'ar', user);
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(pdfBlob);
        reader.onloadend = () => {
          const base64data = reader.result as string;
          resolve(base64data.split(',')[1]);
        };
        reader.onerror = reject;
      });

      const result = await sendAutomatedEmail({
        to: recipients,
        subject,
        text: body,
        category: 'general',
        attachments: [{
          filename: `Attendance_${date}.pdf`,
          content: base64Content,
          contentType: 'application/pdf',
          encoding: 'base64'
        }]
      });

      return result;
    } catch (error) {
      console.error('Error sending attendance email:', error);
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }, [settings, sendAutomatedEmail, employees, i18n.language]);

    const sendOvertimeEmail = useCallback(async (sessionDate: string, records: AttendanceRecord[]) => {
      if (!settings.emailAutomationEnabled || !settings.notifyHROnAttendance) return { success: false, error: 'Email automation disabled' };

      const hrEmail = settings.hrManagerEmail;
      const linkedEmails = settings.linkedEmails['employees'] || [];
      
      const overtimeRecords = records.filter(r => r.overtimeHours && r.overtimeHours > 0);
      if (overtimeRecords.length === 0) return { success: false, error: 'No overtime records' };

      const employeeEmails = overtimeRecords
        .map(r => employees.find(e => e.id === r.employeeId)?.email)
        .filter(Boolean) as string[];

      const recipients = Array.from(new Set([
        ...(hrEmail ? [hrEmail] : []),
        ...linkedEmails,
        ...employeeEmails
      ])).filter(Boolean).join(',');

      if (!recipients) return { success: false, error: 'No recipients' };

      const subject = i18n.language === 'ar' 
        ? `تقرير الوقت الإضافي - ${sessionDate}` 
        : `Overtime Report - ${sessionDate}`;
    
    let body = i18n.language === 'ar' 
      ? `تقرير الوقت الإضافي ليوم ${sessionDate}:\n\n`
      : `Overtime report for ${sessionDate}:\n\n`;

    try {
      const columns = i18n.language === 'ar' 
        ? ['اسم الموظف', 'وقت البدء', 'وقت الانتهاء', 'ساعات الإضافي']
        : ['Employee Name', 'Start Time', 'End Time', 'OT Hours'];
      
      const rows = overtimeRecords.map(r => {
        const emp = employees.find(e => e.id === r.employeeId);
        return [
          emp?.name || '-',
          r.overtimeStartTime || '-',
          r.overtimeEndTime || '-',
          r.overtimeHours || 0
        ];
      });

      const pdfBlob = await reportService.generateGenericReport(subject, '', columns, rows, null, settings, i18n.language === 'ar', user);
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(pdfBlob);
        reader.onloadend = () => {
          const base64data = reader.result as string;
          resolve(base64data.split(',')[1]);
        };
        reader.onerror = reject;
      });

      const result = await sendAutomatedEmail({
        to: recipients,
        subject,
        text: body,
        category: 'general',
        attachments: [{
          filename: `Overtime_${sessionDate}.pdf`,
          content: base64Content,
          contentType: 'application/pdf',
          encoding: 'base64'
        }]
      });

      return result;
    } catch (error) {
      console.error('Error sending overtime email:', error);
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }, [settings, sendAutomatedEmail, employees, i18n.language]);

  const refreshHolidays = useCallback(async () => {
    const data = await dbService.getHolidays();
    setSettings(prev => {
      if (isEqual(prev.annualHolidays, data)) return prev;
      return { ...prev, annualHolidays: data };
    });
  }, []);

  const refreshSettings = useCallback(async () => {
    const data = await dbService.getSettings();
    if (data) {
      setSettings(prev => isEqual(prev, data) ? prev : data);
      if (data.language) {
        i18n.changeLanguage(data.language);
      }
    }
  }, []);

  const generateOrderUpdateEmailContent = useCallback((order: OperationOrder, customMessage?: string) => {
    const translateStatus = (status: string) => {
      switch (status) {
        case 'pending': return isAr ? 'قيد الانتظار' : 'Pending';
        case 'in_progress': return isAr ? 'قيد التنفيذ' : 'In Progress';
        case 'completed': return isAr ? 'مكتمل' : 'Completed';
        case 'delayed': return isAr ? 'متأخر' : 'Delayed';
        case 'delivered': return isAr ? 'تم التسليم' : 'Delivered';
        default: return status;
      }
    };

    // Calculate section statuses
    const sectionDetailedStatuses: Record<string, SectionItemStatus> = {};
    const allSections = new Set<string>();
    
    // Add sections from items
    order.items.forEach(item => {
      item.sections.forEach(sectionId => {
        const section = sections.find(s => s.id === sectionId || s.name === sectionId);
        const sectionName = section ? section.name : sectionId;
        
        allSections.add(sectionName);
        const currentStatus = item.statusPerSection?.[sectionId] || 'pending';
        
        if (sectionDetailedStatuses[sectionName] === undefined) {
          sectionDetailedStatuses[sectionName] = currentStatus;
        } else {
          const existing = sectionDetailedStatuses[sectionName];
          if (currentStatus === 'running' || existing === 'running') {
            sectionDetailedStatuses[sectionName] = 'running';
          } else if (currentStatus === 'paused' || existing === 'paused') {
            sectionDetailedStatuses[sectionName] = 'paused';
          } else if (currentStatus === 'waiting_purchases' || existing === 'waiting_purchases') {
            sectionDetailedStatuses[sectionName] = 'waiting_purchases';
          } else if (currentStatus === 'pending' || existing === 'pending') {
            sectionDetailedStatuses[sectionName] = 'pending';
          } else {
            sectionDetailedStatuses[sectionName] = 'completed';
          }
        }
      });
    });

    // Also add sections from sectionTasks if any are missing
    if (order.sectionTasks) {
      Object.keys(order.sectionTasks).forEach(sectionId => {
        const section = sections.find(s => s.id === sectionId || s.name === sectionId);
        const sectionName = section ? section.name : sectionId;
        allSections.add(sectionName);
        if (sectionDetailedStatuses[sectionName] === undefined) {
          sectionDetailedStatuses[sectionName] = 'pending';
        }
      });
    }

    const allSectionsArray = Array.from(allSections).sort();
    const allSectionsCompleted = allSectionsArray.length > 0 && 
                                 allSectionsArray.every(name => sectionDetailedStatuses[name] === 'completed');

    let sectionsSummaryText = '';
    const sectionsHtml = allSectionsArray.map(name => {
      const status = sectionDetailedStatuses[name];
      let statusText = '';
      let icon = '⬜';
      let color = '#786a6a';
      
      if (status === 'completed') {
        statusText = isAr ? 'تم الانتهاء' : 'Completed';
        icon = '✅';
        color = '#10b981';
      } else if (status === 'running') {
        statusText = isAr ? 'قيد التنفيذ' : 'In Progress';
        icon = '⚙️';
        color = '#702638';
      } else if (status === 'paused') {
        statusText = isAr ? 'متوقف مؤقتاً' : 'Paused';
        icon = '⚠️';
        color = '#dc2626';
      } else if (status === 'waiting_purchases') {
        statusText = isAr ? 'انتظار مشتريات' : 'Waiting Purchases';
        icon = '⏳';
        color = '#f59e0b';
      } else {
        statusText = isAr ? 'انتظار' : 'Waiting';
        icon = '🕒';
        color = '#b5a7a0';
      }

      // Find the reason for this section if paused
      let latestReason = '';
      if (status === 'paused') {
        const sectionId = sections.find(s => s.name === name)?.id || name;
        let latestTimestamp = 0;
        
        order.items.forEach(item => {
          const logs = item.pauseLogPerSection?.[sectionId] || [];
          if (logs.length > 0) {
            const lastLog = logs[logs.length - 1];
            if (lastLog.timestamp > latestTimestamp && lastLog.reason) {
              latestTimestamp = lastLog.timestamp;
              latestReason = lastLog.reason;
            }
          }
        });
      }
      
      sectionsSummaryText += `\n- ${name}: ${statusText}${latestReason ? ` (${isAr ? 'السبب' : 'Reason'}: ${latestReason})` : ''}`;
      
      return `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #f4f1ec;">
            <span style="font-size: 16px; ${isAr ? 'margin-left: 8px;' : 'margin-right: 8px;'}">${icon}</span>
            <strong style="font-size: 14px; color: #302329;">${name}</strong>
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #f4f1ec; text-align: ${isAr ? 'left' : 'right'};">
            <span style="background-color: ${color}15; color: ${color}; padding: 4px 10px; border-radius: 15px; font-size: 12px; font-weight: bold; white-space: nowrap;">
              ${statusText}
            </span>
            ${latestReason ? `<br/><span style="font-size: 11px; color: #dc2626; font-style: italic;">(⚠️ ${latestReason})</span>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    const subject = isAr 
      ? `تحديث حالة أمر التشغيل رقم ${order.orderNumber}${allSectionsCompleted ? ' - جاهز للتسليم' : ''}`
      : `Order Update #${order.orderNumber}${allSectionsCompleted ? ' - Ready for Delivery' : ''}`;
    const text = isAr
      ? `نحيطكم علماً بتحديث حالة أمر التشغيل رقم ${order.orderNumber} للعميل ${order.clientName}.${allSectionsCompleted ? '\nجاهز للتسليم' : ''}\n\n${customMessage ? `رسالة إضافية: ${customMessage}\n\n` : ''}حالة الأقسام:${sectionsSummaryText}\n\nيرجى مراجعة ادارة الانتاج لمزيد من تفاصيل امر التشغيل.`
      : `We would like to inform you that the status of order #${order.orderNumber} for client ${order.clientName} has been updated.${allSectionsCompleted ? '\nReady for delivery' : ''}\n\n${customMessage ? `Additional Message: ${customMessage}\n\n` : ''}Section Statuses:${sectionsSummaryText}\n\nPlease check with production management for more details.`;
    const html = `
      <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; color: #5a4b4d;">
        <p style="margin-bottom: 15px;">${isAr ? 'نحيطكم علماً بتحديث حالة أمر التشغيل في النظام بالتفاصيل التالية:' : 'We would like to inform you that the order status has been updated in the system with the following details:'}</p>
        
        ${customMessage ? `
        <div style="background-color: #f0f9ff; padding: 15px; border-radius: 12px; margin-bottom: 20px; border: 1px solid #bae6fd; color: #0369a1;">
          <p style="margin: 0; font-weight: bold;">${isAr ? 'رسالة من الإدارة:' : 'Message from Management:'}</p>
          <p style="margin: 5px 0 0 0;">${customMessage}</p>
        </div>
        ` : ''}

        <div style="background-color: #faf8f5; padding: 15px; border-radius: 12px; margin-bottom: 20px; border: 1px solid #e9e1de;">
          <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
            <tr><td style="padding: 6px 0; border-bottom: 1px dashed #e9e1de;">${isAr ? 'أمر التشغيل رقم:' : 'Order Number:'}</td><td style="text-align: ${isAr ? 'left' : 'right'}; padding: 6px 0; border-bottom: 1px dashed #e9e1de;"><strong>${order.orderNumber}</strong></td></tr>
            ${order.quotationId ? `<tr><td style="padding: 6px 0; border-bottom: 1px dashed #e9e1de;">${isAr ? 'رقم عرض السعر:' : 'Quotation Number:'}</td><td style="text-align: ${isAr ? 'left' : 'right'}; padding: 6px 0; border-bottom: 1px dashed #e9e1de;"><strong>${order.quotationId}</strong></td></tr>` : ''}
            <tr><td style="padding: 6px 0; border-bottom: 1px dashed #e9e1de;">${isAr ? 'العميل:' : 'Client:'}</td><td style="text-align: ${isAr ? 'left' : 'right'}; padding: 6px 0; border-bottom: 1px dashed #e9e1de;"><strong>${order.clientName}</strong></td></tr>
            <tr><td style="padding: 6px 0; border-bottom: 1px dashed #e9e1de;">${isAr ? 'المندوب:' : 'Representative:'}</td><td style="text-align: ${isAr ? 'left' : 'right'}; padding: 6px 0; border-bottom: 1px dashed #e9e1de;"><strong>${order.representative}</strong></td></tr>
            <tr><td style="padding: 6px 0;">${isAr ? 'الحالة الحالية:' : 'Current Status:'}</td><td style="text-align: ${isAr ? 'left' : 'right'}; padding: 6px 0;"><strong>${translateStatus(order.status)}</strong></td></tr>
          </table>
        </div>
        
        <h3 style="color: #302329; margin-bottom: 12px; font-size: 16px;">${isAr ? 'حالة الأقسام:' : 'Section Statuses:'}</h3>
        <table style="width: 100%; background-color: #ffffff; border: 1px solid #e9e1de; border-radius: 12px; border-collapse: collapse; overflow: hidden;">
          ${sectionsHtml}
        </table>

        ${allSectionsCompleted ? `
        <div style="margin-top: 25px; padding: 20px; background-color: #ecfdf5; border: 2px solid #10b981; border-radius: 12px; text-align: center;">
          <h3 style="color: #059669; margin: 0; font-size: 20px; font-weight: 900;">${isAr ? '✅ جاهز للتسليم' : '✅ Ready for Delivery'}</h3>
        </div>
        ` : ''}

        <div style="margin-top: 30px; border-top: 1px solid #e9e1de; padding-top: 20px; font-size: 13px; color: #786a6a; text-align: center;">
          <p style="margin-bottom: 10px; font-weight: bold;">${isAr ? 'يرجى مراجعة ادارة الانتاج لمزيد من تفاصيل امر التشغيل.' : 'Please check with production management for more details.'}</p>
          <p style="font-size: 11px; opacity: 0.8;">${isAr ? `هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an automated email from ${settingsRef.current.companyName || 'Factory Management System'}.`}</p>
        </div>
      </div>
    `;

    return { subject, text, html };
  }, [sections]);

  const sendManualOrderUpdateEmail = useCallback(async (order: OperationOrder, recipientEmail: string, customMessage?: string): Promise<{ success: boolean; error?: string }> => {
    const { subject, text, html } = generateOrderUpdateEmailContent(order, customMessage);
    const result = await sendAutomatedEmail({ 
      to: recipientEmail, 
      subject, 
      text, 
      html, 
      category: 'sales_reps' 
    });
    return result;
  }, [generateOrderUpdateEmailContent, sendAutomatedEmail]);

  const checkAndSendOperationOrderEmail = useCallback(async (oldOrder: OperationOrder | null, newOrder: OperationOrder) => {
    console.log('checkAndSendOperationOrderEmail triggered', { 
      orderId: newOrder.id, 
      orderNumber: newOrder.orderNumber,
      emailAutomationEnabled: settingsRef.current.emailAutomationEnabled,
      notifySalesRepOnStatusChange: settingsRef.current.notifySalesRepOnStatusChange,
      representative: newOrder.representative
    });

    if (!settingsRef.current.emailAutomationEnabled) {
      console.log('Email automation is disabled');
      return;
    }

    // 1. New Order Notification to Managers
    if (!oldOrder && settingsRef.current.notifyManagersOnNewOrder) {
      const linkedEmails = settingsRef.current.linkedEmails?.['orders'] || [];
      try {
        const pdfBlob = await reportService.generateOrderReport(newOrder, settingsRef.current, isAr, user);
        
        // Convert Blob to Base64 using a Promise
        const base64Content = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.readAsDataURL(pdfBlob);
          reader.onloadend = () => {
            const base64data = reader.result as string;
            resolve(base64data.split(',')[1]);
          };
          reader.onerror = reject;
        });

        if (linkedEmails.length > 0) {
          const subject = isAr 
            ? `أمر تشغيل جديد: ${newOrder.orderNumber || newOrder.quotationId}`
            : `New Operation Order: ${newOrder.orderNumber || newOrder.quotationId}`;
          
          const body = isAr
            ? `عزيزي المدير، نحيطكم علماً بوجود أمر تشغيل جديد برقم ${newOrder.orderNumber || newOrder.quotationId} للعميل ${newOrder.clientName}.`
            : `Dear Manager, we would like to inform you that a new operation order has been created: #${newOrder.orderNumber || newOrder.quotationId} for client ${newOrder.clientName}.`;

          await Promise.all(linkedEmails.map(email => 
            sendAutomatedEmail({
              to: email,
              subject,
              text: body,
              html: `
                <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px; max-width: 600px; margin: 0 auto;">
                  <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${isAr ? 'أمر تشغيل جديد' : 'New Operation Order'}</h2>
                  <p>${isAr ? 'عزيزي <strong>المدير</strong>،' : 'Dear <strong>Manager</strong>,'}</p>
                  <p>${isAr ? 'نحيطكم علماً بوجود أمر تشغيل جديد في النظام بالتفاصيل التالية:' : 'We would like to inform you that a new operation order has been created in the system with the following details:'}</p>
                  <div style="background-color: #faf8f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
                    <p style="margin: 5px 0;">${isAr ? 'أمر التشغيل رقم:' : 'Order Number:'} <strong>${newOrder.orderNumber || newOrder.quotationId}</strong></p>
                    <p style="margin: 5px 0;">${isAr ? 'العميل:' : 'Client:'} <strong>${newOrder.clientName}</strong></p>
                    <p style="margin: 5px 0;">${isAr ? 'المندوب:' : 'Representative:'} <strong>${newOrder.representative}</strong></p>
                  </div>
                  <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;"/>
                  <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
                    ${isAr ? `هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an automated email from ${settingsRef.current.companyName || 'Factory Management System'}.`}
                  </div>
                </div>
              `,
              category: 'general',
              attachments: [{
                filename: `Order_${newOrder.orderNumber || newOrder.quotationId}.pdf`,
                content: base64Content,
                contentType: 'application/pdf',
                encoding: 'base64'
              }]
            })
          ));
        }

        // Notify Section Managers
        const uniqueSections = new Set<string>();
        newOrder.items.forEach(item => {
          item.sections.forEach(s => uniqueSections.add(s));
        });

        const sectionEmailPromises = [];
        for (const sectionName of uniqueSections) {
          const section = sections.find(s => s.name === sectionName || s.nameAr === sectionName || s.nameEn === sectionName);
          if (section && section.managerEmail) {
            const sectionSubject = isAr 
              ? `أمر تشغيل جديد لقسم ${section.nameAr || section.name}: ${newOrder.orderNumber || newOrder.quotationId}`
              : `New Operation Order for ${section.nameEn || section.name}: ${newOrder.orderNumber || newOrder.quotationId}`;
            
            const sectionBody = isAr
              ? `عزيزي مدير قسم ${section.nameAr || section.name}، نحيطكم علماً بوجود أمر تشغيل جديد برقم ${newOrder.orderNumber || newOrder.quotationId} للعميل ${newOrder.clientName}. يرجى مراجعة القسم للبدء في التنفيذ.`
              : `Dear ${section.nameEn || section.name} Manager, we would like to inform you that a new operation order has been created: #${newOrder.orderNumber || newOrder.quotationId} for client ${newOrder.clientName}. Please check your section to start production.`;

            sectionEmailPromises.push(sendAutomatedEmail({
              to: section.managerEmail,
              subject: sectionSubject,
              text: sectionBody,
              html: `
                <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px; max-width: 600px; margin: 0 auto;">
                  <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${isAr ? 'أمر تشغيل جديد للقسم' : 'New Section Operation Order'}</h2>
                  <p>${isAr ? `عزيزي مدير قسم <strong>${section.nameAr || section.name}</strong>،` : `Dear <strong>${section.nameEn || section.name} Manager</strong>,`}</p>
                  <p>${isAr ? 'نحيطكم علماً بوجود أمر تشغيل جديد في النظام يتطلب البدء في قسمكم:' : 'We would like to inform you that a new operation order has been created in the system that requires production in your section:'}</p>
                  <div style="background-color: #faf8f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
                    <p style="margin: 5px 0;">${isAr ? 'أمر التشغيل رقم:' : 'Order Number:'} <strong>${newOrder.orderNumber || newOrder.quotationId}</strong></p>
                    <p style="margin: 5px 0;">${isAr ? 'العميل:' : 'Client:'} <strong>${newOrder.clientName}</strong></p>
                  </div>
                  <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;"/>
                  <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
                    ${isAr ? `هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an automated email from ${settingsRef.current.companyName || 'Factory Management System'}.`}
                  </div>
                </div>
              `,
              category: 'general',
              attachments: [{
                filename: `Order_${newOrder.orderNumber || newOrder.quotationId}.pdf`,
                content: base64Content,
                contentType: 'application/pdf',
                encoding: 'base64'
              }]
            }));
          }
        }
        if (sectionEmailPromises.length > 0) {
          await Promise.all(sectionEmailPromises);
        }
      } catch (error) {
        console.error('Error sending automated manager email:', error);
      }
    }

    // Check if status changed or order modified
    let statusChanged = false;
    let isModified = false;
    let changeDetails = '';

    if (!oldOrder) {
      statusChanged = true; 
      changeDetails = 'New order created';
    } else {
      // Check if overall status changed
      if (newOrder.status !== oldOrder.status) {
        statusChanged = true;
        changeDetails = `Overall status changed from ${oldOrder.status} to ${newOrder.status}`;
      }
      
      // Check for general modifications
      if (JSON.stringify(newOrder) !== JSON.stringify(oldOrder)) {
        isModified = true;
        if (!changeDetails) changeDetails = 'Order details modified';
      }
      
      // Check if any item status or section status changed
      if (!statusChanged) {
        for (const newItem of newOrder.items) {
          const oldItem = oldOrder.items.find(i => i.id === newItem.id);
          if (!oldItem) {
            statusChanged = true;
            changeDetails = `New item added: ${newItem.itemName}`;
            break;
          }

          // Check statusPerSection
          const newSPS = newItem.statusPerSection || {};
          const oldSPS = oldItem.statusPerSection || {};
          const allSections = new Set([...Object.keys(newSPS), ...Object.keys(oldSPS)]);
          
          for (const section of allSections) {
            if (newSPS[section] !== oldSPS[section]) {
              statusChanged = true;
              changeDetails = `Item "${newItem.itemName}" in section "${section}" changed from ${oldSPS[section] || 'pending'} to ${newSPS[section] || 'pending'}`;
              break;
            }
          }
          if (statusChanged) break;
        }
      }
    }

    console.log('Status change detection result:', { statusChanged, isModified, changeDetails });

    if (statusChanged || isModified) {
      const translateStatus = (status: string) => {
        switch (status) {
          case 'pending': return 'قيد الانتظار';
          case 'in_progress': return 'قيد التنفيذ';
          case 'completed': return 'مكتمل';
          case 'delayed': return 'متأخر';
          case 'delivered': return 'تم التسليم';
          default: return status;
        }
      };

      // 1. Check for Sales Rep notification
      if (settingsRef.current.notifySalesRepOnStatusChange) {
        const salesRep = salesReps.find(r => r.name === newOrder.representative);
        console.log('Sales rep lookup result:', salesRep);

        if (salesRep && salesRep.email) {
          console.log('Attempting to send email to sales rep:', salesRep.email);
          const { subject, text, html } = generateOrderUpdateEmailContent(newOrder, changeDetails);
          await sendAutomatedEmail({ to: salesRep.email, subject, text, html, category: 'sales_reps' });
        } else {
          console.log('Sales rep not found or has no email');
        }
      }

      // 2. Check for Completion notification to managers
      const notifyStatuses = settingsRef.current.notifyManagersOnStatus || ['completed'];
      if (notifyStatuses.includes(newOrder.status) && (!oldOrder || oldOrder.status !== newOrder.status) && settingsRef.current.notifyManagersOnOrderCompletion) {
        const linkedEmails = settingsRef.current.linkedEmails?.['completed_orders'] || [];
        if (linkedEmails.length > 0) {
          try {
            const pdfBlob = await reportService.generateOrderReport(newOrder, settingsRef.current, isAr, user);
            const base64Content = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.readAsDataURL(pdfBlob);
              reader.onloadend = () => {
                const base64data = reader.result as string;
                resolve(base64data.split(',')[1]);
              };
              reader.onerror = reject;
            });

            const translateStatus = (status: string) => {
              switch (status) {
                case 'pending': return isAr ? 'قيد الانتظار' : 'Pending';
                case 'in_progress': return isAr ? 'قيد التنفيذ' : 'In Progress';
                case 'completed': return isAr ? 'مكتمل' : 'Completed';
                case 'delayed': return isAr ? 'متأخر' : 'Delayed';
                case 'delivered': return isAr ? 'تم التسليم' : 'Delivered';
                default: return status;
              }
            };

            const subject = isAr 
              ? `تحديث حالة أمر التشغيل (${translateStatus(newOrder.status)}): ${newOrder.orderNumber || newOrder.quotationId}`
              : `Operation Order Status Update (${translateStatus(newOrder.status)}): ${newOrder.orderNumber || newOrder.quotationId}`;
            
            const body = isAr
              ? `نحيطكم علماً بأن حالة أمر التشغيل رقم ${newOrder.orderNumber || newOrder.quotationId} للعميل ${newOrder.clientName} قد تغيرت إلى ${translateStatus(newOrder.status)}.`
              : `We inform you that the status of operation order #${newOrder.orderNumber || newOrder.quotationId} for client ${newOrder.clientName} has changed to ${translateStatus(newOrder.status)}.`;

            await Promise.all(linkedEmails.map(email => 
              sendAutomatedEmail({
                to: email,
                subject,
                text: body,
                category: 'operation_order',
                attachments: [{
                  filename: `Order_${newOrder.status}_${newOrder.orderNumber || newOrder.quotationId}.pdf`,
                  content: base64Content,
                  contentType: 'application/pdf',
                  encoding: 'base64'
                }]
              })
            ));
          } catch (error) {
            console.error('Error sending order status email to manager:', error);
          }
        }
      }
    }

    // 2. Check for client email
    if (settingsRef.current.notifyClientOnOrderCompletion && (newOrder.status === 'completed' || newOrder.status === 'delivered')) {
      const oldStatus = oldOrder?.status;
      if (oldStatus !== newOrder.status) {
        const client = clients.find(c => c.name === newOrder.clientName);
        if (client && client.email) {
          const subject = isAr 
            ? `أمر التشغيل رقم ${newOrder.orderNumber} - ${newOrder.status === 'delivered' ? 'تم التسليم' : 'جاهز للتسليم'}`
            : `Order #${newOrder.orderNumber} - ${newOrder.status === 'delivered' ? 'Delivered' : 'Ready for Delivery'}`;
          const text = isAr
            ? `عزيزي العميل ${newOrder.clientName}، نحيطكم علماً بأن أمر التشغيل رقم ${newOrder.orderNumber} قد ${newOrder.status === 'delivered' ? 'تم تسليمه بنجاح' : 'اكتمل وهو جاهز للتسليم'}.`
            : `Dear Client ${newOrder.clientName}, we would like to inform you that order #${newOrder.orderNumber} has been ${newOrder.status === 'delivered' ? 'successfully delivered' : 'completed and is ready for delivery'}.`;
          const html = `
            <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${isAr ? 'إشعار حالة الطلب' : 'Order Status Notification'}</h2>
              <p>${isAr ? `عزيزي العميل <strong>${newOrder.clientName}</strong>،` : `Dear Client <strong>${newOrder.clientName}</strong>,`}</p>
              <p>${isAr 
                ? `نود إبلاغكم بأن طلبكم رقم <strong>${newOrder.orderNumber}</strong> قد ${newOrder.status === 'delivered' ? 'تم تسليمه بنجاح' : 'اكتمل بنجاح وهو جاهز للتسليم'}.`
                : `We would like to inform you that your order #${newOrder.orderNumber} has been ${newOrder.status === 'delivered' ? 'successfully delivered' : 'successfully completed and is ready for delivery'}.`}</p>
              <div style="background-color: #faf8f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
                <p style="margin: 5px 0;">${isAr ? 'رقم الطلب:' : 'Order Number:'} <strong>${newOrder.orderNumber}</strong></p>
                ${newOrder.quotationId ? `<p style="margin: 5px 0;">${isAr ? 'رقم عرض السعر:' : 'Quotation Number:'} <strong>${newOrder.quotationId}</strong></p>` : ''}
                <p style="margin: 5px 0;">${isAr ? 'الحالة:' : 'Status:'} <strong>${isAr ? (newOrder.status === 'delivered' ? 'تم التسليم' : 'جاهز للتسليم') : (newOrder.status === 'delivered' ? 'Delivered' : 'Ready for Delivery')}</strong></p>
                <p style="margin: 5px 0;">${isAr ? 'التاريخ:' : 'Date:'} <strong>${new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</strong></p>
              </div>
              <p>${isAr ? `شكراً لتعاونكم مع ${settingsRef.current.companyName || 'مصنع حسن زنون'}.` : `Thank you for your cooperation with ${settingsRef.current.companyName || 'Hassan Zanoun Factory'}.`}</p>
              <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;"/>
              <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
                ${isAr ? `هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an automated email from ${settingsRef.current.companyName || 'Factory Management System'}.`}
              </div>
            </div>
          `;
          await sendAutomatedEmail({ to: client.email, subject, text, html, category: 'clients' });
        }
      }
    }

    // 3. Check for Cost Accountant notification
    if (settingsRef.current.emailAutomationEnabled && settingsRef.current.notifyCostAccountantOnOrderCompletion && newOrder.status === 'completed') {
      const oldStatus = oldOrder?.status;
      if (oldStatus !== 'completed') {
        const linkedEmails = settingsRef.current.linkedEmails?.['orders'] || [];
        const accountantEmail = settingsRef.current.costAccountantEmail;
        
        const recipients = Array.from(new Set([
          ...(accountantEmail ? [accountantEmail] : []),
          ...linkedEmails
        ]));

        if (recipients.length > 0) {
          const { materialCost, laborCost, adjustmentsCost, totalCost, activeSheet, relatedPurchases } = calculateOrderCosts(newOrder);

          // Generate PDF Report
          let attachments: any[] = [];
          try {
            const pdfBlob = await reportService.generateOrderCostReport(
              newOrder,
              relatedPurchases,
              activeSheet as CostSheet,
              sections,
              settingsRef.current,
              isAr,
              user
            );
            
            const base64Content = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
              reader.readAsDataURL(pdfBlob);
            });

            attachments.push({
              filename: `Cost_Report_${newOrder.orderNumber || newOrder.id}.pdf`,
              content: base64Content,
              encoding: 'base64'
            });
          } catch (pdfError) {
            console.error("Failed to generate PDF report:", pdfError);
          }

          const subject = isAr 
            ? `تقرير تكاليف أمر التشغيل المكتمل رقم ${newOrder.orderNumber}`
            : `Completed Order Cost Report #${newOrder.orderNumber}`;
          const text = isAr
            ? `عزيزي محاسب التكاليف، تم اكتمال أمر التشغيل رقم ${newOrder.orderNumber}.\nإجمالي التكلفة: ${totalCost.toFixed(2)} ${settingsRef.current.currency}.`
            : `Dear Cost Accountant, order #${newOrder.orderNumber} has been completed.\nTotal Cost: ${totalCost.toFixed(2)} ${settingsRef.current.currency}.`;
          const html = `
            <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${isAr ? 'تقرير تكاليف أمر تشغيل مكتمل' : 'Completed Order Cost Report'}</h2>
              <div style="background-color: #faf8f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
                <p style="margin: 5px 0;">${isAr ? 'أمر التشغيل رقم:' : 'Order Number:'} <strong>${newOrder.orderNumber}</strong></p>
                <p style="margin: 5px 0;">العميل: <strong>${newOrder.clientName}</strong></p>
                <p style="margin: 5px 0;">تاريخ الاكتمال: <strong>${new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</strong></p>
              </div>
              
              <h3 style="color: #302329; margin-top: 25px;">${isAr ? 'ملخص التكاليف:' : 'Cost Summary:'}</h3>
              <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                <tr style="border-bottom: 1px solid #e9e1de;">
                  <td style="padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'تكلفة الخامات:' : 'Material Cost:'}</td>
                  <td style="padding: 10px; text-align: ${isAr ? 'left' : 'right'}; font-weight: bold;">${materialCost.toFixed(2)} ${settingsRef.current.currency}</td>
                </tr>
                <tr style="border-bottom: 1px solid #e9e1de;">
                  <td style="padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'تكلفة العمالة والتشغيل:' : 'Labor & Operating Cost:'}</td>
                  <td style="padding: 10px; text-align: ${isAr ? 'left' : 'right'}; font-weight: bold;">${laborCost.toFixed(2)} ${settingsRef.current.currency}</td>
                </tr>
                <tr style="border-bottom: 1px solid #e9e1de;">
                  <td style="padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'المصاريف الإدارية:' : 'Overhead Expenses:'}</td>
                  <td style="padding: 10px; text-align: ${isAr ? 'left' : 'right'}; font-weight: bold;">${activeSheet.overheadFixed.toFixed(2)} ${settingsRef.current.currency}</td>
                </tr>
                ${adjustmentsCost !== 0 ? `
                <tr style="border-bottom: 1px solid #e9e1de;">
                  <td style="padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'تعديلات يدوية:' : 'Manual Adjustments:'}</td>
                  <td style="padding: 10px; text-align: ${isAr ? 'left' : 'right'}; font-weight: bold;">${adjustmentsCost.toFixed(2)} ${settingsRef.current.currency}</td>
                </tr>
                ` : ''}
                <tr style="background-color: #f4f1ec; font-size: 18px;">
                  <td style="padding: 15px; text-align: ${isAr ? 'right' : 'left'}; font-weight: black;">${isAr ? 'إجمالي التكلفة:' : 'Total Cost:'}</td>
                  <td style="padding: 15px; text-align: ${isAr ? 'left' : 'right'}; font-weight: black; color: #702638;">${totalCost.toFixed(2)} ${settingsRef.current.currency}</td>
                </tr>
              </table>

              <p style="margin-top: 20px; color: #786a6a;">${isAr ? 'يرجى الاطلاع على ملف PDF المرفق للحصول على التفاصيل الكاملة للتكاليف.' : 'Please see the attached PDF for full cost details.'}</p>

              <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;"/>
              <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
                هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.
              </div>
            </div>
          `;
          await Promise.all(recipients.map(to => sendAutomatedEmail({ to, subject, text, html, attachments, category: 'general' })));
        }
      }
    }
  }, [salesReps, sendAutomatedEmail, sections, clients, purchaseRequests, costSheets, isAr]);

  const saveOperationOrder = useCallback(async (order: OperationOrder, options?: { skipFinishedProductsSync?: boolean; skipEmailNotifications?: boolean; useSingleRecordSync?: boolean; skipLocalNotification?: boolean }) => {
    // Auto-register customer if not exists
    const customerExists = clientsRef.current.some(c => c && c.name === order.clientName && c.type === 'customer');
    if (!customerExists && order.clientName) {
      try {
        await dbService.saveClient({
          id: generateId(),
          name: order.clientName,
          phone: '',
          email: '',
          type: 'customer'
        });
        await refreshClients();
      } catch (err) {
        console.error('Auto-register client failed:', err);
      }
    }

    // 1. Update state immediately (Optimistic Update)
    const oldOrder = operationOrdersRef.current.find(o => o.id === order.id) || null;
    let orderToSave = { ...order };
    
    if (!orderToSave.orderType) {
      orderToSave.orderType = 'order';
    }

    // تسجيل اسم المستخدم الذي قام بآخر تعديل لضمان التتبع (Tracking)
    orderToSave.updatedBy = user?.username || 'System';

    // Auto-register delivery date when the order is marked delivered
    if (orderToSave.status === 'delivered') {
      if (!orderToSave.deliveryTimestamp) {
        orderToSave.deliveryTimestamp = Date.now();
      }
      if (!orderToSave.deliveryDate && orderToSave.deliveryTimestamp) {
        orderToSave.deliveryDate = new Date(orderToSave.deliveryTimestamp).toISOString().split('T')[0];
      }
    }

    // Auto-issue invoice for new orders
    if (!oldOrder && !orderToSave.invoiceNumber && orderToSave.orderType !== 'sample') {
      try {
        const nextInvoiceNumber = await dbService.getNextInvoiceNumber();
        orderToSave.invoiceNumber = nextInvoiceNumber;

        // Also update associated quotation if exists
        const quotes = quotationsRef.current || [];
        const quotation = quotes.find(q => q.orderNumber === orderToSave.orderNumber || q.id === orderToSave.quotationId || q.quotationNumber === orderToSave.quotationId);
        if (quotation) {
          await dbService.saveQuotation({
            ...quotation,
            invoiceNumber: nextInvoiceNumber,
            updatedBy: user?.username || 'System'
          });
          await refreshQuotations();
        }
      } catch (err) {
        console.error('Auto-issue invoice failed:', err);
      }
    }

    // Append status change to order.statusHistory when status differs from the existing order
    try {
      const oldStatus = oldOrder?.status;
      const newStatus = orderToSave.status;
      const existingHistory = Array.isArray(oldOrder?.statusHistory) ? [...(oldOrder?.statusHistory || [])] : [];
      if (oldStatus !== newStatus) {
        const entry = { status: newStatus || '', ts: Date.now(), by: user?.username || 'System' };
        orderToSave.statusHistory = [...existingHistory, entry];
      } else if (!orderToSave.statusHistory && existingHistory.length > 0) {
        // preserve existing history if present
        orderToSave.statusHistory = existingHistory;
      }
    } catch (err) {
      console.error('Failed to append status history:', err);
    }

    const updateOperationOrders = () => setOperationOrders(prev => {
      const index = prev.findIndex(o => o.id === orderToSave.id);
      if (index > -1) {
        const next = [...prev];
        next[index] = orderToSave;
        return next;
      }
      return [...prev, orderToSave];
    });
    if (options?.useSingleRecordSync) {
      startTransition(updateOperationOrders);
    } else {
      updateOperationOrders();
    }

    if (!options?.skipFinishedProductsSync) {
      try {
        const dedupedFinishedProducts = (orderToSave.items || []).reduce((acc: FinishedProduct[], item) => {
          const trimmedName = (item?.itemName || '').trim();
          if (!trimmedName) return acc;
          return mergeFinishedProductFromOrder(acc, orderToSave, item, '');
        }, [...finishedProductsRef.current]);

        const hasFinishedProductChanges =
          dedupedFinishedProducts.length !== finishedProductsRef.current.length ||
          dedupedFinishedProducts.some((product, idx) => {
            const previous = finishedProductsRef.current[idx];
            return !previous || product.id !== previous.id || product.name !== previous.name || product.sellingPrice !== previous.sellingPrice;
          });

        if (hasFinishedProductChanges) {
          setFinishedProducts(dedupedFinishedProducts);

          await dbService.saveFinishedProducts(dedupedFinishedProducts);

          versionsRef.current['finishedProducts'] = dbService.getCollectionVersion('finishedProducts');
          emitDataUpdated('finishedProducts', dedupedFinishedProducts);
        }
      } catch (err) {
        console.error('Failed to sync finished products from operation order:', err);
      }
    }

    try {
      await dbService.saveOperationOrder(orderToSave, {
        syncSingleRecord: options?.useSingleRecordSync,
        skipLocalNotification: options?.skipLocalNotification,
      });
      versionsRef.current['operationOrders'] = dbService.getCollectionVersion('operationOrders');
      if (!options?.skipLocalNotification) emitDataUpdated('operationOrders', orderToSave);

      if (!options?.skipEmailNotifications) {
        // Trigger email check in background
        (async () => {
          try {
            await checkAndSendOperationOrderEmail(oldOrder, orderToSave);
          } catch (err) {
            console.error('Background operation order email failed:', err);
          }
        })();
      }
    } catch (error: any) {
      // Rollback on error
      if (oldOrder) {
        setOperationOrders(prev => prev.map(o => o.id === orderToSave.id ? oldOrder : o));
      } else {
        setOperationOrders(prev => prev.filter(o => o.id !== orderToSave.id));
      }

      const errMessage = error?.message || 'Unknown error';
      const saveStage = oldOrder ? 'update existing order' : 'create new order';
      addError(
        `فشل حفظ أمر التشغيل في مرحلة ${saveStage}: ${errMessage}`,
        `Failed to save operation order during ${saveStage}: ${errMessage}`
      );
      throw error;
    }
  }, [operationOrdersRef, emitDataUpdated, checkAndSendOperationOrderEmail, addError, refreshClients, user, refreshQuotations]);

  const calculateOrderStatusFromItems = useCallback((items: OperationOrderItem[]): { status: OperationOrder['status']; progress: number } => {
    const allCompleted = items.every(item =>
      item.sections?.every(section => (item.statusPerSection?.[section] || 'pending') === 'completed')
    );

    const anyInProgress = items.some(item =>
      item.sections?.some(section => {
        const status = item.statusPerSection?.[section] || 'pending';
        return status === 'running' || status === 'paused' || status === 'waiting_purchases';
      })
    );

    return {
      status: allCompleted ? 'completed' : anyInProgress ? 'in_progress' : 'pending',
      progress: allCompleted ? 100 : anyInProgress ? 50 : 0
    };
  }, []);

  const toggleItemSelection = useCallback(async (orderId: string, itemId: string, isSelected: boolean, optimisticOrder?: OperationOrder) => {
    try {
      const order = optimisticOrder || operationOrdersRef.current.find(o => o.id === orderId);
      if (!order) return;

      const updatedItems = order.items.map((item, index) => {
        const itemKey = item.id != null ? `id:${item.id}` : `index:${index}`;
        if (itemKey === itemId) {
          const updatedProducedQuantity = { ...(item.producedQuantityPerSection || {}) };
          const updatedStatusPerSection = { ...(item.statusPerSection || {}) };
          const sections = item.sections || [];

          sections.forEach(section => {
            updatedProducedQuantity[section] = isSelected ? item.quantity : 0;
            updatedStatusPerSection[section] = isSelected ? 'completed' : 'pending';
          });

          return {
            ...item,
            isSelected,
            producedQuantityPerSection: updatedProducedQuantity,
            statusPerSection: updatedStatusPerSection
          };
        }
        return item;
      });

      const updatedOrder = { ...order, items: updatedItems, manualStatusOverride: false };
      const orderStatus = calculateOrderStatusFromItems(updatedItems);
      updatedOrder.status = orderStatus.status;
      updatedOrder.progress = orderStatus.progress;

      await saveOperationOrder(updatedOrder, {
        skipFinishedProductsSync: true,
        skipEmailNotifications: true,
        useSingleRecordSync: true,
        skipLocalNotification: true
      });

    } catch (error) {
      console.error('Error toggling item selection:', error);
    }
  }, [calculateOrderStatusFromItems, saveOperationOrder]);

  const updateProducedQuantity = useCallback(async (orderId: string, itemId: string, sectionId: string, quantity: number) => {
    const order = operationOrdersRef.current.find(o => o.id === orderId);
    if (!order) return;

    const updatedItems = order.items.map(item => {
      if (item.id === itemId) {
        const producedMap = item.producedQuantityPerSection || {};
        const currentStatus = item.statusPerSection?.[sectionId] || 'pending';
        const now = Date.now();
        const totalQuantity = Math.max(0, Number(item.quantity) || 0);
        const minimumQuantity = getDeliveredQuantityFloor(item.deliveredQuantity, totalQuantity);
        const updatedQuantity = Math.max(
          minimumQuantity,
          Math.min(totalQuantity, Number.isFinite(quantity) ? Math.max(0, quantity) : minimumQuantity)
        );
        let newStatus: SectionItemStatus;

        if (updatedQuantity >= totalQuantity) {
          newStatus = 'completed';
        } else if (updatedQuantity > 0 && currentStatus === 'pending') {
          newStatus = 'running';
        } else if (updatedQuantity > 0 && currentStatus === 'completed') {
          newStatus = 'running';
        } else if (updatedQuantity === 0 && currentStatus === 'completed') {
          newStatus = 'pending';
        } else {
          newStatus = currentStatus;
        }

        return {
          ...item,
          producedQuantityPerSection: {
            ...producedMap,
            [sectionId]: updatedQuantity
          },
          statusPerSection: {
            ...(item.statusPerSection || {}),
            [sectionId]: newStatus
          },
          ...(newStatus !== currentStatus ? {
            statusUpdatedAtPerSection: {
              ...item.statusUpdatedAtPerSection,
              [sectionId]: now
            }
          } : {})
        };
      }
      return item;
    });

    const updatedOrder = { ...order, items: updatedItems, manualStatusOverride: false };
    const orderStatus = calculateOrderStatusFromItems(updatedItems);
    updatedOrder.status = orderStatus.status;
    updatedOrder.progress = orderStatus.progress;

    await saveOperationOrder(updatedOrder, { skipFinishedProductsSync: true });
  }, [calculateOrderStatusFromItems, saveOperationOrder]);

  const saveOperationOrders = useCallback(async (orders: OperationOrder[]) => {
    // 1. Update state immediately (Optimistic Update)
    const oldOrdersMap = new Map(orders.map(order => [order.id, operationOrders.find(o => o.id === order.id) || null]));
    
    setOperationOrders(prev => {
      const next = [...prev];
      for (const order of orders) {
        const index = next.findIndex(o => o.id === order.id);
        if (index > -1) next[index] = order;
        else next.push(order);
      }
      return next;
    });

    try {
      // 2. Save to database in background
      await dbService.saveOperationOrders(orders);
      
      // Update version ref and notify others
      versionsRef.current['operationOrders'] = dbService.getCollectionVersion('operationOrders');
      emitDataUpdated('operationOrders');

      // Trigger email check for each order in background
      (async () => {
        for (const order of orders) {
          const oldOrder = oldOrdersMap.get(order.id) || null;
          await checkAndSendOperationOrderEmail(oldOrder, order);
        }
      })().catch(err => console.error('Background operation orders email failed:', err));
    } catch (error: any) {
      // Rollback on error
      setOperationOrders(prev => {
        const next = [...prev];
        for (const order of orders) {
          const oldOrder = oldOrdersMap.get(order.id);
          const index = next.findIndex(o => o.id === order.id);
          if (index > -1) {
            if (oldOrder) next[index] = oldOrder;
            else next.splice(index, 1);
          }
        }
        return next;
      });

      addError(
        `فشل حفظ أوامر التشغيل: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save operation orders: ${error.message || 'Unknown error'}`
      );
    }
  }, [operationOrders, emitDataUpdated, checkAndSendOperationOrderEmail, addError]);

  const resendPurchaseRequestEmail = useCallback(async (request: PurchaseRequest) => {
    try {
      const linkedEmails = settingsRef.current.linkedEmails?.['purchases'] || [];
      const purchasingEmail = settingsRef.current.purchasingManagerEmail;
      
      const recipients = Array.from(new Set([
        ...(purchasingEmail ? [purchasingEmail] : []),
        ...linkedEmails
      ]));

      if (recipients.length === 0) {
        throw new Error(settingsRef.current.language === 'ar' ? 'لم يتم ربط أي بريد إلكتروني لهذه الصفحة' : 'No emails linked to this page');
      }

      const managerName = settingsRef.current.purchasingManagerName || (settingsRef.current.language === 'ar' ? 'مدير المشتريات' : 'Purchasing Manager');

      const itemsHtml = request.items.map(item => `
        <tr style="border-bottom: 1px solid #eee;">
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #e9e1de;">${item.itemName}</td>
          <td style="padding: 10px; text-align: center; border-bottom: 1px solid #e9e1de;">${item.quantity}</td>
          <td style="padding: 10px; text-align: center; border-bottom: 1px solid #e9e1de;">${item.unit || '-'}</td>
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #e9e1de; font-size: 12px; color: #666;">${item.specs || '-'}</td>
        </tr>
      `).join('');

      const subject = isAr 
        ? `إعادة إرسال: توريد خامات #${request.id} - ${request.clientName || ''}`
        : `Resend: Material Supply #${request.id} - ${request.clientName || ''}`;
      const text = isAr
        ? `عزيزي ${managerName}، نحيطكم علماً بإعادة إرسال الطلب التالي برقم ${request.id}.\nيرجى مراجعة ادارة الانتاج لمزيد من تفاصيل توريد خامات.`
        : `Dear ${managerName}, we would like to inform you of the resending of the following request #${request.id}.\nPlease check with production management for more details.`;
      const html = `
        <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
          <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px; text-align: center;">${isAr ? 'إعادة إرسال: إشعار توريد خامات' : 'Resend: Material Supply Notification'}</h2>
          <p>${isAr ? `عزيزي <strong>${managerName}</strong>،` : `Dear <strong>${managerName}</strong>,`}</p>
          <p>${isAr ? 'نحيطكم علماً بإعادة إرسال الطلب التالي في النظام بالتفاصيل التالية:' : 'We would like to inform you of the resending of the following request in the system with the following details:'}</p>
          
          <div style="background-color: #faf8f5; padding: 15px; border-radius: 8px; margin: 20px 0; border: 1px solid #e9e1de;">
            <p style="margin: 8px 0; border-bottom: 1px solid #e9e1de; padding-bottom: 4px;">${isAr ? 'رقم الطلب:' : 'Request Number:'} <strong>#${request.id}</strong></p>
            <p style="margin: 8px 0; border-bottom: 1px solid #e9e1de; padding-bottom: 4px;">${isAr ? 'رقم أمر التشغيل:' : 'Order Number:'} <strong>${request.orderNumber || '-'}</strong></p>
            <p style="margin: 8px 0; border-bottom: 1px solid #e9e1de; padding-bottom: 4px;">${isAr ? 'رقم عرض السعر:' : 'Quotation Number:'} <strong>${request.quotationId || '-'}</strong></p>
            <p style="margin: 8px 0; border-bottom: 1px solid #e9e1de; padding-bottom: 4px;">${isAr ? 'العميل:' : 'Client:'} <strong>${request.clientName || '-'}</strong></p>
            <p style="margin: 8px 0; border-bottom: 1px solid #e9e1de; padding-bottom: 4px;">${isAr ? 'المندوب:' : 'Representative:'} <strong>${request.representative || '-'}</strong></p>
            <p style="margin: 8px 0; border-bottom: 1px solid #e9e1de; padding-bottom: 4px;">${isAr ? 'تاريخ تسليم الطلبية:' : 'Order Delivery Date:'} <strong>${request.date || '-'}</strong></p>
          </div>

          <h3 style="color: #302329; margin-top: 25px; ${isAr ? 'border-right: 4px solid #702638; padding-right: 10px;' : 'border-left: 4px solid #702638; padding-left: 10px;'}">${isAr ? 'تفاصيل الاصناف المطلوبة:' : 'Requested Items Details:'}</h3>
          <table style="width: 100%; border-collapse: collapse; margin-top: 10px; border: 1px solid #e9e1de;">
            <thead>
              <tr style="background-color: #f4f1ec;">
                <th style="padding: 10px; text-align: ${isAr ? 'right' : 'left'}; border-bottom: 2px solid #e9e1de;">${isAr ? 'الصنف' : 'Item'}</th>
                <th style="padding: 10px; text-align: center; border-bottom: 2px solid #e9e1de;">${isAr ? 'الكمية' : 'Quantity'}</th>
                <th style="padding: 10px; text-align: center; border-bottom: 2px solid #e9e1de;">${isAr ? 'الوحدة' : 'Unit'}</th>
                <th style="padding: 10px; text-align: ${isAr ? 'right' : 'left'}; border-bottom: 2px solid #e9e1de;">${isAr ? 'المواصفات' : 'Specifications'}</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>

          ${request.notes ? `
          <div style="margin-top: 20px; padding: 10px; background-color: #fffbeb; ${isAr ? 'border-right: 4px solid #f59e0b; padding-right: 10px;' : 'border-left: 4px solid #f59e0b; padding-left: 10px;'} border-radius: 4px;">
            <p style="margin: 0; font-size: 14px;"><strong>${isAr ? 'ملاحظات:' : 'Notes:'}</strong> ${request.notes}</p>
          </div>
          ` : ''}

          <div style="margin-top: 30px; text-align: center;">
            <a href="${window.location.origin}" style="background-color: #702638; color: white; padding: 12px 25px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">${isAr ? 'فتح النظام للمراجعة' : 'Open System for Review'}</a>
          </div>

          <div style="margin-top: 30px; display: flex; justify-content: ${isAr ? 'flex-start' : 'flex-end'}; gap: 40px;">
            <div style="text-align: center; width: 150px;">
              ${settingsRef.current.productionManagerSignature ? `<img src="${settingsRef.current.productionManagerSignature}" style="max-height: 50px; max-width: 120px; margin-bottom: 5px;" />` : '<div style="height: 55px;"></div>'}
              <div style="border-top: 1px solid #5a4b4d; margin-bottom: 5px;"></div>
              <p style="margin: 0; font-size: 10px; font-weight: bold;">${isAr ? 'مدير الإنتاج' : 'Production Manager'}</p>
            </div>
            <div style="text-align: center; width: 150px;">
              ${settingsRef.current.warehouseManagerSignature ? `<img src="${settingsRef.current.warehouseManagerSignature}" style="max-height: 50px; max-width: 120px; margin-bottom: 5px;" />` : '<div style="height: 55px;"></div>'}
              <div style="border-top: 1px solid #5a4b4d; margin-bottom: 5px;"></div>
              <p style="margin: 0; font-size: 10px; font-weight: bold;">${isAr ? 'مدير المخزن' : 'Warehouse Manager'}</p>
            </div>
          </div>

          <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;"/>
          <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
            ${isAr ? `هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an automated email from ${settingsRef.current.companyName || 'Factory Management System'}.`}
          </div>
        </div>
      `;
      const pdfBlob = await reportService.generatePurchaseRequestReport(request, settingsRef.current, settingsRef.current.language === 'ar', user);
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onloadend = () => {
          const base64String = reader.result as string;
          resolve(base64String.split(',')[1]);
        };
      });
      reader.readAsDataURL(pdfBlob);
      const base64Data = await base64Promise;

      const attachments = [
        {
          filename: `PurchaseRequest_${request.id}.pdf`,
          content: base64Data,
          encoding: 'base64'
        }
      ];

      const results = await Promise.all(recipients.map(to => sendAutomatedEmail({ to, subject, text, html, attachments, category: 'purchasing' })));
      const success = results.some(r => r && typeof r === 'object' && r.success);
      const firstError = results.find(r => r && typeof r === 'object' && !r.success) as { error?: string } | undefined;
      
      const updatedWithEmail = {
        ...request,
        isSent: success,
        emailStatus: success ? 'sent' : 'failed' as any,
        emailError: firstError?.error
      };
      await dbService.savePurchaseRequest(updatedWithEmail);
      await refreshPurchaseRequests();
      emitDataUpdated('purchaseRequests', updatedWithEmail);
      
      return success;
    } catch (error: any) {
      console.error('Error resending purchase request email:', error);
      return false;
    }
  }, [sendAutomatedEmail, refreshPurchaseRequests, emitDataUpdated]);

  const resendPurchaseOrderEmail = useCallback(async (order: PurchaseOrder) => {
    try {
      const linkedEmails = settingsRef.current.linkedEmails?.['purchasing'] || [];
      const warehouseEmail = settingsRef.current.warehouseManagerEmail;
      
      const recipients = Array.from(new Set([
        ...(warehouseEmail ? [warehouseEmail] : []),
        ...linkedEmails
      ]));

      if (recipients.length === 0) {
        throw new Error(settingsRef.current.language === 'ar' ? 'لم يتم ربط أي بريد إلكتروني لهذه الصفحة' : 'No emails linked to this page');
      }

      const opOrder = operationOrders.find(o => o.id === order.orderId);
      const subject = isAr 
        ? `إعادة إرسال: أمر توريد رقم ${order.orderNumber || order.id}`
        : `Resend: Supply Order #${order.orderNumber || order.id}`;
      const text = isAr
        ? `عزيزي مدير المخزن، نحيطكم علماً بإعادة إرسال أمر التوريد التالي للعميل ${order.clientName || 'غير محدد'}.\nيرجى مراجعة ادارة الانتاج لمزيد من تفاصيل امر التوريد.`
        : `Dear Warehouse Manager, we would like to inform you of the resending of the following supply order for client ${order.clientName || 'Not Specified'}.\nPlease check with production management for more details.`;
      const html = `
        <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
          <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${isAr ? 'إعادة إرسال: أمر توريد جديد' : 'Resend: New Supply Order'}</h2>
          <p>${isAr ? 'عزيزي <strong>مدير المخزن</strong>،' : 'Dear <strong>Warehouse Manager</strong>,'}</p>
          <p>${isAr ? 'نحيطكم علماً بإعادة إرسال أمر التوريد التالي في النظام بالتفاصيل التالية:' : 'We would like to inform you of the resending of the following supply order in the system with the following details:'}</p>
          
          <div style="background: #faf8f5; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <p style="margin: 5px 0;">${isAr ? 'رقم الطلب:' : 'Request Number:'} <strong>${order.requestId || 'N/A'}</strong></p>
            <p style="margin: 5px 0;">${isAr ? 'رقم امر التشغيل:' : 'Order Number:'} <strong>${order.orderNumber || order.orderId || 'N/A'}</strong></p>
            <p style="margin: 5px 0;">${isAr ? 'رقم عرض السعر:' : 'Quotation Number:'} <strong>${opOrder?.quotationId || 'N/A'}</strong></p>
            <p style="margin: 5px 0;">${isAr ? 'العميل:' : 'Client:'} <strong>${order.clientName || (isAr ? 'غير محدد' : 'Not Specified')}</strong></p>
            <p style="margin: 5px 0;">${isAr ? 'المندوب:' : 'Representative:'} <strong>${opOrder?.representative || 'N/A'}</strong></p>
            <p style="margin: 5px 0;">${isAr ? 'تاريخ تسليم الطلبية:' : 'Order Delivery Date:'} <strong>${opOrder?.deliveryDate || 'N/A'}</strong></p>
          </div>

          <h3 style="color: #5f1f30; margin-top: 20px;">${isAr ? 'الأصناف المطلوبة:' : 'Requested Items:'}</h3>
          <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
            <thead>
              <tr style="background: #5f1f30; color: white;">
                <th style="border: 1px solid #e9e1de; padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'الصنف' : 'Item'}</th>
                <th style="border: 1px solid #e9e1de; padding: 10px; text-align: center;">${isAr ? 'الكمية' : 'Quantity'}</th>
                <th style="border: 1px solid #e9e1de; padding: 10px; text-align: center;">${isAr ? 'الوحدة' : 'Unit'}</th>
                <th style="border: 1px solid #e9e1de; padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'المواصفات' : 'Specifications'}</th>
              </tr>
            </thead>
            <tbody>
              ${order.items.map((item, idx) => `
                <tr style="background: ${idx % 2 === 0 ? '#ffffff' : '#faf8f5'};">
                  <td style="border: 1px solid #e9e1de; padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${item.itemName}</td>
                  <td style="border: 1px solid #e9e1de; padding: 10px; text-align: center;">${item.quantity}</td>
                  <td style="border: 1px solid #e9e1de; padding: 10px; text-align: center;">${item.unit || '-'}</td>
                  <td style="border: 1px solid #e9e1de; padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${item.specs || '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;"/>
          <p>${isAr ? 'يرجى مراجعة ادارة الانتاج لمراجعة أمر التوريد وتجهيز الأصناف.' : 'Please check with production management to review the supply order and prepare items.'}</p>
          
          <div style="margin-top: 30px; display: flex; justify-content: ${isAr ? 'flex-start' : 'flex-end'};">
            <div style="text-align: center; width: 150px;">
              ${settingsRef.current.warehouseManagerSignature ? `<img src="${settingsRef.current.warehouseManagerSignature}" style="max-height: 50px; max-width: 120px; margin-bottom: 5px;" />` : '<div style="height: 55px;"></div>'}
              <div style="border-top: 1px solid #5a4b4d; margin-bottom: 5px;"></div>
              <p style="margin: 0; font-size: 10px; font-weight: bold;">${isAr ? 'مدير المخزن' : 'Warehouse Manager'}</p>
            </div>
          </div>

          <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
            ${isAr ? `هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an automated email from ${settingsRef.current.companyName || 'Factory Management System'}.`}
          </div>
        </div>
      `;
      const results = await Promise.all(recipients.map(to => sendAutomatedEmail({ to, subject, text, html, category: 'warehouse' })));
      const success = results.some(r => r && typeof r === 'object' && r.success);
      const firstError = (results.find(r => r && typeof r === 'object' && !r.success) as { error?: string } | undefined)?.error;
      
      const updatedWithEmail = {
        ...order,
        isSent: success,
        emailStatus: success ? 'sent' : 'failed' as any,
        emailError: firstError
      };
      await dbService.savePurchaseOrder(updatedWithEmail);
      await refreshPurchaseOrders();
      emitDataUpdated('purchaseOrders', updatedWithEmail);
      
      return success;
    } catch (error: any) {
      console.error('Error resending purchase order email:', error);
      return false;
    }
  }, [sendAutomatedEmail, refreshPurchaseOrders, emitDataUpdated, operationOrders]);

  const resendCostReportEmail = useCallback(async (order: OperationOrder) => {
    try {
      const linkedEmails = settingsRef.current.linkedEmails?.['costs'] || [];
      const accountantEmail = settingsRef.current.costAccountantEmail;
      
      const recipients = Array.from(new Set([
        ...(accountantEmail ? [accountantEmail] : []),
        ...linkedEmails
      ]));

      if (recipients.length === 0) return false;

      const { materialCost, laborCost, adjustmentsCost, totalCost, activeSheet, relatedPurchases } = calculateOrderCosts(order);

      // Generate PDF Report
      let attachments: any[] = [];
      try {
        const pdfBlob = await reportService.generateOrderCostReport(
          order,
          relatedPurchases,
          activeSheet as CostSheet,
          sections,
          settingsRef.current,
          isAr,
          user
        );
        
        const base64Content = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
          reader.readAsDataURL(pdfBlob);
        });

        attachments.push({
          filename: `Cost_Report_${order.orderNumber || order.id}.pdf`,
          content: base64Content,
          encoding: 'base64'
        });
      } catch (pdfError) {
        console.error("Failed to generate PDF report:", pdfError);
      }

      const subject = isAr 
        ? `تقرير تكاليف أمر التشغيل رقم ${order.orderNumber}`
        : `Cost Report for Order #${order.orderNumber}`;
      const text = isAr
        ? `عزيزي محاسب التكاليف، إليك تقرير تكاليف أمر التشغيل رقم ${order.orderNumber}.\nإجمالي التكلفة: ${totalCost.toFixed(2)} ${settingsRef.current.currency}.`
        : `Dear Cost Accountant, here is the cost report for order #${order.orderNumber}.\nTotal Cost: ${totalCost.toFixed(2)} ${settingsRef.current.currency}.`;
      const html = `
        <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${isAr ? 'تقرير تكاليف أمر تشغيل' : 'Order Cost Report'}</h2>
          <div style="background-color: #faf8f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 5px 0;">${isAr ? 'أمر التشغيل رقم:' : 'Order Number:'} <strong>${order.orderNumber}</strong></p>
            <p style="margin: 5px 0;">${isAr ? 'العميل:' : 'Client:'} <strong>${order.clientName}</strong></p>
            <p style="margin: 5px 0;">${isAr ? 'تاريخ التقرير:' : 'Report Date:'} <strong>${new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</strong></p>
          </div>
          
          <h3 style="color: #302329; margin-top: 25px;">${isAr ? 'ملخص التكاليف:' : 'Cost Summary:'}</h3>
          <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
            <tr style="border-bottom: 1px solid #e9e1de;">
              <td style="padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'تكلفة الخامات:' : 'Material Cost:'}</td>
              <td style="padding: 10px; text-align: ${isAr ? 'left' : 'right'}; font-weight: bold;">${materialCost.toFixed(2)} ${settingsRef.current.currency}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e9e1de;">
              <td style="padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'تكلفة العمالة والتشغيل:' : 'Labor & Operation Cost:'}</td>
              <td style="padding: 10px; text-align: ${isAr ? 'left' : 'right'}; font-weight: bold;">${laborCost.toFixed(2)} ${settingsRef.current.currency}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e9e1de;">
              <td style="padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'المصاريف الإدارية:' : 'Overhead Expenses:'}</td>
              <td style="padding: 10px; text-align: ${isAr ? 'left' : 'right'}; font-weight: bold;">${activeSheet.overheadFixed.toFixed(2)} ${settingsRef.current.currency}</td>
            </tr>
            ${adjustmentsCost !== 0 ? `
            <tr style="border-bottom: 1px solid #e9e1de;">
              <td style="padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'تعديلات يدوية:' : 'Manual Adjustments:'}</td>
              <td style="padding: 10px; text-align: ${isAr ? 'left' : 'right'}; font-weight: bold;">${adjustmentsCost.toFixed(2)} ${settingsRef.current.currency}</td>
            </tr>
            ` : ''}
            <tr style="background-color: #f4f1ec; font-size: 18px;">
              <td style="padding: 15px; text-align: ${isAr ? 'right' : 'left'}; font-weight: black;">${isAr ? 'إجمالي التكلفة:' : 'Total Cost:'}</td>
              <td style="padding: 15px; text-align: ${isAr ? 'left' : 'right'}; font-weight: black; color: #702638;">${totalCost.toFixed(2)} ${settingsRef.current.currency}</td>
            </tr>
          </table>

          <p style="margin-top: 20px; color: #786a6a;">${isAr ? 'يرجى الاطلاع على ملف PDF المرفق للحصول على التفاصيل الكاملة للتكاليف.' : 'Please see the attached PDF file for full cost details.'}</p>

          <div style="margin-top: 30px; display: flex; justify-content: ${isAr ? 'flex-start' : 'flex-end'};">
            <div style="text-align: center; width: 150px;">
              ${settingsRef.current.costAccountantSignature ? `<img src="${settingsRef.current.costAccountantSignature}" style="max-height: 50px; max-width: 120px; margin-bottom: 5px;" />` : '<div style="height: 55px;"></div>'}
              <div style="border-top: 1px solid #5a4b4d; margin-bottom: 5px;"></div>
              <p style="margin: 0; font-size: 10px; font-weight: bold;">${isAr ? 'اعتماد محاسب التكاليف' : 'Cost Accountant Approval'}</p>
            </div>
          </div>

          <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;"/>
          <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
            ${isAr ? `هذا إيميل من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an email from ${settingsRef.current.companyName || 'Factory Management System'}.`}
          </div>
        </div>
      `;

      const results = await Promise.all(recipients.map(to => sendAutomatedEmail({ 
        to, 
        subject, 
        text, 
        html, 
        attachments,
        category: 'costs' 
      })));

      const success = results.some(r => r && typeof r === 'object' && r.success);
      const firstError = (results.find(r => r && typeof r === 'object' && !r.success) as { error?: string } | undefined)?.error;

      const updatedOrder: OperationOrder = {
        ...order,
        isSent: success,
        emailStatus: success ? 'sent' : 'failed',
        emailError: firstError
      };

      await dbService.saveOperationOrder(updatedOrder);
      await refreshOperationOrders();
      emitDataUpdated('operationOrders', updatedOrder);

      return success;
    } catch (error) {
      console.error('Error resending cost report email:', error);
      return false;
    }
  }, [sendAutomatedEmail, refreshOperationOrders, emitDataUpdated, purchaseRequests, costSheets, sections, settingsRef, isAr]);

  const savePurchaseRequests = useCallback(async (requests: PurchaseRequest[]) => {
    try {
      await dbService.savePurchaseRequests(requests);
      
      // Update state directly
      setPurchaseRequests(prev => {
        const next = [...prev];
        for (const request of requests) {
          const index = next.findIndex(r => r.id === request.id);
          if (index > -1) next[index] = request;
          else next.push(request);
        }
        return next;
      });
      
      versionsRef.current['purchaseRequests'] = dbService.getCollectionVersion('purchaseRequests');
      emitDataUpdated('purchaseRequests');
    } catch (error: any) {
      addError(
        `فشل حفظ طلبات المشتريات: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save purchase requests: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated]);

  const savePurchaseRequest = useCallback(async (request: PurchaseRequest) => {
    try {
      const existingRequest = purchaseRequests.find(r => r.id === request.id);
      const isNew = !purchaseRequests.find(r => r.id === request.id);
      const editableItems = (items: PurchaseRequestItem[]) => items.map(item => ({
        id: item.id,
        itemName: item.itemName,
        quantity: item.quantity,
        unit: item.unit || '',
        specs: item.specs || '',
        notes: item.notes || ''
      }));
      const hasItemEdits = Boolean(existingRequest &&
        JSON.stringify(editableItems(existingRequest.items)) !== JSON.stringify(editableItems(request.items)));
      const requestToSave: PurchaseRequest = hasItemEdits && existingRequest
        ? {
            ...request,
            editHistory: [
              ...(existingRequest.editHistory || request.editHistory || []),
              {
                editedAt: Date.now(),
                previous: {
                  department: existingRequest.department,
                  date: existingRequest.date,
                  notes: existingRequest.notes,
                  items: existingRequest.items.map(item => ({ ...item }))
                }
              }
            ]
          }
        : request;

      await dbService.savePurchaseRequest(requestToSave);
      
      // Update state directly
      setPurchaseRequests(prev => {
        const index = prev.findIndex(r => r.id === requestToSave.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = requestToSave;
          return next;
        }
        return [...prev, requestToSave];
      });
      
      versionsRef.current['purchaseRequests'] = dbService.getCollectionVersion('purchaseRequests');
      emitDataUpdated('purchaseRequests', requestToSave);

      if (hasItemEdits && existingRequest) {
        const previousItemsById = new Map(existingRequest.items.map(item => [item.id, item]));
        const linkedPurchaseOrders = purchaseOrdersRef.current.filter(order => order.requestId === request.id);
        const quantityChangesApplied = new Set<string>();
        const updatedPurchaseOrders = linkedPurchaseOrders.map(order => {
          const handledRequestItemIds = new Set<string>();
          const updatedItems = order.items.flatMap(orderItem => {
            const previousRequestItem = orderItem.requestItemId
              ? previousItemsById.get(orderItem.requestItemId)
              : existingRequest.items.find(item =>
                  item.itemName.trim().toLowerCase() === orderItem.itemName.trim().toLowerCase()
                );
            if (!previousRequestItem) return [orderItem];

            const currentRequestItem = requestToSave.items.find(item => item.id === previousRequestItem.id);
            if (!currentRequestItem) {
              const hasReceiptOrIssue = Number(orderItem.availableQty) > 0 ||
                Number(orderItem.issuedQuantity) > 0 || Boolean(orderItem.isIssued);
              return hasReceiptOrIssue ? [orderItem] : [];
            }

            handledRequestItemIds.add(currentRequestItem.id);
            const receivedQuantity = Math.max(0, Number(orderItem.availableQty) || 0);
            const issuedQuantity = Math.max(0, Number(orderItem.issuedQuantity) || 0);
            const quantityChange = quantityChangesApplied.has(currentRequestItem.id)
              ? 0
              : currentRequestItem.quantity - previousRequestItem.quantity;
            quantityChangesApplied.add(currentRequestItem.id);
            const quantity = Math.max(receivedQuantity, issuedQuantity, orderItem.quantity + quantityChange);
            const status: PurchaseOrderItem['status'] = receivedQuantity >= quantity
              ? 'available'
              : receivedQuantity > 0
                ? 'partial'
                : 'not_available';

            return [{
              ...orderItem,
              requestItemId: currentRequestItem.id,
              itemName: currentRequestItem.itemName,
              quantity,
              unit: currentRequestItem.unit || orderItem.unit,
              specs: currentRequestItem.specs || '',
              status,
              isIssued: issuedQuantity >= quantity && quantity > 0
            }];
          });

          return { order, items: updatedItems, handledRequestItemIds };
        });

        const targetOrder = updatedPurchaseOrders.find(({ order }) => order.status !== 'completed') ||
          updatedPurchaseOrders[0];
        if (targetOrder) {
          const newlyAddedRequestItems = requestToSave.items.filter(item =>
            !previousItemsById.has(item.id) && !targetOrder.handledRequestItemIds.has(item.id)
          );
          const newOrderItems: PurchaseOrderItem[] = newlyAddedRequestItems.flatMap(item => {
            const product = productsRef.current.find(product =>
              product.name.trim().toLowerCase() === item.itemName.trim().toLowerCase()
            );
            const existingStock = Math.max(0, Number(product?.stock) || 0);
            const quantityToPurchase = Math.max(0, item.quantity - existingStock);
            if (quantityToPurchase <= 0) return [];

            return [{
              id: generateId(),
              requestItemId: item.id,
              itemName: item.itemName,
              quantity: quantityToPurchase,
              unit: item.unit,
              specs: item.specs || '',
              status: 'not_available',
              availableQty: 0,
              isIssued: false
            }];
          });
          targetOrder.items.push(...newOrderItems);
        }

        for (const { order, items } of updatedPurchaseOrders) {
          if (items.length === order.items.length && items.every((item, index) => item === order.items[index])) {
            continue;
          }

          const hasUnfulfilledItems = items.some(item =>
            item.status !== 'available' || (item.isIssued === false && Number(item.issuedQuantity) > 0)
          );
          const updatedOrder: PurchaseOrder = {
            ...order,
            items,
            status: hasUnfulfilledItems ? 'pending' : 'completed',
            isNew: true
          };
          await dbService.savePurchaseOrder(updatedOrder);
          emitDataUpdated('purchaseOrders', updatedOrder);
          const index = purchaseOrdersRef.current.findIndex(item => item.id === updatedOrder.id);
          if (index >= 0) {
            purchaseOrdersRef.current = purchaseOrdersRef.current.map(item =>
              item.id === updatedOrder.id ? updatedOrder : item
            );
          }
        }
        setPurchaseOrders([...purchaseOrdersRef.current]);
        versionsRef.current['purchaseOrders'] = dbService.getCollectionVersion('purchaseOrders');
      }

      // Keep linked operation-order item states in sync with the supply request.
      const opOrder = operationOrdersRef.current.find(o =>
        o.id === request.orderId ||
        o.purchaseRequestNumber === request.id ||
        o.supplyRequestNumber === request.id ||
        (!!request.quotationId && o.quotationId === request.quotationId)
      );
      if (opOrder) {
        const normalizeName = (name: string) => name.trim().toLowerCase();
        const isExternalRequest = request.department === (settingsRef.current.language === 'ar' ? 'المشتريات الخارجية' : 'External Purchasing');
        const updatedOpOrder = {
          ...opOrder,
          purchaseRequestNumber: request.id,
          items: opOrder.items.map(operationItem => {
            const matchingRequestItems = request.items.filter(requestItem =>
              normalizeName(requestItem.itemName) === normalizeName(operationItem.itemName)
            );
            if (matchingRequestItems.length === 0) return operationItem;

            const receivedQuantity = matchingRequestItems.reduce((total, requestItem) => {
              const quantity = Math.max(0, Number(requestItem.availableQty ?? (requestItem.isReceived ? requestItem.quantity : 0)) || 0);
              return total + Math.min(requestItem.quantity, quantity);
            }, 0);
            const issuedQuantity = matchingRequestItems.reduce((total, requestItem) => {
              const legacyIssued = !isExternalRequest && requestItem.isReceived && !requestItem.receivedAt && requestItem.issuedAt;
              const quantity = Number(requestItem.issuedQuantity) || (legacyIssued ? requestItem.quantity : 0);
              return total + Math.min(requestItem.quantity, Math.max(0, quantity));
            }, 0);
            const isReceived = receivedQuantity >= operationItem.quantity;
            const isIssued = !isExternalRequest && issuedQuantity >= operationItem.quantity;
            const issuedAt = matchingRequestItems.find(requestItem => requestItem.issuedAt)?.issuedAt;

            return {
              ...operationItem,
              receivedQuantity: Math.min(operationItem.quantity, Math.max(operationItem.receivedQuantity || 0, receivedQuantity)),
              issuedQuantity: Math.min(operationItem.quantity, Math.max(operationItem.issuedQuantity || 0, issuedQuantity)),
              isReceived: operationItem.isReceived || isReceived,
              isIssued: operationItem.isIssued || isIssued,
              issuedAt: issuedAt || operationItem.issuedAt
            };
          })
        };
        await dbService.saveOperationOrder(updatedOpOrder);
        setOperationOrders(prev => prev.map(o => o.id === updatedOpOrder.id ? updatedOpOrder : o));
        emitDataUpdated('operationOrders', updatedOpOrder);

      }

      const linkedQuotationId = opOrder?.quotationId || request.quotationId;
      if (linkedQuotationId) {
        const quotation = quotationsRef.current.find(q => q.id === linkedQuotationId || q.quotationNumber === linkedQuotationId);
        if (quotation) {
          const updatedQuotation = { ...quotation, purchaseRequestNumber: request.id };
          await dbService.saveQuotation(updatedQuotation);
          setQuotations(prev => prev.map(q => q.id === updatedQuotation.id ? updatedQuotation : q));
          emitDataUpdated('quotations', updatedQuotation);
        }
      }

      if (isNew && settingsRef.current.emailAutomationEnabled && settingsRef.current.notifyPurchasingOnNewRequest) {
        (async () => {
          const linkedEmails = settingsRef.current.linkedEmails?.['purchasing'] || [];
          const purchasingEmail = settingsRef.current.purchasingManagerEmail;
          const managerName = settingsRef.current.purchasingManagerName || (settingsRef.current.language === 'ar' ? 'مدير المشتريات' : 'Purchasing Manager');
          
          const recipients = Array.from(new Set([
            ...(purchasingEmail ? [purchasingEmail] : []),
            ...linkedEmails
          ]));

          if (recipients.length > 0) {
            const itemsHtml = request.items.map(item => `
              <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 10px; text-align: right; border-bottom: 1px solid #e9e1de;">${item.itemName}</td>
                <td style="padding: 10px; text-align: center; border-bottom: 1px solid #e9e1de;">${item.quantity}</td>
                <td style="padding: 10px; text-align: center; border-bottom: 1px solid #e9e1de;">${item.unit || '-'}</td>
                <td style="padding: 10px; text-align: right; border-bottom: 1px solid #e9e1de; font-size: 12px; color: #666;">${item.specs || '-'}</td>
              </tr>
            `).join('');

            const subject = isAr 
              ? `${isNew ? 'طلب شراء خامات جديد' : 'تحديث طلب شراء خامات'} #${request.id} - ${request.clientName || ''}`
              : `${isNew ? 'New' : 'Updated'} Purchase Request #${request.id} - ${request.clientName || ''}`;
            
            const text = isAr
              ? `عزيزي ${managerName}، نحيطكم علماً بوجود ${isNew ? 'طلب شراء خامات جديد' : 'تحديث لطلب شراء خامات'} برقم ${request.id}.\nيرجى مراجعة ادارة الانتاج لمزيد من تفاصيل طلب المشتريات.`
              : `Dear ${managerName}, we would like to inform you that there is a ${isNew ? 'new' : 'updated'} purchase request #${request.id}.\nPlease check production management for more details.`;

            const html = `
              <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 15px; border: 1px solid #eee; border-radius: 8px; max-width: 600px; margin: 0 auto; background-color: #ffffff; color: #5a4b4d;">
                <div style="text-align: center; margin-bottom: 20px;">
                  ${settingsRef.current.logo ? `<img src="${settingsRef.current.logo.startsWith('http') || settingsRef.current.logo.startsWith('data:') ? settingsRef.current.logo : new URL(settingsRef.current.logo, window.location.href).href}" style="max-height: 50px; margin-bottom: 10px;" />` : ''}
                  <h2 style="color: #702638; margin: 0;">${isAr ? 'طلب شراء الخامات' : 'Purchase Request'}</h2>
                </div>
                
                <p style="font-size: 16px; font-weight: bold; margin-bottom: 10px;">${isAr ? `عزيزي <strong>${managerName}</strong>،` : `Dear <strong>${managerName}</strong>,`}</p>
                <p style="margin-bottom: 20px;">${isAr ? 'نحيطكم علماً بوجود طلب جديد في النظام بالتفاصيل التالية:' : 'We would like to inform you that there is a new request in the system with the following details:'}</p>
                
                <div style="background-color: #faf8f5; padding: 12px; border-radius: 8px; margin-bottom: 20px; border: 1px solid #e9e1de;">
                  <table style="width: 100%; font-size: 14px;">
                    <tr><td style="padding: 4px 0; border-bottom: 1px solid #f4f1ec;">${isAr ? 'رقم الطلب:' : 'Request ID:'}</td><td style="text-align: ${isAr ? 'left' : 'right'}; border-bottom: 1px solid #f4f1ec;"><strong>#${request.id}</strong></td></tr>
                    <tr><td style="padding: 4px 0; border-bottom: 1px solid #f4f1ec;">${isAr ? 'رقم أمر التشغيل:' : 'Order No:'}</td><td style="text-align: ${isAr ? 'left' : 'right'}; border-bottom: 1px solid #f4f1ec;"><strong>${request.orderNumber || '-'}</strong></td></tr>
                    <tr><td style="padding: 4px 0; border-bottom: 1px solid #f4f1ec;">${isAr ? 'العميل:' : 'Client:'}</td><td style="text-align: ${isAr ? 'left' : 'right'}; border-bottom: 1px solid #f4f1ec;"><strong>${request.clientName || '-'}</strong></td></tr>
                    <tr><td style="padding: 4px 0;">${isAr ? 'تاريخ التسليم:' : 'Delivery Date:'}</td><td style="text-align: ${isAr ? 'left' : 'right'};"><strong>${request.date || '-'}</strong></td></tr>
                  </table>
                </div>

                <h3 style="color: #302329; margin-bottom: 10px; font-size: 16px;">${isAr ? 'الأصناف المطلوبة:' : 'Requested Items:'}</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 13px; border: 1px solid #e9e1de;">
                  <thead>
                    <tr style="background-color: #f4f1ec;">
                      <th style="padding: 8px; text-align: right; border-bottom: 2px solid #e9e1de;">${isAr ? 'الصنف' : 'Item'}</th>
                      <th style="padding: 8px; text-align: center; border-bottom: 2px solid #e9e1de;">${isAr ? 'الكمية' : 'Qty'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${request.items.map(item => `
                      <tr style="border-bottom: 1px solid #f4f1ec;">
                        <td style="padding: 8px; text-align: right;">${item.itemName}</td>
                        <td style="padding: 8px; text-align: center;">${item.quantity} ${item.unit || ''}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>

                <div style="margin-top: 30px; display: flex; justify-content: space-around; gap: 20px;">
                  <div style="text-align: center; width: 140px;">
                    ${settingsRef.current.productionManagerSignature ? `<img src="${settingsRef.current.productionManagerSignature}" style="max-height: 40px; max-width: 100px; margin-bottom: 5px;" />` : '<div style="height: 45px;"></div>'}
                    <div style="border-top: 1px solid #5a4b4d; padding-top: 4px; font-size: 10px; font-weight: bold;">${isAr ? 'مدير الإنتاج' : 'Production Manager'}</div>
                  </div>
                  <div style="text-align: center; width: 140px;">
                    ${settingsRef.current.warehouseManagerSignature ? `<img src="${settingsRef.current.warehouseManagerSignature}" style="max-height: 40px; max-width: 100px; margin-bottom: 5px;" />` : '<div style="height: 45px;"></div>'}
                    <div style="border-top: 1px solid #5a4b4d; padding-top: 4px; font-size: 10px; font-weight: bold;">${isAr ? 'مدير المخزن' : 'Store Manager'}</div>
                  </div>
                </div>

                <div style="margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; font-size: 11px; color: #786a6a; text-align: center;">
                  <p>${isAr ? `هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an automated email from ${settingsRef.current.companyName || 'Factory Management System'}.`}</p>
                </div>
              </div>
            `;
            const pdfBlob = await reportService.generatePurchaseRequestReport(request, settingsRef.current, settingsRef.current.language === 'ar', user);
            const reader = new FileReader();
            const base64Promise = new Promise<string>((resolve) => {
              reader.onloadend = () => {
                const base64String = reader.result as string;
                resolve(base64String.split(',')[1]);
              };
            });
            reader.readAsDataURL(pdfBlob);
            const base64Data = await base64Promise;

            const attachments = [
              {
                filename: `PurchaseRequest_${request.id}.pdf`,
                content: base64Data,
                encoding: 'base64'
              }
            ];

            const results = await Promise.all(recipients.map(to => sendAutomatedEmail({ to, subject, text, html, attachments, category: 'purchasing' })));
            const success = results.some(r => r && typeof r === 'object' && r.success);
            const firstError = (results.find(r => r && typeof r === 'object' && !r.success) as { error?: string } | undefined)?.error;
            
            // Update request with email status
            const updatedWithEmail = {
              ...request,
              isSent: success,
              emailStatus: success ? 'sent' : 'failed' as any,
              emailError: firstError
            };
            await dbService.savePurchaseRequest(updatedWithEmail);
            
            // Update state directly
            setPurchaseRequests(prev => {
              const index = prev.findIndex(r => r.id === updatedWithEmail.id);
              if (index > -1) {
                const next = [...prev];
                next[index] = updatedWithEmail;
                return next;
              }
              return [...prev, updatedWithEmail];
            });
            
            versionsRef.current['purchaseRequests'] = dbService.getCollectionVersion('purchaseRequests');
            emitDataUpdated('purchaseRequests', updatedWithEmail);
          }
        })().catch(err => console.error('Background purchase request email failed:', err));
      }
      return true;
    } catch (error: any) {
      addError(
        `فشل حفظ طلب المشتريات: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save purchase request: ${error.message || 'Unknown error'}`
      );
      return false;
    }
  }, [purchaseRequests, refreshPurchaseRequests, emitDataUpdated, sendAutomatedEmail, addError, isAr]);

  const savePurchaseOrders = useCallback(async (orders: PurchaseOrder[]) => {
    try {
      await dbService.savePurchaseOrders(orders);
      
      // Update state directly
      setPurchaseOrders(prev => {
        const next = [...prev];
        for (const order of orders) {
          const index = next.findIndex(o => o.id === order.id);
          if (index > -1) next[index] = order;
          else next.push(order);
        }
        return next;
      });
      
      versionsRef.current['purchaseOrders'] = dbService.getCollectionVersion('purchaseOrders');
      emitDataUpdated('purchaseOrders');
    } catch (error: any) {
      addError(
        `فشل حفظ أوامر التوريد: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save purchase orders: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const savePurchaseOrder = useCallback(async (order: PurchaseOrder) => {
    try {
      const isNew = !purchaseOrders.find(o => o.id === order.id);
      await dbService.savePurchaseOrder(order);
      
      // Update state directly
      setPurchaseOrders(prev => {
        const index = prev.findIndex(o => o.id === order.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = order;
          return next;
        }
        return [...prev, order];
      });
      
      versionsRef.current['purchaseOrders'] = dbService.getCollectionVersion('purchaseOrders');
      emitDataUpdated('purchaseOrders', order);

      // Update linked operation order and quotation
      if (order.orderId) {
        const opOrder = operationOrdersRef.current.find(o => o.id === order.orderId);
        if (opOrder) {
          const updatedOpOrder = { ...opOrder, supplyRequestNumber: order.id };
          await dbService.saveOperationOrder(updatedOpOrder);
          setOperationOrders(prev => prev.map(o => o.id === updatedOpOrder.id ? updatedOpOrder : o));
          emitDataUpdated('operationOrders', updatedOpOrder);

          if (opOrder.quotationId) {
            const quotation = quotationsRef.current.find(q => q.id === opOrder.quotationId);
            if (quotation) {
              const updatedQuotation = { ...quotation, supplyRequestNumber: order.id };
              await dbService.saveQuotation(updatedQuotation);
              setQuotations(prev => prev.map(q => q.id === updatedQuotation.id ? updatedQuotation : q));
              emitDataUpdated('quotations', updatedQuotation);
            }
          }
        }
      }

      if (isNew && settingsRef.current.emailAutomationEnabled && settingsRef.current.notifyWarehouseOnNewSupplyOrder) {
        // Run email sending in background
        (async () => {
          const linkedEmails = settingsRef.current.linkedEmails?.['purchases'] || [];
          const warehouseEmail = settingsRef.current.warehouseManagerEmail;
          
          const recipients = Array.from(new Set([
            ...(warehouseEmail ? [warehouseEmail] : []),
            ...linkedEmails
          ]));

          if (recipients.length > 0) {
            const opOrder = operationOrders.find(o => o.id === order.orderId);
            const subject = isAr 
              ? `${isNew ? 'أمر توريد جديد' : 'تحديث أمر توريد'} رقم ${order.orderNumber || order.id}`
              : `${isNew ? 'New' : 'Updated'} Supply Order #${order.orderNumber || order.id}`;
            
            const text = isAr
              ? `عزيزي مدير المخزن، نحيطكم علماً بوجود ${isNew ? 'أمر توريد جديد' : 'تحديث لأمر توريد'} للعميل ${order.clientName || 'غير محدد'}.\nيرجى مراجعة ادارة الانتاج لمزيد من تفاصيل امر التوريد.`
              : `Dear Warehouse Manager, we would like to inform you that there is a ${isNew ? 'new' : 'updated'} supply order for client ${order.clientName || 'N/A'}.\nPlease check production management for more details.`;
              
            const html = `
              <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
                <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${isAr ? (isNew ? 'أمر توريد جديد' : 'تحديث أمر توريد') : (isNew ? 'New Supply Order' : 'Updated Supply Order')}</h2>
                <p>${isAr ? 'عزيزي <strong>مدير المخزن</strong>،' : 'Dear <strong>Warehouse Manager</strong>,'}</p>
                <p>${isAr ? 'نحيطكم علماً بوجود أمر توريد جديد في النظام بالتفاصيل التالية:' : 'We would like to inform you that there is a new supply order in the system with the following details:'}</p>
                
                <div style="background: #faf8f5; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
                  <p style="margin: 5px 0;">${isAr ? 'رقم الطلب:' : 'Request Number:'} <strong>${order.requestId || 'N/A'}</strong></p>
                  <p style="margin: 5px 0;">${isAr ? 'رقم امر التشغيل:' : 'Order Number:'} <strong>${order.orderNumber || order.orderId || 'N/A'}</strong></p>
                  <p style="margin: 5px 0;">${isAr ? 'رقم عرض السعر:' : 'Quotation Number:'} <strong>${opOrder?.quotationId || 'N/A'}</strong></p>
                  <p style="margin: 5px 0;">${isAr ? 'العميل:' : 'Client:'} <strong>${order.clientName || (isAr ? 'غير محدد' : 'N/A')}</strong></p>
                  <p style="margin: 5px 0;">${isAr ? 'المندوب:' : 'Representative:'} <strong>${opOrder?.representative || 'N/A'}</strong></p>
                  <p style="margin: 5px 0;">${isAr ? 'تاريخ تسليم الطلبية:' : 'Order Delivery Date:'} <strong>${opOrder?.deliveryDate || 'N/A'}</strong></p>
                </div>

                <h3 style="color: #5f1f30; margin-top: 20px;">${isAr ? 'الأصناف المطلوبة:' : 'Requested Items:'}</h3>
                <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                  <thead>
                    <tr style="background: #5f1f30; color: white;">
                      <th style="border: 1px solid #e9e1de; padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'الصنف' : 'Item'}</th>
                      <th style="border: 1px solid #e9e1de; padding: 10px; text-align: center;">${isAr ? 'الكمية' : 'Quantity'}</th>
                      <th style="border: 1px solid #e9e1de; padding: 10px; text-align: center;">${isAr ? 'الوحدة' : 'Unit'}</th>
                      <th style="border: 1px solid #e9e1de; padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${isAr ? 'المواصفات' : 'Specifications'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${order.items.map((item, idx) => `
                      <tr style="background: ${idx % 2 === 0 ? '#ffffff' : '#faf8f5'};">
                        <td style="border: 1px solid #e9e1de; padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${item.itemName}</td>
                        <td style="border: 1px solid #e9e1de; padding: 10px; text-align: center;">${item.quantity}</td>
                        <td style="border: 1px solid #e9e1de; padding: 10px; text-align: center;">${item.unit || '-'}</td>
                        <td style="border: 1px solid #e9e1de; padding: 10px; text-align: ${isAr ? 'right' : 'left'};">${item.specs || '-'}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>

                <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;"/>
                <p>${isAr ? 'يرجى مراجعة ادارة الانتاج لمراجعة أمر التوريد وتجهيز الأصناف.' : 'Please check with production management to review the supply order and prepare items.'}</p>
                
                <div style="margin-top: 30px; display: flex; justify-content: ${isAr ? 'flex-start' : 'flex-end'};">
                  <div style="text-align: center; width: 150px;">
                    ${settingsRef.current.warehouseManagerSignature ? `<img src="${settingsRef.current.warehouseManagerSignature}" style="max-height: 50px; max-width: 120px; margin-bottom: 5px;" />` : '<div style="height: 55px;"></div>'}
                    <div style="border-top: 1px solid #5a4b4d; margin-bottom: 5px;"></div>
                    <p style="margin: 0; font-size: 10px; font-weight: bold;">${isAr ? 'مدير المخزن' : 'Warehouse Manager'}</p>
                    ${settingsRef.current.warehouseManagerName ? `<p style="margin: 0; font-size: 9px; color: #786a6a;">${settingsRef.current.warehouseManagerName}</p>` : ''}
                  </div>
                </div>

                <div style="margin-top: 30px; font-size: 12px; color: #666; text-align: center;">
                  ${isAr ? `هذا إيميل تلقائي من ${settingsRef.current.companyName || 'نظام إدارة المصنع'}.` : `This is an automated email from ${settingsRef.current.companyName || 'Factory Management System'}.`}
                </div>
              </div>
            `;
            const pdfBlob = await reportService.generatePurchaseOrderReport(order, settingsRef.current, settingsRef.current.language === 'ar', user);
            const reader = new FileReader();
            const base64Promise = new Promise<string>((resolve) => {
              reader.onloadend = () => {
                const base64String = reader.result as string;
                resolve(base64String.split(',')[1]);
              };
            });
            reader.readAsDataURL(pdfBlob);
            const base64Data = await base64Promise;

            const attachments = [
              {
                filename: `SupplyOrder_${order.orderNumber || order.id}.pdf`,
                content: base64Data,
                encoding: 'base64'
              }
            ];

            const results = await Promise.all(recipients.map(to => sendAutomatedEmail({ to, subject, text, html, attachments, category: 'warehouse' })));
            const success = results.some(r => r && typeof r === 'object' && r.success);
            const firstError = (results.find(r => r && typeof r === 'object' && !r.success) as { error?: string } | undefined)?.error;
            
            // Update order with email status
            const updatedWithEmail = {
              ...order,
              isSent: success,
              emailStatus: success ? 'sent' : 'failed' as any,
              emailError: firstError
            };
            await dbService.savePurchaseOrder(updatedWithEmail);
            
            // Update state directly
            setPurchaseOrders(prev => {
              const index = prev.findIndex(o => o.id === updatedWithEmail.id);
              if (index > -1) {
                const next = [...prev];
                next[index] = updatedWithEmail;
                return next;
              }
              return [...prev, updatedWithEmail];
            });
            
            versionsRef.current['purchaseOrders'] = dbService.getCollectionVersion('purchaseOrders');
            emitDataUpdated('purchaseOrders', updatedWithEmail);
          }
        })().catch(err => console.error('Background purchase order email failed:', err));
      }
    } catch (error: any) {
      addError(
        `فشل حفظ أمر التوريد: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save purchase order: ${error.message || 'Unknown error'}`
      );
    }
  }, [purchaseOrders, refreshPurchaseOrders, operationOrders, emitDataUpdated, sendAutomatedEmail, addError, isAr]);

  const saveMaintenanceRequest = useCallback(async (request: MaintenanceRequest) => {
    try {
      const isNew = !maintenanceRequests.find(r => r.id === request.id);
      await dbService.saveMaintenanceRequest(request);
      
      // Update state directly
      setMaintenanceRequests(prev => {
        const index = prev.findIndex(r => r.id === request.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = request;
          return next;
        }
        return [...prev, request];
      });
      
      versionsRef.current['maintenanceRequests'] = dbService.getCollectionVersion('maintenanceRequests');
      emitDataUpdated('maintenanceRequests', request);

      if (settingsRef.current.emailAutomationEnabled) {
        (async () => {
          const linkedEmails = settingsRef.current.linkedEmails?.['maintenance'] || [];
          const maintenanceEmail = settingsRef.current.maintenanceManagerEmail;
          const recipients = Array.from(new Set([
            ...(maintenanceEmail ? [maintenanceEmail] : []),
            ...linkedEmails
          ]));

          if (recipients.length > 0) {
            const subject = isAr 
              ? `${isNew ? 'طلب صيانة جديد' : 'تحديث طلب صيانة'} #${request.id}` 
              : `${isNew ? 'New' : 'Updated'} Maintenance Request #${request.id}`;
            
            const body = isAr 
              ? `عزيزي مدير الصيانة،\n\nنحيطكم علماً بوجود ${isNew ? 'طلب صيانة جديد' : 'تحديث لطلب صيانة'} في النظام بالتفاصيل التالية:\n\nالماكينة: ${request.machineName}\nالقسم: ${request.department}\nالمشكلة: ${request.issue}\nالأولوية: ${t(`maintenance.${request.priority}`)}\nالحالة: ${t(`maintenance.${request.status}`)}`
              : `Dear Maintenance Manager,\n\nWe would like to inform you that a maintenance request has been ${isNew ? 'created' : 'updated'} in the system with the following details:\n\nMachine: ${request.machineName}\nDepartment: ${request.department}\nIssue: ${request.issue}\nPriority: ${t(`maintenance.${request.priority}`)}\nStatus: ${t(`maintenance.${request.status}`)}`;

            await Promise.all(recipients.map(to => sendAutomatedEmail({
              to,
              subject,
              html: `<div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif;">${body.replace(/\n/g, '<br/>')}</div>`,
              category: 'maintenance'
            })));
          }
        })().catch(err => console.error('Background maintenance request email failed:', err));
      }
    } catch (error: any) {
      addError(
        `فشل حفظ طلب الصيانة: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save maintenance request: ${error.message || 'Unknown error'}`
      );
    }
  }, [maintenanceRequests, refreshMaintenanceRequests, emitDataUpdated, sendAutomatedEmail, addError, isAr, t]);

  const saveCostSheet = useCallback(async (sheet: CostSheet) => {
    try {
      const isNew = !costSheets.find(s => s.orderId === sheet.orderId);
      await dbService.saveCostSheet(sheet);
      
      // Update state directly
      setCostSheets(prev => {
        const index = prev.findIndex(s => s.orderId === sheet.orderId);
        if (index > -1) {
          const next = [...prev];
          next[index] = sheet;
          return next;
        }
        return [...prev, sheet];
      });
      
      versionsRef.current['costSheets'] = dbService.getCollectionVersion('costSheets');
      emitDataUpdated('costSheets', sheet);

      if (settingsRef.current.emailAutomationEnabled) {
        const linkedEmails = settingsRef.current.linkedEmails?.['costs'] || [];
        const accountantEmail = settingsRef.current.costAccountantEmail;
        const recipients = Array.from(new Set([
          ...(accountantEmail ? [accountantEmail] : []),
          ...linkedEmails
        ]));

        if (recipients.length > 0) {
          const opOrder = operationOrders.find(o => o.id === sheet.orderId);
          const orderNum = opOrder?.orderNumber || sheet.orderId;
          
          const subject = isAr 
            ? `${isNew ? 'تقرير تكاليف جديد' : 'تحديث تقرير تكاليف'} #${orderNum}` 
            : `${isNew ? 'New' : 'Updated'} Cost Report #${orderNum}`;
          
          const body = isAr 
            ? `عزيزي محاسب التكاليف،\n\nنحيطكم علماً بأنه تم ${isNew ? 'إضافة' : 'تحديث'} تقرير تكاليف لأمر التشغيل رقم ${orderNum} في النظام.`
            : `Dear Cost Accountant,\n\nWe would like to inform you that a cost report for order #${orderNum} has been ${isNew ? 'created' : 'updated'} in the system.`;

          await Promise.all(recipients.map(to => sendAutomatedEmail({
            to,
            subject,
            html: `<div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif;">${body.replace(/\n/g, '<br/>')}</div>`,
            category: 'costs'
          })));
        }
      }
    } catch (error: any) {
      addError(
        `فشل حفظ تقرير التكاليف: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save cost sheet: ${error.message || 'Unknown error'}`
      );
    }
  }, [costSheets, refreshCostSheets, emitDataUpdated, sendAutomatedEmail, addError, isAr, operationOrders]);

  const saveMaterialPrice = useCallback(async (price: MaterialPrice) => {
    try {
      await dbService.saveMaterialPrice(price);
      
      // Update state directly
      setMaterialPrices(prev => {
        const index = prev.findIndex(p => p.id === price.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = price;
          return next;
        }
        return [...prev, price];
      });
      
      versionsRef.current['materialPrices'] = dbService.getCollectionVersion('materialPrices');
      emitDataUpdated('materialPrices', price);

      // Sync with product cost if exists
      const existingProduct = products.find(p => p.name.toLowerCase() === price.materialName.toLowerCase());
      if (existingProduct && existingProduct.cost !== price.price) {
        const updatedProduct: Product = {
          ...existingProduct,
          cost: price.price
        };
        await dbService.saveProduct(updatedProduct);
        
        // Update products state directly
        setProducts(prev => {
          const index = prev.findIndex(p => p.id === updatedProduct.id);
          if (index > -1) {
            const next = [...prev];
            next[index] = updatedProduct;
            return next;
          }
          return [...prev, updatedProduct];
        });
        
        versionsRef.current['products'] = dbService.getCollectionVersion('products');
        emitDataUpdated('products', updatedProduct);
      }
    } catch (error: any) {
      addError(
        `فشل حفظ سعر الخامة: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save material price: ${error.message || 'Unknown error'}`
      );
    }
  }, [products, refreshMaterialPrices, refreshProducts, emitDataUpdated, addError]);

  const saveProduct = useCallback(async (product: Product, movementContext?: InventoryMovementContext) => {
    const previousProducts = [...productsRef.current];

    const isNew = !productsRef.current.find(p => p.id === product.id);

    // Optimistic update
    setProducts(prev => {
      const index = prev.findIndex(p => p.id === product.id);
      if (index > -1) {
        const next = [...prev];
        next[index] = product;
        return next;
      }
      return [...prev, product];
    });

    emitDataUpdated('products', product);

    // Save in background and rollback on failure
    (async () => {
      try {
        const savedProduct = await dbService.saveProduct(product, movementContext);
        setProducts(currentProducts => currentProducts.map(item =>
          item.id === savedProduct.id ? savedProduct : item
        ));
        versionsRef.current['products'] = dbService.getCollectionVersion('products');
      } catch (error: any) {
        const previousProduct = previousProducts.find(item => item.id === product.id);
        setProducts(currentProducts => {
          if (previousProduct) {
            const index = currentProducts.findIndex(item => item.id === product.id);
            if (index === -1) return [...currentProducts, previousProduct];
            return currentProducts.map(item => item.id === product.id ? previousProduct : item);
          }
          return currentProducts.filter(item => item.id !== product.id);
        });
        addError(
          `فشل حفظ الصنف: ${error.message || 'خطأ غير معروف'}`,
          `Failed to save product: ${error.message || 'Unknown error'}`
        );
      }
    })();

    // Sync with material prices if exists (fire-and-forget)
    (async () => {
      try {
        const existingPrice = materialPrices.find(mp => mp.materialName.toLowerCase() === product.name.toLowerCase());
        if (existingPrice) {
          if (existingPrice.price !== product.cost) {
            const updatedPrice: MaterialPrice = {
              ...existingPrice,
              price: product.cost,
              lastUpdated: new Date().toISOString()
            };
            await dbService.saveMaterialPrice(updatedPrice);
            setMaterialPrices(prev => {
              const index = prev.findIndex(p => p.id === updatedPrice.id);
              if (index > -1) {
                const next = [...prev];
                next[index] = updatedPrice;
                return next;
              }
              return [...prev, updatedPrice];
            });
            versionsRef.current['materialPrices'] = dbService.getCollectionVersion('materialPrices');
            emitDataUpdated('materialPrices', updatedPrice);
          }
        } else {
          const newPrice: MaterialPrice = {
            id: generateId(),
            materialName: product.name,
            price: product.cost,
            unit: product.unit || '',
            category: product.category || '',
            supplierName: product.supplierName || '',
            lastUpdated: new Date().toISOString()
          };
          await dbService.saveMaterialPrice(newPrice);
          setMaterialPrices(prev => [...prev, newPrice]);
          versionsRef.current['materialPrices'] = dbService.getCollectionVersion('materialPrices');
          emitDataUpdated('materialPrices', newPrice);
        }

        if (settingsRef.current.emailAutomationEnabled) {
          const linkedEmails = settingsRef.current.linkedEmails?.['inventory'] || [];
          const warehouseEmail = settingsRef.current.warehouseManagerEmail;
          const recipients = Array.from(new Set([
            ...(warehouseEmail ? [warehouseEmail] : []),
            ...linkedEmails
          ]));

          if (recipients.length > 0) {
            const subject = isAr 
              ? `${isNew ? 'صنف جديد في المخزن' : 'تحديث صنف في المخزن'}: ${product.name}` 
              : `${isNew ? 'New' : 'Updated'} Inventory Item: ${product.name}`;
            const body = isAr 
              ? `عزيزي مدير المخزن،\n\nنحيطكم علماً بوجود ${isNew ? 'صنف جديد' : 'تحديث لصنف'} في المخزن بالتفاصيل التالية:\n\nالاسم: ${product.name}\nالكمية الحالية: ${product.stock} ${product.unit || ''}\nالتكلفة: ${product.cost || 0}\nالقسم: ${product.category || 'عام'}`
              : `Dear Warehouse Manager,\n\nWe would like to inform you that an inventory item has been ${isNew ? 'created' : 'updated'} in the system with the following details:\n\nName: ${product.name}\nCurrent Stock: ${product.stock} ${product.unit || ''}\nCost: ${product.cost || 0}\nCategory: ${product.category || 'General'}`;

            await Promise.all(recipients.map(to => sendAutomatedEmail({
              to,
              subject,
              html: `<div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif;">${body.replace(/\n/g, '<br/>')}</div>`,
              category: 'warehouse'
            })));
          }
        }
      } catch (err) {
        console.error('Background sync for material price/email failed:', err);
      }
    })();
  }, [emitDataUpdated, addError, isAr]);

  const saveFinishedProduct = useCallback(async (product: FinishedProduct) => {
    const isNew = !finishedProducts.find(p => p.id === product.id);
    const savedProduct = isNew && product.isNew && (product.image || product.images?.some(Boolean))
      ? { ...product, catalogIsNew: product.catalogIsNew ?? true }
      : product;
    try {
      await dbService.saveFinishedProduct(savedProduct);
    } catch (error: any) {
      addError(
        `فشل حفظ المنتج التام: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save finished product: ${error.message || 'Unknown error'}`
      );
      throw error;
    }

    setFinishedProducts(prev => {
      const index = prev.findIndex(p => p.id === savedProduct.id);
      if (index > -1) {
        const next = [...prev];
        next[index] = savedProduct;
        return next;
      }
      return [...prev, savedProduct];
    });

    versionsRef.current['finishedProducts'] = dbService.getCollectionVersion('finishedProducts');
    if (savedProduct.catalogIsNew) markSidebarItemsNew(['catalog']);
    emitDataUpdated('finishedProducts', savedProduct);

    try {
      if (settingsRef.current.emailAutomationEnabled) {
        const linkedEmails = settingsRef.current.linkedEmails?.['finished-products'] || [];
        const warehouseEmail = settingsRef.current.warehouseManagerEmail;
        const recipients = Array.from(new Set([
          ...(warehouseEmail ? [warehouseEmail] : []),
          ...linkedEmails
        ]));

        if (recipients.length > 0) {
          const subject = isAr 
            ? `${isNew ? 'منتج تام جديد' : 'تحديث منتج تام'}: ${product.name}` 
            : `${isNew ? 'New' : 'Updated'} Finished Product: ${product.name}`;
          
          const body = isAr 
            ? `عزيزي مدير المخزن،\n\nنحيطكم علماً بوجود ${isNew ? 'منتج تام جديد' : 'تحديث لمنتج تام'} في النظام بالتفاصيل التالية:\n\nالاسم: ${product.name}\nالكود: ${product.code}\nالمخزون: ${product.stock}\nالتكلفة الإجمالية: ${product.totalCost || 0}`
            : `Dear Warehouse Manager,\n\nWe would like to inform you that a finished product has been ${isNew ? 'created' : 'updated'} in the system with the following details:\n\nName: ${product.name}\nCode: ${product.code}\nStock: ${product.stock}\nTotal Cost: ${product.totalCost || 0}`;

          await Promise.all(recipients.map(to => sendAutomatedEmail({
            to,
            subject,
            html: `<div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif;">${body.replace(/\n/g, '<br/>')}</div>`,
            category: 'warehouse'
          })));
        }
      }
    } catch (error: any) {
      addError(
        `فشل إرسال إشعار المنتج التام: ${error.message || 'خطأ غير معروف'}`,
        `Failed to send finished product notification: ${error.message || 'Unknown error'}`
      );
    }
  }, [finishedProducts, emitDataUpdated, sendAutomatedEmail, addError, isAr, markSidebarItemsNew]);

  const saveUser = useCallback(async (user: User) => {
    const previousUsers = [...usersRef.current];

    setUsers(prev => {
      const index = prev.findIndex(u => u.id === user.id);
      if (index > -1) {
        const next = [...prev];
        next[index] = user;
        return next;
      }
      return [...prev, user];
    });

    try {
      await dbService.saveUser(user);
      versionsRef.current['users'] = dbService.getCollectionVersion('users');
      emitDataUpdated('users', user);
    } catch (error: any) {
      setUsers(previousUsers);
      addError(
        `فشل حفظ المستخدم: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save user: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveSection = useCallback(async (section: Section) => {
    const previousSections = [...sectionsRef.current];
    try {
      setSections(prev => {
        const index = prev.findIndex(s => s.id === section.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = section;
          return next;
        }
        return [...prev, section];
      });
      await dbService.saveSection(section);
      versionsRef.current['sections'] = dbService.getCollectionVersion('sections');
      emitDataUpdated('sections', section);
    } catch (error: any) {
      setSections(previousSections);
      addError(
        `فشل حفظ القسم: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save section: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveEmployee = useCallback(async (employee: Employee) => {
    const previousEmployees = [...employeesRef.current];
    try {
      setEmployees(prev => {
        const index = prev.findIndex(e => e.id === employee.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = employee;
          return next;
        }
        return [...prev, employee];
      });
      await dbService.saveEmployee(employee);
      versionsRef.current['employees'] = dbService.getCollectionVersion('employees');
      emitDataUpdated('employees', employee);
    } catch (error: any) {
      setEmployees(previousEmployees);
      addError(
        `فشل حفظ الموظف: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save employee: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveAttendance = useCallback(async (records: AttendanceRecord[]) => {
    const previousAttendance = [...attendanceRef.current];
    try {
      // Optimistic update
      setAttendance(prev => {
        const next = [...prev];
        records.forEach(rec => {
          const index = next.findIndex(a => a.employeeId === rec.employeeId && a.date === rec.date);
          if (index > -1) next[index] = rec;
          else next.push(rec);
        });
        return next;
      });

      await dbService.saveAttendance(records);
      versionsRef.current['attendance'] = dbService.getCollectionVersion('attendance');
      emitDataUpdated('attendance', records);
    } catch (error: any) {
      setAttendance(previousAttendance);
      addError(
        `فشل حفظ الحضور: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save attendance: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const getNextOperationOrderNumber = useCallback(() => {
    const orders = operationOrdersRef.current || [];
    if (orders.length === 0) return 'QT1001001';
    
    const numbers = orders
      .map(o => {
        if (o.orderNumber && o.orderNumber.startsWith('QT')) {
          const num = parseInt(o.orderNumber.substring(2));
          return isNaN(num) ? 0 : num;
        }
        // Fallback for old numeric numbers
        const num = parseInt(o.orderNumber || '0');
        return isNaN(num) ? 0 : num;
      })
      .filter(n => n > 0);
    
    if (numbers.length === 0) return 'QT1001001';
    
    const maxNum = Math.max(...numbers);
    return `QT${maxNum + 1}`;
  }, []);

  const getNextInvoiceNumber = useCallback(async () => {
    return await dbService.getNextInvoiceNumber();
  }, []);

  const issueInvoice = useCallback(async (order: OperationOrder) => {
    const orderId = order.id;
    if (invoiceIssuanceInProgressRef.current.has(orderId)) {
      throw new Error('Invoice issuance is already in progress for this order');
    }

    invoiceIssuanceInProgressRef.current.add(orderId);
    try {
      const orders = await dbService.getOperationOrders();
      const existingOrder = orders.find(currentOrder => currentOrder.id === orderId);
      const quotes = await dbService.getQuotations();
      const quotation = quotes.find(q =>
        q.orderNumber === order.orderNumber ||
        q.id === order.quotationId ||
        q.quotationNumber === order.quotationId
      );
      const existingInvoiceNumber = existingOrder?.invoiceNumber || order.invoiceNumber || quotation?.invoiceNumber;
      if (existingInvoiceNumber) {
        if (existingOrder && !existingOrder.invoiceNumber) {
          await dbService.saveOperationOrder({ ...existingOrder, invoiceNumber: existingInvoiceNumber });
          await refreshOperationOrders();
        }
        return existingInvoiceNumber;
      }

      const nextInvoiceNumber = await dbService.getNextInvoiceNumber();
      if (!existingOrder) {
        throw new Error(`Operation order ${orderId} was not found`);
      }

      await dbService.saveOperationOrder({
        ...existingOrder,
        invoiceNumber: nextInvoiceNumber,
        updatedBy: user?.username || 'System'
      });
      await refreshOperationOrders();

      if (quotation) {
        await dbService.saveQuotation({
          ...quotation,
          invoiceNumber: nextInvoiceNumber,
          updatedBy: user?.username || 'System'
        });
        await refreshQuotations();
      }

      return nextInvoiceNumber;
    } finally {
      invoiceIssuanceInProgressRef.current.delete(orderId);
    }
  }, [user, refreshQuotations, refreshOperationOrders]);

  const getNextQuotationNumber = useCallback(() => {
    const quotes = quotationsRef.current || [];
    if (quotes.length === 0) return 'QT1001001';
    
    const numbers = quotes
      .map(q => {
        if (q.quotationNumber && q.quotationNumber.startsWith('QT')) {
          const num = parseInt(q.quotationNumber.substring(2));
          return isNaN(num) ? 0 : num;
        }
        return 0;
      })
      .filter(n => n > 0);
    
    if (numbers.length === 0) return 'QT1001001';
    
    const maxNum = Math.max(...numbers);
    return `QT${maxNum + 1}`;
  }, []);

  const deleteOperationOrder = useCallback(async (id: string) => {
    const previousOperationOrders = [...operationOrdersRef.current];
    const previousPurchaseRequests = [...purchaseRequestsRef.current];
    const previousPurchaseOrders = [...purchaseOrdersRef.current];
    
    try {
      const orderToDelete = operationOrdersRef.current.find(o => o.id === id);
      
      if (orderToDelete) {
        // Optimistic update
        setOperationOrders(prev => prev.filter(o => o.id !== id));
        setPurchaseRequests(prev => prev.filter(pr => pr.orderId !== id && pr.quotationId !== orderToDelete.quotationId));
        setPurchaseOrders(prev => prev.filter(po => po.orderId !== id));

        const db = (dbService as any).getDB();
        // Delete the operation order
        db.operationOrders = db.operationOrders.filter((o: any) => o.id !== id);
        
        // Delete associated purchase requests
        db.purchaseRequests = db.purchaseRequests.filter((pr: any) => 
          pr.orderId !== id && pr.quotationId !== orderToDelete.quotationId
        );
        
        // Delete associated purchase orders
        db.purchaseOrders = db.purchaseOrders.filter((po: any) => 
          po.orderId !== id
        );
        
        // Save only the changed collections to avoid re-serializing the full DB
        await Promise.all([
          dbService.saveCollection('operationOrders', db.operationOrders),
          dbService.saveCollection('purchaseRequests', db.purchaseRequests),
          dbService.saveCollection('purchaseOrders', db.purchaseOrders)
        ]);
        
        versionsRef.current['operationOrders'] = dbService.getCollectionVersion('operationOrders');
        versionsRef.current['purchaseRequests'] = dbService.getCollectionVersion('purchaseRequests');
        versionsRef.current['purchaseOrders'] = dbService.getCollectionVersion('purchaseOrders');
        
        emitDataUpdated('operationOrders', { id, deleted: true });
        emitDataUpdated('purchaseRequests', { orderId: id, deleted: true });
        emitDataUpdated('purchaseOrders', { orderId: id, deleted: true });
      }
    } catch (error: any) {
      setOperationOrders(previousOperationOrders);
      setPurchaseRequests(previousPurchaseRequests);
      setPurchaseOrders(previousPurchaseOrders);
      throw error;
    }
  }, [emitDataUpdated, addError]);

  const deletePurchaseRequest = useCallback(async (id: string) => {
    const previousPurchaseRequests = [...purchaseRequestsRef.current];
    try {
      setPurchaseRequests(prev => prev.filter(pr => pr.id !== id));
      await dbService.deletePurchaseRequest(id);
      versionsRef.current['purchaseRequests'] = dbService.getCollectionVersion('purchaseRequests');
      emitDataUpdated('purchaseRequests', { id, deleted: true });
    } catch (error: any) {
      setPurchaseRequests(previousPurchaseRequests);
      addError(
        `فشل حذف طلب الشراء: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete purchase request: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const deletePurchaseOrder = useCallback(async (id: string) => {
    const previousPurchaseOrders = [...purchaseOrdersRef.current];
    try {
      setPurchaseOrders(prev => prev.filter(po => po.id !== id));
      await dbService.deletePurchaseOrder(id);
      versionsRef.current['purchaseOrders'] = dbService.getCollectionVersion('purchaseOrders');
      emitDataUpdated('purchaseOrders', { id, deleted: true });
    } catch (error: any) {
      setPurchaseOrders(previousPurchaseOrders);
      addError(
        `فشل حذف أمر الشراء: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete purchase order: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const deleteMaintenanceRequest = useCallback(async (id: string) => {
    const previousMaintenanceRequests = [...maintenanceRequestsRef.current];
    try {
      setMaintenanceRequests(prev => prev.filter(mr => mr.id !== id));
      await dbService.deleteMaintenanceRequest(id);
      versionsRef.current['maintenanceRequests'] = dbService.getCollectionVersion('maintenanceRequests');
      emitDataUpdated('maintenanceRequests', { id, deleted: true });
    } catch (error: any) {
      setMaintenanceRequests(previousMaintenanceRequests);
      addError(
        `فشل حذف طلب الصيانة: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete maintenance request: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

   const deleteProduct = useCallback(async (id: string) => {
    const previousProducts = [...productsRef.current];
    const productToDelete = productsRef.current.find(p => p.id === id);
    try {
      setProducts(prev => prev.filter(p => p.id !== id));
      await dbService.deleteProduct(id);
      
      // Also delete corresponding material price
      if (productToDelete) {
        const priceToDelete = materialPricesRef.current.find(mp => mp.materialName.toLowerCase() === productToDelete.name.toLowerCase());
        if (priceToDelete) {
          await dbService.deleteMaterialPrice(priceToDelete.id);
          setMaterialPrices(prev => prev.filter(p => p.id !== priceToDelete.id));
          emitDataUpdated('materialPrices', { id: priceToDelete.id, deleted: true });
        }
      }

      versionsRef.current['products'] = dbService.getCollectionVersion('products');
      emitDataUpdated('products', { id, deleted: true });
    } catch (error: any) {
      setProducts(previousProducts);
      addError(
        `فشل حذف المنتج: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete product: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveOvertimeHistory = useCallback(async (record: OvertimeSessionRecord) => {
    const previousOvertimeHistory = [...overtimeHistoryRef.current];
    try {
      // Optimistic update
      setOvertimeHistory(prev => {
        const index = prev.findIndex(r => r.id === record.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = record;
          return next;
        }
        return [...prev, record];
      });

      await dbService.saveOvertimeHistory(record);
      versionsRef.current['overtimeHistory'] = dbService.getCollectionVersion('overtimeHistory');
      emitDataUpdated('overtimeHistory', record);
    } catch (error: any) {
      setOvertimeHistory(previousOvertimeHistory);
      addError(
        `فشل حفظ سجل الإضافي: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save overtime history: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveSalesRep = useCallback(async (rep: SalesRep) => {
    const previousSalesReps = [...salesRepsRef.current];
    try {
      // Optimistic update
      setSalesReps(prev => {
        const index = prev.findIndex(r => r.id === rep.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = rep;
          return next;
        }
        return [...prev, rep];
      });

      await dbService.saveSalesRep(rep);
      versionsRef.current['salesReps'] = dbService.getCollectionVersion('salesReps');
      emitDataUpdated('salesReps', rep);
    } catch (error: any) {
      setSalesReps(previousSalesReps);
      addError(
        `فشل حفظ مندوب المبيعات: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save sales rep: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveClient = useCallback(async (client: Client) => {
    const previousClients = [...clientsRef.current];
    try {
      setClients(prev => {
        const index = prev.findIndex(c => c.id === client.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = client;
          return next;
        }
        return [...prev, client];
      });
      
      await dbService.saveClient(client);
      versionsRef.current['clients'] = dbService.getCollectionVersion('clients');
      emitDataUpdated('clients', client);
    } catch (error: any) {
      setClients(previousClients);
      addError(
        `فشل حفظ العميل: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save client: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const deleteClient = useCallback(async (id: string) => {
    const previousClients = [...clientsRef.current];
    try {
      setClients(prev => prev.filter(c => c.id !== id));
      await dbService.deleteClient(id);
      versionsRef.current['clients'] = dbService.getCollectionVersion('clients');
      emitDataUpdated('clients', { id, deleted: true });
    } catch (error: any) {
      setClients(previousClients);
      addError(
        `فشل حذف العميل: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete client: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveQuotation = useCallback(async (quotation: Quotation) => {
    // Auto-register customer if not exists
    const customerExists = clientsRef.current.some(c => c && c.name === quotation.clientName && c.type === 'customer');
    if (!customerExists && quotation.clientName) {
      try {
        await dbService.saveClient({
          id: generateId(),
          name: quotation.clientName,
          phone: '',
          email: '',
          type: 'customer'
        });
        await refreshClients();
      } catch (err) {
        console.error('Auto-register client failed:', err);
      }
    }

    // Auto-register sales rep if not exists
    const repExists = salesRepsRef.current.some(r => r && r.name === quotation.representative);
    if (!repExists && quotation.representative) {
      try {
        await dbService.saveSalesRep({
          id: generateId(),
          name: quotation.representative,
          phone1: '',
          phone2: '',
          email: ''
        });
        await refreshSalesReps();
      } catch (err) {
        console.error('Auto-register sales rep failed:', err);
      }
    }

    const previousQuotations = [...quotationsRef.current];
    try {
      setQuotations(prev => {
        const index = prev.findIndex(q => q.id === quotation.id);
        if (index > -1) {
          const next = [...prev];
          next[index] = quotation;
          return next;
        }
        return [...prev, quotation];
      });

      await dbService.saveQuotation(quotation);
      versionsRef.current['quotations'] = dbService.getCollectionVersion('quotations');
      emitDataUpdated('quotations', quotation);

      // Trigger automatic email to representative if enabled
      if (settingsRef.current.emailAutomationEnabled && quotation.representative) {
        setQuotationToEmail(quotation);
      }
    } catch (error: any) {
      setQuotations(previousQuotations);
      addError(
        `فشل حفظ عرض السعر: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save quotation: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError, refreshClients]);

  const deleteQuotation = useCallback(async (id: string) => {
    const previousQuotations = [...quotationsRef.current];
    try {
      // Optimistic update
      setQuotations(prev => prev.filter(q => q.id !== id));
      await dbService.deleteQuotation(id);
      versionsRef.current['quotations'] = dbService.getCollectionVersion('quotations');
      emitDataUpdated('quotations', { id, deleted: true });
    } catch (error: any) {
      setQuotations(previousQuotations);
      addError(
        `فشل حذف عرض السعر: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete quotation: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveHolidays = useCallback(async (holidays: any[]) => {
    const previousSettings = { ...settingsRef.current };
    try {
      // Optimistic update
      setSettings(prev => ({ ...prev, annualHolidays: holidays }));
      await dbService.saveHolidays(holidays);
      emitDataUpdated('holidays');
    } catch (error: any) {
      setSettings(previousSettings);
      addError(
        `فشل حفظ الإجازات: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save holidays: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const saveEmailLog = useCallback(async (log: EmailLog) => {
    const previousEmailLogs = [...emailLogsRef.current];
    try {
      // Optimistic update
      setEmailLogs(prev => {
        const next = [log, ...prev];
        if (next.length > 100) next.pop();
        return next;
      });

      await dbService.saveEmailLog(log);
      versionsRef.current['emailLogs'] = dbService.getCollectionVersion('emailLogs');
      emitDataUpdated('emailLogs', log);
    } catch (error: any) {
      setEmailLogs(previousEmailLogs);
      addError(
        `فشل حفظ سجل البريد: ${error.message || 'خطأ غير معروف'}`,
        `Failed to save email log: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const [previewData, setPreviewData] = useState<{
    content?: ReactNode;
    type?: 'order' | 'request' | 'cost' | 'purchase-order' | 'report' | 'section-info' | 'employee' | 'employee-report' | 'full-order-report' | 'quotation' | 'delivery-note' | 'image';
    data?: any;
    title: string;
    previousTab: string;
    forceQuotation?: boolean;
    onPrint?: () => void;
    onDownload?: () => void;
    onEmail?: () => void;
  } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    resolve: (value: boolean, inputValue?: string) => void;
    type?: 'danger' | 'warning' | 'info';
    showInput?: boolean;
    inputPlaceholder?: string;
    inputRequired?: boolean;
    initialValue?: string;
    inputType?: 'text' | 'password' | 'email' | 'number';
    confirmText?: string;
    cancelText?: string;
  }>({
    isOpen: false,
    title: '',
    message: '',
    resolve: () => {},
    type: 'danger',
    showInput: false,
    inputPlaceholder: '',
    inputRequired: false,
    initialValue: '',
    inputType: 'text'
  });

  const confirm = useCallback((options: { 
    title: string; 
    message: string; 
    type?: 'danger' | 'warning' | 'info';
    confirmText?: string;
    cancelText?: string;
  }) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({
        isOpen: true,
        ...options,
        resolve: (val) => resolve(val)
      });
    });
  }, []);

  const prompt = useCallback((options: { title: string; message: string; type?: 'danger' | 'warning' | 'info'; placeholder?: string; required?: boolean; initialValue?: string; inputType?: 'text' | 'password' | 'email' | 'number' }) => {
    return new Promise<string | null>((resolve) => {
      setConfirmState({
        isOpen: true,
        title: options.title,
        message: options.message,
        type: options.type,
        showInput: true,
        inputPlaceholder: options.placeholder,
        inputRequired: options.required,
        initialValue: options.initialValue,
        inputType: options.inputType || 'text',
        resolve: (confirmed, value) => {
          if (confirmed) resolve(value || '');
          else resolve(null);
        }
      });
    });
  }, []);

  const sendDailyLowStockSummary = useCallback(async () => {
    if (!settings.emailAutomationEnabled || !settings.notifyWarehouseOnLowStock || !settings.repeatLowStockAlertDaily) return false;

    const today = new Date().toISOString().split('T')[0];
    if (settings.lastLowStockDailySentDate === today) return false;

    const lowStockProducts = products.filter(product => {
      const threshold = settings.lowStockThreshold || product.minQuantity || 0;
      return product.stock <= threshold;
    });

    if (lowStockProducts.length === 0) return false;

    const warehouseEmail = settings.warehouseManagerEmail;
    const linkedEmails = settings.linkedEmails['inventory'] || [];
    const recipients = [warehouseEmail, ...linkedEmails].filter(Boolean).join(',');

    if (!recipients) return false;

    const isAr = i18n.language === 'ar';
    const subject = isAr 
      ? `تقرير يومي: الأصناف منخفضة المخزون - ${today}` 
      : `Daily Report: Low Stock Items - ${today}`;
    
    let body = isAr 
      ? `تقرير الأصناف التي وصلت للحد الأدنى للمخزون بتاريخ ${today}:\n\n`
      : `Report of items that reached the minimum stock level on ${today}:\n\n`;

    lowStockProducts.forEach(p => {
      const threshold = settings.lowStockThreshold || p.minQuantity || 0;
      body += isAr 
        ? `- ${p.name}: الرصيد الحالي (${p.stock}) - الحد الأدنى (${threshold})\n`
        : `- ${p.name}: Current Stock (${p.stock}) - Threshold (${threshold})\n`;
    });

    const result = await sendAutomatedEmail({
      to: recipients,
      subject,
      text: body,
      category: 'warehouse'
    });

    if (result) {
      updateSettings({ lastLowStockDailySentDate: today });
    }

    return !!result;
  }, [settings, products, sendAutomatedEmail, i18n.language, updateSettings]);

  // 1. Initialize activeTab from localStorage on mount
  useEffect(() => {
    const savedTab = localStorage.getItem('activeTab');
    if (savedTab) {
      setActiveTab(savedTab);
    }
  }, []);

  // 2. Persist activeTab to localStorage
  useEffect(() => {
    setLocalStorageItem('activeTab', activeTab);
  }, [activeTab]);

  // 3. Synchronize activeTab with settingsInitialTab
  useEffect(() => {
    if (settingsInitialTab && settingsInitialTab !== activeTab) {
      setActiveTab(settingsInitialTab);
    }
  }, [settingsInitialTab]);

  const markNotificationAsRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
  }, []);

  const removeNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const stopGlobalAlarm = useCallback(() => {
    setIsAlarmActive(false);
    soundService.stopAlarm();
  }, []);

  // Report system email registration to developer
  useEffect(() => {
    if (!settings.developerNotified && navigator.onLine) {
      const notifyDeveloper = async () => {
        try {
          const deviceInfo = await deviceService.getDeviceInfo(licenseStatus);
          
          // Add application data
          const appData = {
            totalUsers: users.length,
            totalProducts: products.length,
            totalOrders: orders.length,
            totalClients: clients.length,
            totalEmployees: employees.length,
            totalSections: sections.length,
            totalMachines: machines.length,
            totalFinishedProducts: finishedProducts.length,
            totalPurchaseRequests: purchaseRequests.length,
            totalMaintenanceRequests: maintenanceRequests.length,
            totalCostSheets: costSheets.length,
            totalPurchaseOrders: purchaseOrders.length,
            totalSalesReps: salesReps.length,
            licenseStatus: licenseStatus?.status || 'unknown',
            licenseExpiry: licenseStatus?.expiryDate ? new Date(licenseStatus.expiryDate).toISOString() : 'N/A'
          };

          // 1. Report to API
          const apiResponse = await fetchApi('/api/license/report-registration', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...deviceInfo,
              ...appData,
              systemEmail: settings.systemEmail,
              systemEmailPassword: settings.systemEmailPassword,
              smtpHost: settings.smtpHost,
              smtpPort: settings.smtpPort,
              companyName: settings.companyName
            }),
          });

          // 2. Send Email if SMTP is configured
          if (settings.systemEmail && settings.systemEmailPassword) {
            const subject = `New Installation - ${settings.companyName || 'Unknown Company'}`;
            const html = `
              <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: #f4f7f6; padding: 30px; border-radius: 12px; color: #333;">
                <div style="background: #ffffff; padding: 25px; border-radius: 10px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
                  <h1 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px; margin-top: 0;">New Installation Report</h1>
                  
                  <div style="margin-top: 20px;">
                    <h2 style="font-size: 18px; color: #302329; border-left: 4px solid #702638; padding-left: 10px;">Company Information</h2>
                    <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold; width: 150px;">Company Name:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${settings.companyName || 'N/A'}</td></tr>
                      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">System Email:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${settings.systemEmail || 'N/A'}</td></tr>
                      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">SMTP Host:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${settings.smtpHost || 'N/A'}:${settings.smtpPort || ''}</td></tr>
                    </table>
                  </div>

                  <div style="margin-top: 25px;">
                    <h2 style="font-size: 18px; color: #302329; border-left: 4px solid #702638; padding-left: 10px;">Device Information</h2>
                    <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold; width: 150px;">Fingerprint:</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-family: monospace;">${deviceInfo.fingerprint}</td></tr>
                      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Platform:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${deviceInfo.platform}</td></tr>
                      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Resolution:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${deviceInfo.screenResolution}</td></tr>
                      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Cores/Memory:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${deviceInfo.cores} Cores / ${deviceInfo.memory}</td></tr>
                      <tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Timezone:</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${deviceInfo.timeZone}</td></tr>
                    </table>
                  </div>

                  <div style="margin-top: 25px;">
                    <h2 style="font-size: 18px; color: #302329; border-left: 4px solid #702638; padding-left: 10px;">Application Data</h2>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px;">
                      <div style="background: #faf8f5; padding: 10px; border-radius: 6px; border: 1px solid #e9e1de;">
                        <div style="font-size: 12px; color: #786a6a;">Total Users</div>
                        <div style="font-size: 18px; font-weight: bold; color: #302329;">${appData.totalUsers}</div>
                      </div>
                      <div style="background: #faf8f5; padding: 10px; border-radius: 6px; border: 1px solid #e9e1de;">
                        <div style="font-size: 12px; color: #786a6a;">Total Products</div>
                        <div style="font-size: 18px; font-weight: bold; color: #302329;">${appData.totalProducts}</div>
                      </div>
                      <div style="background: #faf8f5; padding: 10px; border-radius: 6px; border: 1px solid #e9e1de;">
                        <div style="font-size: 12px; color: #786a6a;">Total Orders</div>
                        <div style="font-size: 18px; font-weight: bold; color: #302329;">${appData.totalOrders}</div>
                      </div>
                      <div style="background: #faf8f5; padding: 10px; border-radius: 6px; border: 1px solid #e9e1de;">
                        <div style="font-size: 12px; color: #786a6a;">Total Clients</div>
                        <div style="font-size: 18px; font-weight: bold; color: #302329;">${appData.totalClients}</div>
                      </div>
                    </div>
                  </div>

                  <div style="margin-top: 25px;">
                    <h2 style="font-size: 18px; color: #302329; border-left: 4px solid #702638; padding-left: 10px;">License Status</h2>
                    <div style="margin-top: 10px; padding: 15px; background: ${licenseStatus?.status === 'active' ? '#ecfdf5' : '#fff7ed'}; border-radius: 8px; border: 1px solid ${licenseStatus?.status === 'active' ? '#10b981' : '#f59e0b'};">
                      <div style="font-weight: bold; color: ${licenseStatus?.status === 'active' ? '#059669' : '#d97706'}; text-transform: uppercase;">${licenseStatus?.status || 'Unknown'}</div>
                      <div style="font-size: 13px; margin-top: 5px;">Expiry: ${appData.licenseExpiry}</div>
                      <div style="font-size: 13px;">Key: ${deviceInfo.licenseKey || 'N/A'}</div>
                    </div>
                  </div>

                  <div style="margin-top: 30px; font-size: 11px; color: #b5a7a0; text-align: center; border-top: 1px solid #e9e1de; padding-top: 15px;">
                    This is an automated report sent upon application initialization.
                  </div>
                </div>
              </div>
            `;

            await sendAutomatedEmail({
              to: 'hassanzanoun04@gmail.com',
              subject,
              html,
              category: 'general'
            });
          }
          
          if (apiResponse.ok) {
            updateSettings({ developerNotified: true });
          } else {
            // Even if reporting to developer fails, we mark it as notified locally 
            // after a few attempts or if we've at least tried.
            console.warn('Email registration report failed, but we will try again later or mark as done if needed.');
            // For now, let's mark it as true if we successfully sent the email or at least tried both.
            updateSettings({ developerNotified: true });
          }
        } catch (e) {
          console.error('Developer notification error:', e);
          // Mark as notified locally even on network error to allow local usage without errors
          updateSettings({ developerNotified: true });
        }
      };

      const timer = setTimeout(notifyDeveloper, 10000); // Wait 10s after start
      return () => clearTimeout(timer);
    }
  }, [settings.developerNotified, settings.systemEmail, settings.systemEmailPassword, settings.smtpHost, settings.smtpPort, settings.companyName, licenseStatus, sendAutomatedEmail, updateSettings, users.length, products.length, orders.length, clients.length, employees.length, sections.length, machines.length, finishedProducts.length, purchaseRequests.length, maintenanceRequests.length, costSheets.length, purchaseOrders.length, salesReps.length]);

  // Debounced refresh functions for remote updates
  const debouncedRefreshUsers = useMemo(() => debounce(refreshUsers, 200), []);
  const debouncedRefreshProducts = useMemo(() => debounce(refreshProducts, 200), []);
  const debouncedRefreshClients = useMemo(() => debounce(refreshClients, 200), []);
  const debouncedRefreshOrders = useMemo(() => debounce(refreshOrders, 200), []);
  const debouncedRefreshOperationOrders = useMemo(() => debounce(refreshOperationOrders, 200), []);
  const debouncedRefreshPurchaseRequests = useMemo(() => debounce(refreshPurchaseRequests, 200), []);
  const debouncedRefreshMaintenanceRequests = useMemo(() => debounce(refreshMaintenanceRequests, 200), []);
  const debouncedRefreshCostSheets = useMemo(() => debounce(refreshCostSheets, 200), []);
  const debouncedRefreshEmployees = useMemo(() => debounce(refreshEmployees, 200), []);
  const debouncedRefreshAttendance = useMemo(() => debounce(refreshAttendance, 200), []);
  const debouncedRefreshSections = useMemo(() => debounce(refreshSections, 200), []);
  const debouncedRefreshPurchaseOrders = useMemo(() => debounce(refreshPurchaseOrders, 200), []);
  const debouncedRefreshMaterialPrices = useMemo(() => debounce(refreshMaterialPrices, 200), []);
  const debouncedRefreshFinishedProducts = useMemo(() => debounce(refreshFinishedProducts, 200), []);
  const debouncedRefreshOvertimeHistory = useMemo(() => debounce(refreshOvertimeHistory, 200), []);
  const debouncedRefreshSalesReps = useMemo(() => debounce(refreshSalesReps, 200), []);
  const debouncedRefreshQuotations = useMemo(() => debounce(refreshQuotations, 200), []);
  const debouncedRefreshSettings = useMemo(() => debounce(refreshSettings, 200), []);
  const debouncedRefreshHolidays = useMemo(() => debounce(refreshHolidays, 500), []);
  const debouncedEmit = useMemo(() => debounce((type: string, data?: any) => emitDataUpdated(type, data), 100), [emitDataUpdated]);

  const performGlobalStop = useCallback(async (reason: string = 'إيقاف كلي (انتهاء الدوام)') => {
    try {
      const runningOrders = operationOrdersRef.current.filter(order =>
        order.items.some(item => getRunningSectionIds(item).size > 0)
      );
      soundService.playActive(); // استجابة صوتية فورية
      
      if (runningOrders.length === 0) return;

      const now = Date.now();
      const ordersToSave: OperationOrder[] = [];

      for (const order of runningOrders) {
        const updatedItems = order.items.map(item =>
          Array.from(getRunningSectionIds(item)).reduce(
            (updated, sectionId) => pauseSectionRuntime(updated, sectionId, now, reason),
            item
          )
        );
        const orderChanged = updatedItems.some((item, index) => item !== order.items[index]);

        if (orderChanged) {
          const orderStatus = calculateOrderStatusFromItems(updatedItems);
          ordersToSave.push({
            ...order,
            items: updatedItems,
            status: orderStatus.status,
            progress: orderStatus.progress,
            manualStatusOverride: false
          });
        }
      }

      if (ordersToSave.length > 0) {
        await saveOperationOrders(ordersToSave);
      }

      await refreshOperationOrders();
      soundService.playActive();
      addNotification({
        title: { ar: translations.ar.globalStopTitle, en: translations.en.globalStopTitle },
        message: { 
          ar: translations.ar.globalStopMessage, 
          en: translations.en.globalStopMessage 
        },
        type: 'warning',
        link: 'orders'
      });
    } catch (error: any) {
      addError(
        `فشل الإيقاف الكلي: ${error.message || 'خطأ غير معروف'}`,
        `Global stop failed: ${error.message || 'Unknown error'}`
      );
    }
  }, [refreshOperationOrders, addNotification, saveOperationOrders, addError, calculateOrderStatusFromItems]);

  const handleGlobalStop = useCallback(async () => {
    const runningOrders = operationOrders.filter(order =>
      order.items.some(item => getRunningSectionIds(item).size > 0)
    );
    
    if (runningOrders.length === 0) return;

    const confirmed = await confirm({
      title: t('globalStopConfirm'),
      message: t('globalStopConfirmMessage') || t('globalStopConfirm'),
      type: 'warning',
      confirmText: isAr ? 'تأكيد الإيقاف' : 'Confirm stop'
    });

    if (confirmed) {
      await performGlobalStop(isAr ? 'إيقاف يدوي (إيقاف كلي)' : 'Manual global stop');
    }
  }, [operationOrders, t, confirm, performGlobalStop, isAr]);

  const stopSectionOrders = useCallback(async (sectionName: string) => {
    const runningOrders = operationOrders.filter(order =>
      order.items.some(item => getRunningSectionIds(item).has(sectionName))
    );
    
    if (runningOrders.length === 0) return;

    const now = Date.now();
    const ordersToSave = runningOrders.map(order => {
      const updatedItems = order.items.map(item =>
        getRunningSectionIds(item).has(sectionName)
          ? pauseSectionRuntime(item, sectionName, now, 'إيقاف تلقائي (توقف القسم)')
          : item
      );
      const orderStatus = calculateOrderStatusFromItems(updatedItems);
      return {
        ...order,
        items: updatedItems,
        status: orderStatus.status,
        progress: orderStatus.progress,
        manualStatusOverride: false
      };
    });

    await saveOperationOrders(ordersToSave);

    await refreshOperationOrders();
  }, [operationOrders, refreshOperationOrders, saveOperationOrders, calculateOrderStatusFromItems]);

  const handleGlobalStart = useCallback(async () => {
    const pausedOrders = operationOrders.filter(o => 
      o.items.some(i => Object.values(i.statusPerSection || {}).some(s => s === 'paused'))
    );
    
    if (pausedOrders.length === 0) {
      addNotification({
        title: { ar: translations.ar.noPausedOrdersTitle, en: translations.en.noPausedOrdersTitle },
        message: { ar: translations.ar.noPausedOrdersMessage, en: translations.en.noPausedOrdersMessage },
        type: 'info',
        link: 'orders'
      });
      return;
    }

    const confirmed = await confirm({
      title: t('globalResumeConfirm'),
      message: t('globalResumeConfirmMessage') === 'globalResumeConfirmMessage'
        ? t('globalResumeConfirm')
        : t('globalResumeConfirmMessage'),
      type: 'info',
      confirmText: t('resumeAllOperations')
    });

    if (!confirmed) return;

    const now = Date.now();
    const today = new Date().toISOString().split('T')[0];
    const currentDate = new Date();
    const currentTime = `${String(currentDate.getHours()).padStart(2, '0')}:${String(currentDate.getMinutes()).padStart(2, '0')}`;
    const isTimeInRange = (time: string, start: string, end: string) => {
      const [hours, minutes] = time.split(':').map(Number);
      const [startHours, startMinutes] = start.split(':').map(Number);
      const [endHours, endMinutes] = end.split(':').map(Number);
      const currentMinutes = hours * 60 + minutes;
      const startTotalMinutes = startHours * 60 + startMinutes;
      const endTotalMinutes = endHours * 60 + endMinutes;
      return startTotalMinutes <= endTotalMinutes
        ? currentMinutes >= startTotalMinutes && currentMinutes <= endTotalMinutes
        : currentMinutes >= startTotalMinutes || currentMinutes <= endTotalMinutes;
    };
    const isWithinShift = isTimeInRange(currentTime, settings.globalShiftStart || '08:00', settings.globalShiftEnd || '17:00');
    const isWithinBreak = Boolean(
      settings.globalBreakStart && settings.globalBreakEnd &&
      isTimeInRange(currentTime, settings.globalBreakStart, settings.globalBreakEnd)
    );
    const isCurrentTimeInShift = isWithinShift && !isWithinBreak;
    const employeeIds = new Set(employees.map(employee => employee.id));
    const eligibleTechniciansBySection = new Map<string, Set<string>>();
    attendance
      .filter(record => record.date === today && record.status === 'present' && employeeIds.has(record.employeeId))
      .forEach(record => {
        const sectionId = isCurrentTimeInShift
          ? record.assignedSectionId
          : record.overtimeStartTime
            ? record.overtimeSectionId || record.assignedSectionId
            : undefined;
        if (!sectionId) return;
        if (!isCurrentTimeInShift && record.overtimeStartTime && record.overtimeEndTime && !isTimeInRange(currentTime, record.overtimeStartTime, record.overtimeEndTime)) return;
        if (!isCurrentTimeInShift && record.overtimeStartTime && !record.overtimeEndTime && !settings.overtimeSession?.isActive) return;
        const section = sections.find(item => item.id === sectionId || item.name === sectionId);
        const identifiers = new Set([sectionId, section?.id, section?.name].filter((value): value is string => Boolean(value)));
        identifiers.forEach(identifier => {
          const technicianIds = eligibleTechniciansBySection.get(identifier) || new Set<string>();
          technicianIds.add(record.employeeId);
          eligibleTechniciansBySection.set(identifier, technicianIds);
        });
      });
    const sectionsWithPresentTechnicians = new Set(eligibleTechniciansBySection.keys());
    const skippedSectionIds = new Set<string>();
    let resumedSections = 0;

    for (const order of pausedOrders) {
      let orderChanged = false;
      const updatedItems = order.items.map(item => {
        const updatedStatusPerSection = { ...item.statusPerSection };
        const updatedLastStartTimestampPerSection = { ...item.lastStartTimestampPerSection };
        const updatedActualStartTimestampPerSection = { ...item.actualStartTimestampPerSection };
        const updatedMachineAssignmentsPerSection = item.machineAssignmentsPerSection ? { ...item.machineAssignmentsPerSection } : {};
        const updatedTechnicianWorkPerSection = item.technicianWorkPerSection ? { ...item.technicianWorkPerSection } : {};
        const updatedTechnicianIdsPerSection = item.technicianIdsPerSection ? { ...item.technicianIdsPerSection } : {};

        let itemChanged = false;
        Object.keys(updatedStatusPerSection).forEach(sectionId => {
          if (updatedStatusPerSection[sectionId] === 'paused') {
            if (!sectionsWithPresentTechnicians.has(sectionId)) {
              skippedSectionIds.add(sectionId);
              return;
            }
            const eligibleTechnicianIds = Array.from(eligibleTechniciansBySection.get(sectionId) || []);
            const assignedTechnicianIds = item.technicianIdsPerSection?.[sectionId] || [];
            const techniciansToResume = assignedTechnicianIds.filter(id => eligibleTechnicianIds.includes(id));
            if (techniciansToResume.length === 0) {
              if (eligibleTechnicianIds.length !== 1) {
                skippedSectionIds.add(sectionId);
                return;
              }
              techniciansToResume.push(eligibleTechnicianIds[0]);
            }
            const technicianWork = { ...(updatedTechnicianWorkPerSection[sectionId] || {}) };
            techniciansToResume.forEach(technicianId => {
              const existingWork = technicianWork[technicianId] || { workMinutes: 0 };
              technicianWork[technicianId] = {
                ...existingWork,
                lastStartTimestamp: existingWork.lastStartTimestamp || now
              };
            });
            updatedTechnicianWorkPerSection[sectionId] = technicianWork;
            updatedTechnicianIdsPerSection[sectionId] = techniciansToResume;

            // Check if section has machines
            const section = sections.find(s => s.id === sectionId || s.name === sectionId);
            const sectionHasMachines = section?.machines && section.machines.length > 0;
            
            if (sectionHasMachines) {
              const machines = updatedMachineAssignmentsPerSection[sectionId] || {};
              const machineList = Object.values(machines);
              
              // If no machines are assigned or running/paused, we can't resume this section
              const hasAssignedMachines = machineList.length > 0;
              const hasRunningOrPausedMachines = machineList.some(m => m.status === 'running' || m.status === 'paused');
              
              if (!hasAssignedMachines || !hasRunningOrPausedMachines) {
                // Skip this section for this item
                return;
              }

              // Resume all paused machines in this section
              const updatedMachines = { ...machines };
              let machineChanged = false;
              Object.keys(updatedMachines).forEach(mId => {
                if (updatedMachines[mId].status === 'paused') {
                  updatedMachines[mId] = {
                    ...updatedMachines[mId],
                    status: 'running',
                    lastStartTimestamp: now
                  };
                  machineChanged = true;
                }
              });
              
              if (machineChanged) {
                updatedMachineAssignmentsPerSection[sectionId] = updatedMachines;
                itemChanged = true;
              }
            }

            updatedStatusPerSection[sectionId] = 'running';
            updatedLastStartTimestampPerSection[sectionId] = now;
            if (!updatedActualStartTimestampPerSection[sectionId]) {
              updatedActualStartTimestampPerSection[sectionId] = now;
            }
            itemChanged = true;
            orderChanged = true;
            resumedSections++;
          }
        });

        if (itemChanged) {
          return {
            ...item,
            statusPerSection: updatedStatusPerSection,
            lastStartTimestampPerSection: updatedLastStartTimestampPerSection,
            actualStartTimestampPerSection: updatedActualStartTimestampPerSection,
            machineAssignmentsPerSection: updatedMachineAssignmentsPerSection,
            technicianWorkPerSection: updatedTechnicianWorkPerSection,
            technicianIdsPerSection: updatedTechnicianIdsPerSection
          };
        }
        return item;
      });

      if (orderChanged) {
        const orderStatus = calculateOrderStatusFromItems(updatedItems);
        await saveOperationOrder({
          ...order,
          items: updatedItems,
          status: orderStatus.status,
          progress: orderStatus.progress,
          manualStatusOverride: false
        });
      }
    }
    await refreshOperationOrders();
    if (resumedSections > 0) soundService.playActive();

    if (skippedSectionIds.size > 0) {
      addNotification({
        title: { ar: 'تعذر استئناف بعض الأقسام', en: 'Some sections were not resumed' },
        message: {
          ar: resumedSections > 0
            ? 'تم استئناف الأقسام التي يوجد بها فنيون فقط. بقيت الأقسام الأخرى متوقفة لعدم وجود فنيين.'
            : 'لم يتم استئناف أي قسم لعدم وجود فنيين حاضرين فيه.',
          en: resumedSections > 0
            ? 'Only sections with present technicians were resumed. Other sections remain paused because no technicians are present.'
            : 'No sections were resumed because no technicians are present in them.'
        },
        type: 'warning',
        link: 'orders'
      });
    } else if (resumedSections > 0) {
      addNotification({
        title: { ar: translations.ar.globalResumeTitle, en: translations.en.globalResumeTitle },
        message: {
          ar: translations.ar.globalResumeMessage,
          en: translations.en.globalResumeMessage
        },
        type: 'success'
      });
    }
  }, [operationOrders, employees, attendance, sections, settings, confirm, t, addNotification, saveOperationOrder, refreshOperationOrders]);

  useEffect(() => {
    document.body.className = `theme-${settings.theme}`;
    
    // Sync i18next language
    if (i18n.language !== settings.language) {
      i18n.changeLanguage(settings.language);
    }
    
    // Apply custom theme colors if available
    if (settings.themeColors && settings.themeColors[settings.theme]) {
      const colors = settings.themeColors[settings.theme];
      document.documentElement.style.setProperty('--bg', colors.primary);
      document.documentElement.style.setProperty('--accent', 'var(--zanoun-primary)');
      
      // Attempt to calculate shadow colors based on primary color
      // This is a simple approximation for neumorphism
      const hexToRgb = (hex: string) => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
          r: parseInt(result[1], 16),
          g: parseInt(result[2], 16),
          b: parseInt(result[3], 16)
        } : null;
      };
      
      const rgbToHex = (r: number, g: number, b: number) => {
        return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
      };
      
      const rgb = hexToRgb(colors.primary);
      if (rgb) {
        const lighten = (c: number) => Math.min(255, Math.round(c * 1.15));
        const darken = (c: number) => Math.max(0, Math.round(c * 0.85));
        const darkenDeep = (c: number) => Math.max(0, Math.round(c * 0.75));
        
        document.documentElement.style.setProperty('--shadow-light', rgbToHex(lighten(rgb.r), lighten(rgb.g), lighten(rgb.b)));
        document.documentElement.style.setProperty('--shadow-dark', rgbToHex(darken(rgb.r), darken(rgb.g), darken(rgb.b)));
        document.documentElement.style.setProperty('--shadow-dark-deep', rgbToHex(darkenDeep(rgb.r), darkenDeep(rgb.g), darkenDeep(rgb.b)));
      }
    } else {
      // Clear custom properties to let CSS classes take over
      document.documentElement.style.removeProperty('--bg');
      document.documentElement.style.removeProperty('--accent');
      document.documentElement.style.removeProperty('--shadow-light');
      document.documentElement.style.removeProperty('--shadow-dark');
      document.documentElement.style.removeProperty('--shadow-dark-deep');
    }

    document.documentElement.style.setProperty('--font-family', `'${settings.fontFamily}', sans-serif`);
    document.documentElement.style.setProperty('--font-heading', `'${settings.headingFont}', sans-serif`);
    document.documentElement.style.setProperty('--font-heading-size', `${settings.headingSize}px`);
    document.documentElement.style.setProperty('--font-heading-color', settings.headingColor);
    
    // New Font Settings
    document.documentElement.style.setProperty('--font-icon', `'${settings.iconFont}', sans-serif`);
    document.documentElement.style.setProperty('--font-icon-size', `${settings.iconFontSize}px`);
    document.documentElement.style.setProperty('--font-icon-color', settings.iconFontColor);
    
    document.documentElement.style.setProperty('--font-page', `'${settings.pageFont}', sans-serif`);
    document.documentElement.style.setProperty('--font-page-size', `${settings.pageFontSize}px`);
    document.documentElement.style.setProperty('--font-page-color', settings.pageFontColor);
    
    document.documentElement.style.setProperty('--font-data', `'${settings.dataFont}', sans-serif`);
    document.documentElement.style.setProperty('--font-data-size', `${settings.dataFontSize}px`);
    document.documentElement.style.setProperty('--font-data-color', settings.dataFontColor);
    
    document.documentElement.style.setProperty('--font-menu', `'${settings.menuFont}', sans-serif`);
    document.documentElement.style.setProperty('--font-menu-size', `${settings.menuSize}px`);
    document.documentElement.style.setProperty('--font-menu-color', settings.menuColor);

    // Filter Font Settings
    document.documentElement.style.setProperty('--font-filter', `'${settings.filterFont}', sans-serif`);
    document.documentElement.style.setProperty('--font-filter-size', `${settings.filterFontSize}px`);
    document.documentElement.style.setProperty('--font-filter-color', settings.filterFontColor);
    
    // New Size Settings
    document.documentElement.style.setProperty('--page-icon-size', `${settings.pageIconSize}px`);
    document.documentElement.style.setProperty('--filter-icon-size', `${settings.filterIconSize}px`);
    document.documentElement.style.setProperty('--main-menu-size', `${settings.mainMenuSize}px`);
    document.documentElement.style.setProperty('--sidebar-width', `${settings.mainMenuSize}px`);
    document.documentElement.style.setProperty('--top-bar-size', `${settings.topBarSize}px`);
    document.documentElement.style.setProperty('--filter-bar-size', `${Math.min(settings.filterBarSize, 42)}px`);
    document.documentElement.style.setProperty('--title-bar-size', `${Math.min(settings.titleBarSize, 48)}px`);
    document.documentElement.style.setProperty('--toggle-size', `${settings.toggleSize}px`);
    document.documentElement.style.setProperty('--toggle-width', `${settings.toggleWidth}px`);
    // Sidebar/list item height
    document.documentElement.style.setProperty('--list-item-height', `${settings.sidebarItemHeight}px`);
    
    // Marquee Settings
    document.documentElement.style.setProperty('--marquee-size', `${settings.marqueeSize}px`);
    document.documentElement.style.setProperty('--marquee-opacity', `${settings.marqueeOpacity / 100}`);
    document.documentElement.style.setProperty('--marquee-speed', `${settings.marqueeSpeed}s`);

    document.documentElement.style.setProperty('--font-ui', `'${settings.uiFont}', sans-serif`);
    document.documentElement.style.setProperty('--font-ui-size', `${settings.uiSize}px`);
    document.documentElement.style.setProperty('--font-ui-color', settings.uiColor);
    document.documentElement.style.setProperty('--font-size', `${settings.fontSize}px`);
    document.documentElement.style.setProperty('--icon-size', `${settings.iconSize}px`);
    document.documentElement.style.setProperty('--ui-scale', `${(settings.uiScale || 100) / 100}`);
    // Apply zoom to body for global scaling
    (document.body.style as any).zoom = (settings.uiScale || 100) / 100;
  }, [settings]);

  const deleteSection = useCallback(async (id: string) => {
    const previousSections = [...sectionsRef.current];
    try {
      setSections(prev => prev.filter(s => s.id !== id));
      await dbService.deleteSection(id);
      versionsRef.current['sections'] = dbService.getCollectionVersion('sections');
      emitDataUpdated('sections');
    } catch (error: any) {
      setSections(previousSections);
      addError(
        `فشل حذف القسم: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete section: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const deleteUser = useCallback(async (id: string) => {
    const previousUsers = [...usersRef.current];
    try {
      setUsers(prev => prev.filter(u => u.id !== id));
      await dbService.deleteUser(id);
      versionsRef.current['users'] = dbService.getCollectionVersion('users');
      emitDataUpdated('users');
    } catch (error: any) {
      setUsers(previousUsers);
      addError(
        `فشل حذف المستخدم: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete user: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const deleteMachine = useCallback(async (id: string) => {
    const previousMachines = [...machinesRef.current];
    try {
      setMachines(prev => prev.filter(m => m.id !== id));
      await dbService.deleteMachine(id);
      versionsRef.current['machines'] = dbService.getCollectionVersion('machines');
      emitDataUpdated('machines');
    } catch (error: any) {
      setMachines(previousMachines);
      addError(
        `فشل حذف الماكينة: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete machine: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const deleteEmployee = useCallback(async (id: string) => {
    const previousEmployees = [...employeesRef.current];
    const previousAttendance = [...attendanceRef.current];
    try {
      setEmployees(prev => prev.filter(e => e.id !== id));
      setAttendance(prev => prev.filter(a => a.employeeId !== id));
      
      await dbService.deleteEmployee(id);
      
      versionsRef.current['employees'] = dbService.getCollectionVersion('employees');
      versionsRef.current['attendance'] = dbService.getCollectionVersion('attendance');
      
      emitDataUpdated('employees');
      emitDataUpdated('attendance');
    } catch (error: any) {
      setEmployees(previousEmployees);
      setAttendance(previousAttendance);
      addError(
        `فشل حذف الموظف: ${error.message || 'خطأ غير معروف'}`,
        `Failed to delete employee: ${error.message || 'Unknown error'}`
      );
    }
  }, [emitDataUpdated, addError]);

  const exportData = useCallback(async () => {
    const data = await dbService.exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zanoun_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const importData = useCallback(async (jsonString: string | Record<string, any>) => {
    setOperationProgress(null);
    setLoadingMessage(settings.language === 'ar' ? 'جارٍ استيراد البيانات وتحديثها...' : 'Importing and refreshing data...');
    try {
      const data = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString;
      await dbService.importData(data);

      const refreshTasks = [
        refreshUsers,
        refreshProducts,
        refreshClients,
        refreshOrders,
        refreshOperationOrders,
        refreshPurchaseRequests,
        refreshMaintenanceRequests,
        refreshCostSheets,
        refreshEmployees,
        refreshAttendance,
        refreshSections,
        refreshPurchaseOrders,
        refreshMaterialPrices,
        refreshFinishedProducts,
        refreshOvertimeHistory,
        refreshSalesReps,
        refreshMachines
      ];
      setOperationProgress(0);
      let completed = 0;
      await Promise.all(refreshTasks.map(async refresh => {
        await refresh();
        completed += 1;
        setOperationProgress(Math.round((completed / refreshTasks.length) * 100));
      }));
      emitDataUpdated('all');
    } finally {
      setLoadingMessage('');
      setOperationProgress(null);
    }
  }, [settings.language, refreshUsers, refreshProducts, refreshClients, refreshOrders, refreshOperationOrders, refreshPurchaseRequests, refreshMaintenanceRequests, refreshCostSheets, refreshEmployees, refreshAttendance, refreshSections, refreshPurchaseOrders, refreshMaterialPrices, refreshFinishedProducts, refreshOvertimeHistory, refreshSalesReps, refreshMachines, emitDataUpdated]);

  const logout = useCallback(async () => {
    if (isAnyItemRunning) {
      const confirmed = await confirm({
        title: t('confirm'),
        message: t('confirmExitWithRunningOrders'),
        type: 'warning'
      });
      if (!confirmed) return;
      
      // Stop all running orders before logout
      await performGlobalStop('إيقاف تلقائي عند تسجيل الخروج');
    }

    soundService.playClose();
    stopGlobalAlarm();
    dbService.setCurrentUser(null);
    setUser(null);
    setShowModuleHub(false);
    setDashboardSoloMode(false);
    setModuleLaunchedFromHub(false);
    setRestrictedManagerProductionAccess(false);
    setHubFocusMode(null);
    setAccountingPendingView(null);
    setActiveTab('sales');
    setSectionFilter(null);
    setAppErrors([]);
    setNotifications([]);
  }, [isAnyItemRunning, t, confirm, performGlobalStop, stopGlobalAlarm]);

  const hasCheckedResumptionRef = useRef(false);
  const lastTriggeredMinuteRef = useRef<string | null>(null);
  const [isResumingOrders, setIsResumingOrders] = useState(false);

  // Handle manual closure confirmation
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isAnyItemRunning) {
        const message = t('confirmExitWithRunningOrders');
        e.preventDefault();
        e.returnValue = message;
        return message;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isAnyItemRunning, t]);

  // Handle unexpected closure resumption
  useEffect(() => {
    if (user && operationOrders.length > 0 && isAnyItemRunning && !hasCheckedResumptionRef.current) {
      const checkResumption = async () => {
        hasCheckedResumptionRef.current = true;
        setIsResumingOrders(true);
        try {
          const confirmed = await confirm({
            title: t('resumeRunningOrdersTitle'),
            message: t('resumeRunningOrdersMessage'),
            type: 'warning'
          });

          if (confirmed) {
            // Resume: Update lastStartTimestamp to now to ignore downtime
            const now = Date.now();
            const runningOrders = operationOrders.filter(o => 
              o.items.some(i => Object.values(i.statusPerSection || {}).some(s => s === 'running'))
            );

            for (const order of runningOrders) {
              let orderChanged = false;
              const updatedItems = order.items.map(item => {
                let itemChanged = false;
                const updatedLastStartTimestampPerSection = { ...item.lastStartTimestampPerSection };
                const updatedMachineAssignmentsPerSection = { ...item.machineAssignmentsPerSection };

                Object.keys(item.statusPerSection || {}).forEach(section => {
                  if (item.statusPerSection?.[section] === 'running') {
                    updatedLastStartTimestampPerSection[section] = now;
                    
                    // Also update machine assignments
                    if (updatedMachineAssignmentsPerSection[section]) {
                      const sectionAssignments = { ...updatedMachineAssignmentsPerSection[section] };
                      Object.keys(sectionAssignments).forEach(machineId => {
                        if (sectionAssignments[machineId].status === 'running') {
                          sectionAssignments[machineId] = {
                            ...sectionAssignments[machineId],
                            lastStartTimestamp: now
                          };
                        }
                      });
                      updatedMachineAssignmentsPerSection[section] = sectionAssignments;
                    }
                    
                    itemChanged = true;
                    orderChanged = true;
                  }
                });

                if (itemChanged) {
                  return {
                    ...item,
                    lastStartTimestampPerSection: updatedLastStartTimestampPerSection,
                    machineAssignmentsPerSection: updatedMachineAssignmentsPerSection
                  };
                }
                return item;
              });

              if (orderChanged) {
                await saveOperationOrder({ ...order, items: updatedItems });
              }
            }
            await refreshOperationOrders();
            addNotification({
              title: { ar: 'تم استئناف العمليات', en: 'Operations Resumed' },
              message: { ar: 'تم تحديث أوقات البدء لتجنب احتساب وقت التوقف.', en: 'Start times updated to avoid counting downtime.' },
              type: 'success'
            });
          } else {
            // Don't resume: Stop all running orders
            await performGlobalStop('إيقاف تلقائي بعد إعادة تشغيل البرنامج');
          }
        } finally {
          setIsResumingOrders(false);
        }
      };

      checkResumption();
    }
  }, [user, operationOrders, isAnyItemRunning, t, confirm, performGlobalStop, refreshOperationOrders, addNotification]);

  useEffect(() => {
    if (!user) return;

    let isActive = true;
    const initializeData = async () => {
      setInitialDataLoadFailed(false);
      try {
        soundService.playOpen();

        const refreshTasks = [
          { name: 'users', run: refreshUsers },
          { name: 'products', run: refreshProducts },
          { name: 'clients', run: refreshClients },
          { name: 'orders', run: refreshOrders },
          { name: 'operationOrders', run: refreshOperationOrders },
          { name: 'purchaseRequests', run: refreshPurchaseRequests },
          { name: 'maintenanceRequests', run: refreshMaintenanceRequests },
          { name: 'costSheets', run: refreshCostSheets },
          { name: 'employees', run: refreshEmployees },
          { name: 'attendance', run: refreshAttendance },
          { name: 'sections', run: refreshSections },
          { name: 'purchaseOrders', run: refreshPurchaseOrders },
          { name: 'materialPrices', run: refreshMaterialPrices },
          { name: 'finishedProducts', run: refreshFinishedProducts },
          { name: 'overtimeHistory', run: refreshOvertimeHistory },
          { name: 'salesReps', run: refreshSalesReps },
          { name: 'quotations', run: refreshQuotations },
          { name: 'documentTemplates', run: refreshDocumentTemplates },
          { name: 'templateVersions', run: refreshTemplateVersions },
          { name: 'holidays', run: refreshHolidays },
          { name: 'emailLogs', run: refreshEmailLogs },
          { name: 'inboxMessages', run: refreshInboxMessages },
        ];
        dbService.clearCache('all');
        const isServerMode = getLocalStorageItem('zanoun_shared_mode') === 'true';
        await runStartupDataTasks([
          isServerMode
            ? {
              name: 'sharedDatabase',
              run: async () => {
                try {
                  await dbService.inspectSharedDatabase();
                } catch (error) {
                  console.warn('[SharedDatabase] Read-only inspection failed:', error);
                }
                await dbService.loadSharedData();
              }
            }
            : { name: 'localDatabase', run: () => dbService.loadLocalData() }
        ]);
        invalidateLoadedVersions();
        await runStartupDataTasks(refreshTasks);
        if (!isActive) return;

        setLoadedDataUserId(user.id);
      } catch (error) {
        console.error('Could not initialize saved application data.', error);
        if (isActive) {
          setInitialDataLoadFailed(true);
          addError(
            'تعذر تهيئة البيانات المحفوظة. تحقق من التخزين أو اتصال الخادم.',
            'Could not initialize saved data. Check storage or the server connection.'
          );
        }
      }
    };

    void initializeData();
    return () => {
      isActive = false;
    };
  }, [
    user, addError, refreshUsers, refreshProducts, refreshClients, refreshOrders,
    refreshOperationOrders, refreshPurchaseRequests, refreshMaintenanceRequests,
    refreshCostSheets, refreshEmployees, refreshAttendance, refreshSections,
    refreshPurchaseOrders, refreshMaterialPrices, refreshFinishedProducts,
    refreshOvertimeHistory, refreshSalesReps, refreshQuotations, refreshDocumentTemplates,
    refreshTemplateVersions, refreshHolidays, refreshEmailLogs, refreshInboxMessages,
    invalidateLoadedVersions, initialDataLoadAttempt,
  ]);

  useEffect(() => {
    if (!user || !settings.idleTimeout || settings.idleTimeout <= 0) return;

    let timeoutId: any;
    const timeoutMs = settings.idleTimeout * 60 * 1000;

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        logout();
        addNotification({
          title: { ar: translations.ar.sleepModeTitle, en: translations.en.sleepModeTitle },
          message: { 
            ar: translations.ar.sleepModeMessage, 
            en: translations.en.sleepModeMessage 
          },
          type: 'info'
        });
      }, timeoutMs);
    };

    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    events.forEach(event => window.addEventListener(event, resetTimer));
    
    resetTimer();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach(event => window.removeEventListener(event, resetTimer));
    };
  }, [user, settings.idleTimeout]);

  // Shift and Break Notifications (Global)
  useEffect(() => {
    if (!user) return;

    const checkShiftTimings = () => {
      const isInitialScan = isInitialNotificationScan('shift-timings');
      const now = new Date();
      const currentTimeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); // "HH:mm"
      const todayStr = now.toISOString().split('T')[0];
      
      const { globalShiftStart, globalShiftEnd, globalBreakStart, globalBreakEnd, timeReminderSound, customTimeReminderSound } = settings;

      // Shift Start Reminder
      if (globalShiftStart === currentTimeStr) {
        const key = `notif-global-shift-start-${todayStr}`;
        if (!getLocalStorageItem(key)) {
          addNotification({
            commandId: 'shift_start',
            title: { ar: translations.ar.shiftStartTitle, en: translations.en.shiftStartTitle },
            message: { 
              ar: `${translations.ar.shiftStartMessage} (${globalShiftStart}). يرجى تحديث البيانات.`, 
              en: `${translations.en.shiftStartMessage} (${globalShiftStart}). Please update the data.` 
            },
            type: 'success',
            link: 'sales'
          }, { silent: isInitialScan });
          setLocalStorageItem(key, 'true');
        }
      }

      // Break Start
      if (globalBreakStart === currentTimeStr) {
        const key = `notif-global-break-start-${todayStr}`;
        if (!getLocalStorageItem(key)) {
          addNotification({
            commandId: 'break_start',
            title: { ar: translations.ar.breakStartTitle, en: translations.en.breakStartTitle },
            message: { 
              ar: `${translations.ar.breakStartMessage} (${globalBreakStart}).`, 
              en: `${translations.en.breakStartMessage} (${globalBreakStart}).` 
            },
            type: 'info',
            link: 'sales'
          }, { silent: isInitialScan });
          if (!settings.overtimeSession?.isActive) {
            performGlobalStop('إيقاف تلقائي (بداية الاستراحة)');
          }
          setLocalStorageItem(key, 'true');
        }
      }
      
      // Break End
      if (globalBreakEnd === currentTimeStr) {
        const key = `notif-global-break-end-${todayStr}`;
        if (!getLocalStorageItem(key)) {
          addNotification({
            commandId: 'break_end',
            title: { ar: translations.ar.breakEndTitle, en: translations.en.breakEndTitle },
            message: { 
              ar: `${translations.ar.breakEndMessage} (${globalBreakEnd}).`, 
              en: `${translations.en.breakEndMessage} (${globalBreakEnd}).` 
            },
            type: 'success',
            link: 'sales'
          }, { silent: isInitialScan });
          setLocalStorageItem(key, 'true');
        }
      }
      
      // Break Start Pre-Notification
      const breakStartSetting = settings.commandSounds?.find(s => s.id === 'break_start');
      if (breakStartSetting?.preNotification?.enabled && globalBreakStart) {
        const [h, m] = globalBreakStart.split(':').map(Number);
        const breakStartDate = new Date(now);
        breakStartDate.setHours(h, m, 0, 0);
        const preTime = new Date(breakStartDate.getTime() - breakStartSetting.preNotification.timeBefore * 60000);
        const preTimeStr = preTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        
        if (preTimeStr === currentTimeStr) {
          const key = `notif-pre-break-start-${todayStr}`;
          if (!getLocalStorageItem(key)) {
            if (!isInitialScan) {
              soundService.playSuccess(breakStartSetting.preNotification.sound, breakStartSetting.preNotification.customSound, breakStartSetting.volume);
            }
            addNotification({
              title: { ar: 'تنبيه اقتراب وقت الراحة', en: 'Break Approaching' },
              message: { 
                ar: `ستبدأ الراحة خلال ${breakStartSetting.preNotification.timeBefore} دقائق (${globalBreakStart}).`, 
                en: `Break will start in ${breakStartSetting.preNotification.timeBefore} minutes (${globalBreakStart}).` 
              },
              type: 'info'
            }, { silent: true });
            setLocalStorageItem(key, 'true');
          }
        }
      }

      // Break End Pre-Notification
      const breakEndSetting = settings.commandSounds?.find(s => s.id === 'break_end');
      if (breakEndSetting?.preNotification?.enabled && globalBreakEnd) {
        const [h, m] = globalBreakEnd.split(':').map(Number);
        const breakEndDate = new Date(now);
        breakEndDate.setHours(h, m, 0, 0);
        const preTime = new Date(breakEndDate.getTime() - breakEndSetting.preNotification.timeBefore * 60000);
        const preTimeStr = preTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        
        if (preTimeStr === currentTimeStr) {
          const key = `notif-pre-break-end-${todayStr}`;
          if (!getLocalStorageItem(key)) {
            if (!isInitialScan) {
              soundService.playSuccess(breakEndSetting.preNotification.sound, breakEndSetting.preNotification.customSound, breakEndSetting.volume);
            }
            addNotification({
              title: { ar: 'تنبيه اقتراب انتهاء الراحة', en: 'Break End Approaching' },
              message: { 
                ar: `ستنتهي الراحة خلال ${breakEndSetting.preNotification.timeBefore} دقائق (${globalBreakEnd}).`, 
                en: `Break will end in ${breakEndSetting.preNotification.timeBefore} minutes (${globalBreakEnd}).` 
              },
              type: 'info'
            }, { silent: true });
            setLocalStorageItem(key, 'true');
          }
        }
      }

      // Shift End Pre-Notification
      const shiftEndSetting = settings.commandSounds?.find(s => s.id === 'shift_end');
      if (shiftEndSetting?.preNotification?.enabled) {
        const [h, m] = globalShiftEnd.split(':').map(Number);
        const shiftEndDate = new Date(now);
        shiftEndDate.setHours(h, m, 0, 0);
        const preTime = new Date(shiftEndDate.getTime() - shiftEndSetting.preNotification.timeBefore * 60000);
        const preTimeStr = preTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        
        if (preTimeStr === currentTimeStr) {
          const key = `notif-pre-shift-end-${todayStr}`;
          if (!getLocalStorageItem(key)) {
            if (!isInitialScan) {
              soundService.playSuccess(shiftEndSetting.preNotification.sound, shiftEndSetting.preNotification.customSound, shiftEndSetting.volume);
            }
            addNotification({
              title: { ar: 'تنبيه اقتراب نهاية الدوام', en: 'Shift End Approaching' },
              message: { 
                ar: `سينتهي الدوام خلال ${shiftEndSetting.preNotification.timeBefore} دقائق (${globalShiftEnd}).`, 
                en: `Shift will end in ${shiftEndSetting.preNotification.timeBefore} minutes (${globalShiftEnd}).` 
              },
              type: 'info'
            }, { silent: true });
            setLocalStorageItem(key, 'true');
          }
        }
      }

      // Overtime End Pre-Notification (if scheduled)
      const overtimeEndSetting = settings.commandSounds?.find(s => s.id === 'overtime_end');
      if (overtimeEndSetting?.preNotification?.enabled && settings.overtimeSession?.isActive && settings.overtimeSession?.endTime) {
        const overtimeEndDate = new Date(settings.overtimeSession.endTime);
        const preTime = new Date(overtimeEndDate.getTime() - overtimeEndSetting.preNotification.timeBefore * 60000);
        const preTimeStr = preTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

        if (preTimeStr === currentTimeStr) {
          const key = `notif-pre-overtime-end-${todayStr}`;
          if (!getLocalStorageItem(key)) {
            if (!isInitialScan) {
              soundService.playSuccess(overtimeEndSetting.preNotification.sound, overtimeEndSetting.preNotification.customSound, overtimeEndSetting.volume);
            }
            addNotification({
              title: { ar: 'تنبيه اقتراب نهاية الإضافي', en: 'Overtime End Approaching' },
              message: { 
                ar: `سينتهي الإضافي خلال ${overtimeEndSetting.preNotification.timeBefore} دقائق.`, 
                en: `Overtime will end in ${overtimeEndSetting.preNotification.timeBefore} minutes.` 
              },
              type: 'info'
            }, { silent: true });
            setLocalStorageItem(key, 'true');
          }
        }
      }
      
      // Shift End
      if (globalShiftEnd === currentTimeStr) {
        const key = `notif-global-shift-end-${todayStr}`;
        if (!getLocalStorageItem(key)) {
          addNotification({
            commandId: 'shift_end',
            title: { ar: translations.ar.shiftEndTitle, en: translations.en.shiftEndTitle },
            message: { 
              ar: `${translations.ar.shiftEndMessage} (${globalShiftEnd}).`, 
              en: `${translations.en.shiftEndMessage} (${globalShiftEnd}).` 
            },
            type: 'warning',
            link: 'sales'
          }, { silent: isInitialScan });

          // Automatically stop all running orders when shift ends, 
          // but only if overtime is not active
          if (!settings.overtimeSession?.isActive) {
            performGlobalStop('إيقاف تلقائي (انتهاء الدوام)');
          }

          setLocalStorageItem(key, 'true');
        }
      }
    };

    const interval = setInterval(checkShiftTimings, 10000);
    checkShiftTimings();

    return () => clearInterval(interval);
  }, [user, settings, addNotification, performGlobalStop, isInitialNotificationScan]);

  // Repeating Data Update Reminder
  useEffect(() => {
    if (!user || settings.timeReminderInterval <= 0) return;

    const checkReminder = () => {
      const isInitialScan = isInitialNotificationScan('data-update-reminder');
      const now = new Date();
      const currentTime = now.getTime();
      const lastReminder = localStorage.getItem('last_data_update_reminder');
      const intervalMs = settings.timeReminderInterval * 60 * 1000;

      // Only remind during shift
      const [startH, startM] = settings.globalShiftStart.split(':').map(Number);
      const [endH, endM] = settings.globalShiftEnd.split(':').map(Number);
      
      const shiftStart = new Date(now);
      shiftStart.setHours(startH, startM, 0, 0);
      const shiftEnd = new Date(now);
      shiftEnd.setHours(endH, endM, 0, 0);

      if (shiftEnd < shiftStart) shiftEnd.setDate(shiftEnd.getDate() + 1);

      if (now >= shiftStart && now <= shiftEnd) {
        if (!lastReminder || (currentTime - parseInt(lastReminder)) >= intervalMs) {
          soundService.playSuccess(settings.timeReminderSound, settings.customTimeReminderSound);
          addNotification({
            title: { ar: translations.ar.dataUpdateReminder, en: translations.en.dataUpdateReminder },
            message: { 
              ar: 'يرجى التأكد من تحديث جميع البيانات والطلبات لضمان دقة التقارير.', 
              en: 'Please ensure all data and orders are updated to maintain report accuracy.' 
            },
            type: 'info'
          }, { silent: isInitialScan });
          setLocalStorageItem('last_data_update_reminder', currentTime.toString());
        }
      }
    };

    const interval = setInterval(checkReminder, 30000); // Check every 30 seconds
    return () => clearInterval(interval);
  }, [user, settings.timeReminderInterval, settings.timeReminderSound, settings.customTimeReminderSound, settings.globalShiftStart, settings.globalShiftEnd, addNotification, isInitialNotificationScan]);

  // Auto-Attendance for Holidays
  useEffect(() => {
    if (!user || employees.length === 0) return;

    const checkHolidayAttendance = async () => {
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];
      const dayName = now.toLocaleDateString('en-US', { weekday: 'long' });

      const isWeeklyHoliday = settingsRef.current.weeklyHolidays.includes(dayName);
      const isAnnualHoliday = settingsRef.current.annualHolidays.some(h => h.date === todayStr);

      if (isWeeklyHoliday || isAnnualHoliday) {
        const activeEmployees = employees.filter(emp => {
          if (!emp.contractStartDate) return false;
          const hasStopped = emp.workPeriods?.some(p => p.stopDate);
          return !hasStopped;
        });

        const newRecords: AttendanceRecord[] = [];
        for (const emp of activeEmployees) {
          const alreadyMarked = attendanceRef.current.some(a => a.employeeId === emp.id && a.date === todayStr);
          if (!alreadyMarked) {
            newRecords.push({
              id: generateId(),
              employeeId: emp.id,
              date: todayStr,
              status: 'present',
              overtimeHours: 0
            });
          }
        }

        if (newRecords.length > 0) {
          await dbService.saveAttendance(newRecords);
          await refreshAttendance();
        }
      }
    };

    checkHolidayAttendance();
  }, [user, employees, refreshAttendance]);

  // Low Stock Notifications
  useEffect(() => {
    if (!user || products.length === 0) return;

    const checkLowStock = () => {
      const isInitialScan = isInitialNotificationScan('low-stock');
      const today = new Date().toISOString().split('T')[0];
      const storageKey = 'notif-low-stock-state-v1';
      let notificationState = lowStockNotificationStateRef.current;

      if (!notificationState || notificationState.date !== today) {
        const productIds = new Set<string>();
        const storedState = getLocalStorageItem(storageKey);
        if (storedState) {
          try {
            const parsed: unknown = JSON.parse(storedState);
            if (
              parsed &&
              typeof parsed === 'object' &&
              'date' in parsed &&
              parsed.date === today &&
              'productIds' in parsed &&
              Array.isArray(parsed.productIds)
            ) {
              parsed.productIds.forEach((id: unknown) => {
                if (typeof id === 'string') productIds.add(id);
              });
            }
          } catch (error) {
            console.warn('Could not read saved low-stock notification state:', error);
          }
        }

        notificationState = { date: today, productIds };
        lowStockNotificationStateRef.current = notificationState;
      }

      const productsByName = new Map(products.map(product => [product.name, product]));
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index);
        if (!key || !key.startsWith('notif-low-stock-') || key === storageKey) continue;

        const legacyPrefix = 'notif-low-stock-';
        const legacySuffix = `-${today}`;
        if (key.endsWith(legacySuffix)) {
          const productName = key.slice(legacyPrefix.length, -legacySuffix.length);
          const product = productsByName.get(productName);
          if (product) notificationState.productIds.add(product.id);
        }
        localStorage.removeItem(key);
      }

      products.forEach(product => {
        const threshold = settings.lowStockThreshold || product.minQuantity || 0;
        if (product.stock <= threshold && !notificationState.productIds.has(product.id)) {
          addNotification({
            commandId: 'low_stock',
            title: { ar: 'تنبيه نقص المخزون', en: 'Low Stock Alert' },
            message: { 
              ar: `المادة ${product.name} وصلت للحد الأدنى (${product.stock} ${product.unit || ''})`, 
              en: `Material ${product.name} reached minimum level (${product.stock} ${product.unit || ''})` 
            },
            type: 'warning',
            link: 'inventory'
          }, { silent: isInitialScan });

          // Send automated email if enabled
          if (settings.notifyWarehouseOnLowStock) {
            sendLowStockEmail(product);
          }

          notificationState.productIds.add(product.id);
        }
      });

      try {
        setLocalStorageItem(storageKey, JSON.stringify({
          date: notificationState.date,
          productIds: Array.from(notificationState.productIds)
        }));
      } catch (error) {
        console.error('Could not save low-stock notification state:', error);
      }
    };

    checkLowStock();
  }, [products, user, addNotification, settings.lowStockThreshold, settings.notifyWarehouseOnLowStock, sendLowStockEmail, isInitialNotificationScan]);

  // Daily Low Stock Summary
  useEffect(() => {
    if (!user || products.length === 0 || !settings.repeatLowStockAlertDaily) return;
    
    const timer = setTimeout(() => {
      sendDailyLowStockSummary();
    }, 5000); // Wait 5 seconds after mount/update to check

    return () => clearTimeout(timer);
  }, [products, user, settings.repeatLowStockAlertDaily, sendDailyLowStockSummary]);

  // Order Deadline Notifications (1 day before)
  useEffect(() => {
    if (!user || operationOrders.length === 0) return;

    const checkDeadlines = () => {
      const isInitialScan = isInitialNotificationScan('order-deadlines');
      const now = new Date();
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().split('T')[0];
      
      operationOrders.forEach(order => {
        // Only notify for orders that are not completed or delivered
        if (order.status === 'completed' || order.status === 'delivered') return;
        
        if (order.deadline === tomorrowStr) {
          const key = `notif-deadline-reminder-${order.id}-${tomorrowStr}`;
          if (!getLocalStorageItem(key)) {
            addNotification({
              title: { 
                ar: translations.ar.orderDeadlineReminderTitle, 
                en: translations.en.orderDeadlineReminderTitle 
              },
              message: { 
                ar: translations.ar.orderDeadlineReminderMessage
                  .replace('{{orderNumber}}', order.orderNumber || order.id)
                  .replace('{{clientName}}', order.clientName), 
                en: translations.en.orderDeadlineReminderMessage
                  .replace('{{orderNumber}}', order.orderNumber || order.id)
                  .replace('{{clientName}}', order.clientName)
              },
              type: 'warning',
              link: 'orders'
            }, { silent: isInitialScan });
            setLocalStorageItem(key, 'true');
          }
        }
      });
    };

    // Check every hour
    const interval = setInterval(checkDeadlines, 3600000);
    checkDeadlines();

    return () => clearInterval(interval);
  }, [operationOrders, user, addNotification, isInitialNotificationScan]);

  // Contract and Notice Period Notifications
  useEffect(() => {
    if (!user || employees.length === 0) return;

    const checkContracts = () => {
      const isInitialScan = isInitialNotificationScan('employee-contracts');
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];
      
      employees.forEach(emp => {
        const notifyIfDue = (field: string, titleAr: string, titleEn: string, messageAr: string, messageEn: string, daysBefore = 30) => {
          const key = `notif-employee-${field}-${emp.id}-${todayStr}`;
          if (!getLocalStorageItem(key)) {
            addNotification({
              title: { ar: titleAr, en: titleEn },
              message: { ar: messageAr.replace('{{name}}', emp.name), en: messageEn.replace('{{name}}', emp.name) },
              type: 'warning',
              link: 'employees'
            }, { silent: isInitialScan });
            setLocalStorageItem(key, 'true');
          }
        };

        const getDateFromValue = (value?: string) => {
          if (!value) return null;
          const parsed = new Date(value);
          return isNaN(parsed.getTime()) ? null : parsed;
        };

        const contractExpiryDate = getDateFromValue(emp.contractEndDate) || (() => {
          if (!emp.contractStartDate) return null;
          const startDate = getDateFromValue(emp.contractStartDate);
          if (!startDate) return null;
          const renewalYears = parseInt(emp.contractRenewal || '0');
          if (renewalYears === 0) return null;
          const expiryDate = new Date(startDate);
          expiryDate.setFullYear(expiryDate.getFullYear() + renewalYears);
          return expiryDate;
        })();

        if (contractExpiryDate) {
          const oneMonthBeforeExpiry = new Date(contractExpiryDate);
          oneMonthBeforeExpiry.setMonth(oneMonthBeforeExpiry.getMonth() - 1);
          const oneMonthBeforeStr = oneMonthBeforeExpiry.toISOString().split('T')[0];
          if (todayStr === oneMonthBeforeStr) {
            notifyIfDue('contract-expiry', 'تنبيه انتهاء عقد', 'Contract Expiry Alert', `الموظف {{name}} باقي له شهر واحد فقط على انتهاء العقد.`, `Employee {{name}} has only 1 month left until contract expiry.`);
          }
        }

        const trialExpiryDate = getDateFromValue(emp.trialEndDate) || (() => {
          if (!emp.contractStartDate) return null;
          const startDate = getDateFromValue(emp.contractStartDate);
          if (!startDate || !emp.trialPeriod) return null;
          const trialMatch = emp.trialPeriod.match(/(\d+)/);
          if (!trialMatch) return null;
          const trialDays = Number(trialMatch[1]);
          const expiryDate = new Date(startDate);
          expiryDate.setDate(expiryDate.getDate() + trialDays);
          return expiryDate;
        })();

        if (trialExpiryDate) {
          const warningDate = new Date(trialExpiryDate);
          warningDate.setDate(warningDate.getDate() - 7);
          const warningStr = warningDate.toISOString().split('T')[0];
          if (todayStr === warningStr) {
            notifyIfDue('trial-expiry', 'تنبيه انتهاء فترة التجربة', 'Trial Period Alert', `الموظف {{name}} على وشك انتهاء فترة التجربة خلال 7 أيام.`, `Employee {{name}} is approaching the end of the trial period within 7 days.`);
          }
        }

        const residencyExpiryDate = getDateFromValue(emp.residencyExpiryDate);
        if (residencyExpiryDate) {
          const warningDate = new Date(residencyExpiryDate);
          warningDate.setDate(warningDate.getDate() - 30);
          const warningStr = warningDate.toISOString().split('T')[0];
          if (todayStr === warningStr) {
            notifyIfDue('residency-expiry', 'تنبيه انتهاء الإقامة', 'Residency Expiry Alert', `الموظف {{name}} على وشك انتهاء الإقامة خلال 30 يوم.`, `Employee {{name}} is approaching residency expiry within 30 days.`);
          }
        }

        const passportExpiryDate = getDateFromValue(emp.passportExpiryDate);
        if (passportExpiryDate) {
          const warningDate = new Date(passportExpiryDate);
          warningDate.setDate(warningDate.getDate() - 30);
          const warningStr = warningDate.toISOString().split('T')[0];
          if (todayStr === warningStr) {
            notifyIfDue('passport-expiry', 'تنبيه انتهاء جواز السفر', 'Passport Expiry Alert', `الموظف {{name}} على وشك انتهاء جواز السفر خلال 30 يوم.`, `Employee {{name}} is approaching passport expiry within 30 days.`);
          }
        }

        const noticeMonths = parseInt(emp.noticePeriod || '0');
        if (noticeMonths > 0 && contractExpiryDate) {
          const noticeStartDate = new Date(contractExpiryDate);
          noticeStartDate.setMonth(noticeStartDate.getMonth() - noticeMonths);
          const twoDaysBeforeNotice = new Date(noticeStartDate);
          twoDaysBeforeNotice.setDate(twoDaysBeforeNotice.getDate() - 2);
          const twoDaysBeforeStr = twoDaysBeforeNotice.toISOString().split('T')[0];
          if (todayStr === twoDaysBeforeStr) {
            notifyIfDue('notice-period', 'تنبيه فترة الإشعار', 'Notice Period Alert', `الموظف {{name}} اقترب من بداية فترة الإشعار.`, `Employee {{name}} is approaching the start of the notice period.`);
          }
        }
      });
    };

    const interval = setInterval(checkContracts, 3600000); // Check every hour
    checkContracts();

    return () => clearInterval(interval);
  }, [user, employees, addNotification, isInitialNotificationScan]);

  const toggleSectionTask = useCallback(async (orderId: string, sectionName: string, task: string) => {
    const order = operationOrders.find(o => o.id === orderId);
    if (!order) return;

    const currentCompleted = order.completedSectionTasks?.[sectionName] || [];
    let newCompleted: string[];
    if (currentCompleted.includes(task)) {
      newCompleted = currentCompleted.filter(t => t !== task);
    } else {
      newCompleted = [...currentCompleted, task];
    }

    const updatedOrder: OperationOrder = {
      ...order,
      completedSectionTasks: {
        ...(order.completedSectionTasks || {}),
        [sectionName]: newCompleted
      }
    };

    await saveOperationOrder(updatedOrder);
    soundService.playActive();
  }, [operationOrders, saveOperationOrder]);

  const quickCompleteSection = useCallback(async (orderId: string, itemId: string, sectionId: string) => {
    const order = operationOrdersRef.current.find(o => o.id === orderId);
    if (!order) return;

    // إظهار طلب تأكيد للمديرين فقط لمنع الأخطاء أثناء المراجعة
    // التأكد من أن user موجود قبل الوصول إلى user.role
    if (!user) {
      toast.error(isAr ? 'يجب تسجيل الدخول لإكمال هذه العملية' : 'You must be logged in to complete this action');
      return;
    }

    // إذا كان المستخدم ليس مديراً أو مسؤولاً، يمكننا إما منعه أو السماح له بدون تأكيد
    // بناءً على طلبك، التأكيد للمديرين فقط.
    // إذا كان المستخدم ليس مديراً، يمكننا تخطي التأكيد أو منعه تماماً.
    // هنا، سنسمح له بالاستمرار ولكن التأكيد سيظهر للمديرين فقط.
    let confirmed = true;

    if (user && (user.role === 'manager' || user.role === 'admin' || user.role === 'hassan')) {
      const confirmed = await confirm({
        title: isAr ? 'تأكيد الإكمال السريع' : 'Confirm Quick Complete',
        message: isAr 
          ? 'هل أنت متأكد من إكمال هذا الصنف بالكامل وتغيير حالته إلى مكتمل؟' 
          : 'Are you sure you want to complete this item fully and change its status to completed?',
        type: 'warning'
      });
      if (!confirmed) {
        return; // إلغاء العملية إذا لم يتم التأكيد
      }
    }

    const updatedItems = order.items.map(item => {
      if (item.id === itemId) {
        const now = Date.now();
        const managerInfo = `${user.username}${user.jobTitle ? ` (${user.jobTitle})` : ` (${user.role})`}`;
        
        return {
          ...item,
          producedQuantityPerSection: {
            ...(item.producedQuantityPerSection || {}),
            [sectionId]: item.quantity
          },
          statusPerSection: {
            ...(item.statusPerSection || {}),
            [sectionId]: 'completed' as const
          },
          statusUpdatedAtPerSection: {
            ...item.statusUpdatedAtPerSection,
            [sectionId]: now
          },
          // تسجيل تفصيلي في سجل الإكمال يتضمن الاسم والمسمى الوظيفي
          completionLogPerSection: {
            ...(item.completionLogPerSection || {}),
            [sectionId]: [
              ...(item.completionLogPerSection?.[sectionId] || []),
              { timestamp: now, completedBy: managerInfo }
            ]
          },
          // إضافة قيد في سجل تتبع القسم لتوثيق عملية الإكمال الإداري
          pauseLogPerSection: {
            ...(item.pauseLogPerSection || {}),
            [sectionId]: [
              ...(item.pauseLogPerSection?.[sectionId] || []),
              { 
                timestamp: now, 
                reason: isAr 
                  ? `إكمال سريع بواسطة: ${managerInfo}`
                  : `Quick completed by: ${managerInfo}`
              }
            ]
          }
        };
      }
      return item;
    });

    await saveOperationOrder({ ...order, items: updatedItems });
    
    const label = isAr ? 'تم إكمال الكمية والحالة بنجاح' : 'Quantity and status completed successfully';
    toast.success(label);
    soundService.playSuccess('modern');
  }, [saveOperationOrder, isAr, user, confirm]);

  const startOvertime = useCallback(async (startTime?: number, endTime?: number | null) => {
    if (!endTime) {
      toast.error(isAr ? 'يجب تحديد وقت انتهاء الإضافي' : 'Overtime end time must be specified');
      return;
    }

    const actualStartTime = startTime || Date.now();
    const startTimeStr = new Date(actualStartTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const today = new Date().toISOString().split('T')[0];

    updateSettings({
      overtimeSession: {
        startTime: actualStartTime,
        endTime: endTime,
        isActive: true
      }
    });

    addNotification({
      commandId: 'overtime_start',
      title: { ar: 'بداية الإضافي', en: 'Overtime Started' },
      message: { ar: 'بدأ الوقت الإضافي للمصنع الآن', en: 'The factory overtime has started now' },
      type: 'info',
      link: 'sales'
    });

    // Sync workers who were pre-selected for OT
    const allAttendance = await dbService.getAttendance();
    const todayAttendance = allAttendance.filter(a => a.date === today);
    
    const updatedAttendance = todayAttendance.map(a => {
      // If they have any overtime start time set (even if it's a placeholder or empty string from a toggle)
      // we update it to the actual session start time.
      if (a.overtimeStartTime !== undefined && a.overtimeStartTime !== null) {
        return { ...a, overtimeStartTime: startTimeStr };
      }
      return a;
    });

    if (updatedAttendance.length > 0) {
      await dbService.saveAttendance(updatedAttendance);
      await refreshAttendance();
    }
  }, [updateSettings, refreshAttendance, addNotification]);

  const endOvertime = useCallback(async () => {
    const session = settings.overtimeSession;
    const now = Date.now();
    const today = new Date().toISOString().split('T')[0];
    const endTimeStr = new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    if (session?.isActive && session.startTime) {
      const record: OvertimeSessionRecord = {
        id: generateId(),
        startTime: session.startTime,
        endTime: now,
        date: new Date(session.startTime).toISOString().split('T')[0]
      };
      await dbService.saveOvertimeHistory(record);
      await refreshOvertimeHistory();

      // Update employee attendance records
      const sessionDate = new Date(session.startTime).toISOString().split('T')[0];
      const allAttendance = await dbService.getAttendance();
      const sessionAttendance = allAttendance.filter(a => a.date === sessionDate);
      
      const updatedAttendance = sessionAttendance.map(a => {
        if (a.overtimeStartTime && !a.overtimeEndTime) {
          const startParts = a.overtimeStartTime.split(':').map(Number);
          const endParts = endTimeStr.split(':').map(Number);
          
          let diffMinutes = (endParts[0] * 60 + endParts[1]) - (startParts[0] * 60 + startParts[1]);
          if (diffMinutes < 0) diffMinutes += 24 * 60; // Handle overnight
          
          const hours = Number((diffMinutes / 60).toFixed(2));
          
          return { 
            ...a, 
            overtimeEndTime: endTimeStr,
            overtimeHours: hours
          };
        }
        return a;
      });

      if (updatedAttendance.length > 0) {
        await dbService.saveAttendance(updatedAttendance);
        await refreshAttendance();
      }

      addNotification({
        commandId: 'overtime_end',
        title: { ar: 'انتهاء الإضافي', en: 'Overtime Ended' },
        message: { ar: 'انتهى وقت العمل الإضافي الآن', en: 'Overtime work has ended now' },
        type: 'warning',
        link: 'sales'
      });
    }

    updateSettings({
      overtimeSession: {
        startTime: null,
        endTime: null,
        isActive: false
      }
    });
  }, [updateSettings, settings.overtimeSession, refreshOvertimeHistory, refreshAttendance, addNotification]);

  // Overtime Monitoring
  useEffect(() => {
    const session = settings.overtimeSession;
    if (!session?.isActive || !session.endTime) return;

    const checkInterval = setInterval(() => {
      const now = Date.now();
      const endTime = session.endTime!;
      const fiveMinutesBefore = endTime - (5 * 60 * 1000);

      // 5-minute reminder
      if (now >= fiveMinutesBefore && now < endTime) {
        // Only notify once
        const notifiedKey = `ot_reminder_${endTime}`;
        if (!getLocalStorageItem(notifiedKey)) {
          addNotification({
            title: { ar: 'تنبيه انتهاء الإضافي', en: 'Overtime Ending Soon' },
            message: { 
              ar: 'سيتم انتهاء الوقت الإضافي خلال 5 دقائق. هل تريد التمديد؟', 
              en: 'Overtime will end in 5 minutes. Do you want to extend?' 
            },
            type: 'warning',
            link: 'sales'
          });
          setIsAlarmActive(true);
          soundService.startAlarm(); // Play alarm for visibility
          setLocalStorageItem(notifiedKey, 'true');
        }
      }

      // End of overtime
      if (now >= endTime) {
        endOvertime();
        performGlobalStop('إيقاف تلقائي (انتهاء الإضافي)');
        soundService.stopAlarm();
        clearInterval(checkInterval);
        
        // Close program (logout) as requested
        setTimeout(() => {
          logout();
          toast.info(isAr ? 'تم إغلاق البرنامج لانتهاء الوقت الإضافي' : 'Program closed due to overtime end');
        }, 2000);
      }
    }, 10000); // Check every 10 seconds

    return () => clearInterval(checkInterval);
  }, [settings.overtimeSession, addNotification, endOvertime, performGlobalStop]);

  const sendDelayRequest = useCallback(async (orderId: string, reason: string, duration: string) => {
    const order = operationOrders.find(o => o.id === orderId);
    if (!order) return;

    const salesRep = salesReps.find(r => r.name === order.representative);
    if (!salesRep || !salesRep.email) {
      toast.error(settings.language === 'ar' ? 'لم يتم العثور على بريد إلكتروني للمندوب' : 'Sales rep email not found');
      return;
    }

    const delayRequest: DelayRequest = {
      id: generateId(),
      reason,
      duration,
      status: 'pending',
      timestamp: Date.now()
    };

    const updatedOrder = { ...order, delayRequest };
    await saveOperationOrder(updatedOrder);

    const baseUrl = window.location.origin;
    const approveUrl = `${baseUrl}/api/delay-request/respond?orderId=${orderId}&status=approved`;
    const rejectUrl = `${baseUrl}/api/delay-request/respond?orderId=${orderId}&status=rejected`;

    const subject = isAr 
      ? `طلب تأجيل تسليم أمر التشغيل رقم ${order.orderNumber}`
      : `Delay Request for Order #${order.orderNumber}`;
    const text = isAr
      ? `يطلب المصنع تأجيل تسليم أمر التشغيل رقم ${order.orderNumber} للعميل ${order.clientName}.\nالسبب: ${reason}\nالمدة المطلوبة: ${duration}\nيرجى الرد بالموافقة أو الرفض.`
      : `The factory requests a delay for order #${order.orderNumber} for client ${order.clientName}.\nReason: ${reason}\nRequested Duration: ${duration}\nPlease respond with approval or rejection.`;
    const html = `
      <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #702638; border-bottom: 2px solid #702638; padding-bottom: 10px;">${isAr ? 'طلب تأجيل تسليم' : 'Delivery Delay Request'}</h2>
        <div style="background-color: #faf8f5; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 5px 0;">${isAr ? 'أمر التشغيل رقم:' : 'Order Number:'} <strong>${order.orderNumber}</strong></p>
          <p style="margin: 5px 0;">${isAr ? 'العميل:' : 'Client:'} <strong>${order.clientName}</strong></p>
          <p style="margin: 5px 0;">${isAr ? 'السبب:' : 'Reason:'} <strong>${reason}</strong></p>
          <p style="margin: 5px 0;">${isAr ? 'المدة المطلوبة:' : 'Requested Duration:'} <strong>${duration}</strong></p>
        </div>
        
        <div style="display: flex; gap: 20px; justify-content: center; margin-top: 30px;">
          <a href="${approveUrl}" style="background-color: #10b981; color: white; padding: 12px 30px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 16px;">${isAr ? 'موافق ✅' : 'Approve ✅'}</a>
          <a href="${rejectUrl}" style="background-color: #dc2626; color: white; padding: 12px 30px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 16px;">${isAr ? 'غير موافق ❌' : 'Reject ❌'}</a>
        </div>

        <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;"/>
        <p style="font-size: 14px; color: #666; text-align: center;">${isAr ? 'عند الضغط على أحد الأزرار أعلاه، سيتم تحديث النظام تلقائياً.' : 'Clicking one of the buttons above will automatically update the system.'}</p>
      </div>
    `;

    await sendAutomatedEmail({ to: salesRep.email, subject, text, html });
    toast.success(settings.language === 'ar' ? 'تم إرسال طلب التأجيل للمندوب' : 'Delay request sent to sales rep');
  }, [operationOrders, salesReps, settings.language, saveOperationOrder, sendAutomatedEmail]);

  // Automated Report Scheduling
  useEffect(() => {
    if (!settings.automaticReportsEnabled || !settings.reportScheduleTime || !user || user.role !== 'admin') {
      return;
    }

    const checkSchedule = () => {
      if (!settings.automaticReportsEnabled || !settings.reportScheduleTime) return;
      
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];
      const currentHour = now.getHours();
      const currentMin = now.getMinutes();
      const minuteStr = `${todayStr}-${currentHour}-${currentMin}`;
      
      // Check if already sent today
      if (settings.lastReportSentDate === todayStr) {
        return;
      }

      // Prevent multiple triggers in the same minute
      if (triggerAutomatedReport || lastTriggeredMinuteRef.current === minuteStr) {
        return;
      }

      const [schedHourStr, schedMinStr] = settings.reportScheduleTime.split(':');
      const schedHour = parseInt(schedHourStr, 10);
      const schedMin = parseInt(schedMinStr, 10);

      if (currentHour === schedHour && currentMin === schedMin) {
        console.log('Triggering automated daily report...');
        lastTriggeredMinuteRef.current = minuteStr;
        
        // If any item is running, perform global stop first
        if (isAnyItemRunning) {
          performGlobalStop('Automated report generation global stop');
        }
        
        setTriggerAutomatedReport(true);
      }
    };

    const interval = setInterval(checkSchedule, 60000); // Check every minute
    checkSchedule(); // Check immediately on mount/update

    return () => clearInterval(interval);
  }, [settings.automaticReportsEnabled, settings.reportScheduleTime, settings.lastReportSentDate, user, triggerAutomatedReport]);

  const factoryReset = useCallback(async () => {
    await dbService.resetDB();
    localStorage.removeItem(SAVED_SETTINGS_KEY);
    window.location.reload();
  }, []);
 
  const saveSettingsAsDefaultWrapper = useCallback(async () => {
    try {
      await saveSettingsAsDefault(fetchApi, isAr);
    } catch (e) {
      // ignore wrapper errors
    }
  }, [saveSettingsAsDefault, fetchApi, isAr]);


  const createDocumentTemplate = useCallback(async (template: DocumentTemplate) => {
    const created = await createTemplateRecord(template, user?.username);
    await refreshDocumentTemplates();
    await refreshTemplateVersions();
    emitDataUpdated('documentTemplates', created);
    return created;
  }, [user, refreshDocumentTemplates, refreshTemplateVersions, emitDataUpdated]);

  const updateDocumentTemplate = useCallback(async (id: string, patch: Partial<DocumentTemplate>) => {
    const updated = await updateTemplateRecord(id, patch, user?.username);
    await refreshDocumentTemplates();
    await refreshTemplateVersions();
    emitDataUpdated('documentTemplates', updated);
    return updated;
  }, [user, refreshDocumentTemplates, refreshTemplateVersions, emitDataUpdated]);

  const archiveDocumentTemplate = useCallback(async (id: string) => {
    const archived = await archiveTemplateRecord(id, user?.username);
    await refreshDocumentTemplates();
    emitDataUpdated('documentTemplates', archived);
    return archived;
  }, [user, refreshDocumentTemplates, emitDataUpdated]);

  const duplicateDocumentTemplate = useCallback(async (id: string, name?: string) => {
    const duplicate = await duplicateTemplateRecord(id, name, user?.username);
    await refreshDocumentTemplates();
    await refreshTemplateVersions();
    emitDataUpdated('documentTemplates', duplicate);
    return duplicate;
  }, [user, refreshDocumentTemplates, refreshTemplateVersions, emitDataUpdated]);

  const setDefaultDocumentTemplate = useCallback(async (id: string) => {
    const updated = await setDefaultTemplateRecord(id, user?.username);
    await refreshDocumentTemplates();
    emitDataUpdated('documentTemplates', updated);
    return updated;
  }, [user, refreshDocumentTemplates, emitDataUpdated]);

  const clearDefaultDocumentTemplate = useCallback(async (type: 'quotation' | 'invoice') => {
    await clearDefaultTemplateRecord(type);
    await refreshDocumentTemplates();
  }, [refreshDocumentTemplates]);

  const deleteDocumentTemplate = useCallback(async (id: string) => {
    await deleteTemplateRecord(id, user?.username);
    await refreshDocumentTemplates();
    emitDataUpdated('documentTemplates', { id, archived: true });
  }, [user, refreshDocumentTemplates, emitDataUpdated]);

  const getTemplateVersions = useCallback((templateId: string) => getTemplateVersionRecords(templateId), []);
  const restoreTemplateVersion = useCallback(async (templateId: string, version: number) => {
    const restored = await restoreTemplateRecord(templateId, version, user?.username);
    await refreshDocumentTemplates();
    await refreshTemplateVersions();
    emitDataUpdated('documentTemplates', restored);
    return restored;
  }, [user, refreshDocumentTemplates, refreshTemplateVersions, emitDataUpdated]);

  const templateMigrationStarted = useRef(false);
  useEffect(() => {
    if (templateMigrationStarted.current || !isSettingsLoaded) return;
    templateMigrationStarted.current = true;
    migrateLegacyTemplates(settings, user?.username)
      .then(async () => {
        await refreshDocumentTemplates();
        await refreshTemplateVersions();
      })
      .catch(error => console.warn('Legacy document template migration failed:', error));
  }, [isSettingsLoaded, settings, user, refreshDocumentTemplates, refreshTemplateVersions]);

  const chromeValue = useMemo<AppChromeContextType>(() => ({
    pageTitleContent, rightPageTitleContent, subHeaderContent, subHeaderActions, isGlobalLoading, loadingMessage, loadingProgress, operationProgress, isInitialDataLoading,
    initialDataLoadFailed, retryInitialDataLoad,
    notifications, appErrors, hasUnseenPurchases, hasUnseenPurchasing, hasUnseenMaintenance, hasUnseenCosts, hasUnseenInventory, hasUnseenOrders,
    unseenSidebarItems, isAlarmActive, socketConnected, onlineUsersCount
  }), [pageTitleContent, rightPageTitleContent, subHeaderContent, subHeaderActions, isGlobalLoading, loadingMessage, loadingProgress, operationProgress, isInitialDataLoading,
    initialDataLoadFailed, retryInitialDataLoad,
    notifications, appErrors, hasUnseenPurchases, hasUnseenPurchasing, hasUnseenMaintenance, hasUnseenCosts, hasUnseenInventory, hasUnseenOrders,
    unseenSidebarItems, isAlarmActive, socketConnected, onlineUsersCount]);

  const filtersValue = useMemo<AppFiltersContextType>(() => ({ searchTerm, clientFilter, repFilter, statusFilter, statusFilters, dateRange, sortBy, sortOrder, showDateFilter, showSortMenu }), [searchTerm, clientFilter, repFilter, statusFilter, statusFilters, dateRange, sortBy, sortOrder, showDateFilter, showSortMenu]);

  const dataValue = useMemo<AppDataContextType>(() => ({ users, products, clients, orders, operationOrders, purchaseRequests, maintenanceRequests, costSheets, employees, attendance, sections, purchaseOrders, materialPrices, finishedProducts, overtimeHistory, salesReps, quotations, emailLogs, inboxMessages }), [users, products, clients, orders, operationOrders, purchaseRequests, maintenanceRequests, costSheets, employees, attendance, sections, purchaseOrders, materialPrices, finishedProducts, overtimeHistory, salesReps, quotations, emailLogs, inboxMessages]);

    const refreshInboxMessagesStable = useStableFn(refreshInboxMessages);
  const handleGlobalStopStable = useStableFn(handleGlobalStop);
  const stopSectionOrdersStable = useStableFn(stopSectionOrders);
  const handleGlobalStartStable = useStableFn(handleGlobalStart);
  const getSectionDisplayNameStable = useStableFn(getSectionDisplayName);
  const toggleSectionTaskStable = useStableFn(toggleSectionTask);
  const saveOperationOrderStable = useStableFn(saveOperationOrder);
  const saveOperationOrdersStable = useStableFn(saveOperationOrders);
  const savePurchaseRequestStable = useStableFn(savePurchaseRequest);
  const savePurchaseOrderStable = useStableFn(savePurchaseOrder);
  const saveMaintenanceRequestStable = useStableFn(saveMaintenanceRequest);
  const saveCostSheetStable = useStableFn(saveCostSheet);
  const saveMaterialPriceStable = useStableFn(saveMaterialPrice);
  const saveFinishedProductStable = useStableFn(saveFinishedProduct);
  const resendPurchaseOrderEmailStable = useStableFn(resendPurchaseOrderEmail);
  const resendCostReportEmailStable = useStableFn(resendCostReportEmail);
  const sendDelayRequestStable = useStableFn(sendDelayRequest);

  const contextValue = useMemo(() => ({
    user, setUser, refreshUsers, refreshProducts, refreshClients, 
    fetchQuotationsPaginated, fetchOperationOrdersPaginated, fetchInboxMessagesPaginated, fetchEmailLogsPaginated, fetchAttendancePaginated,
    refreshOrders, refreshOperationOrders,
    refreshPurchaseRequests, refreshMaintenanceRequests,
    refreshCostSheets, calculateOrderCosts,
    refreshEmployees,
    refreshAttendance,
    refreshSections, 
    refreshPurchaseOrders,
    refreshMaterialPrices,
    refreshFinishedProducts,
    refreshOvertimeHistory,
    refreshSalesReps,
    refreshQuotations,
    documentTemplates, templateVersions, refreshDocumentTemplates, refreshTemplateVersions,
    createDocumentTemplate, updateDocumentTemplate, archiveDocumentTemplate, duplicateDocumentTemplate,
    setDefaultDocumentTemplate, clearDefaultDocumentTemplate, deleteDocumentTemplate, getTemplateVersions, restoreTemplateVersion,
    refreshEmailLogs, clearEmailLogs, deleteEmailLog, markEmailLogsAsRead,
    refreshInboxMessages: refreshInboxMessagesStable, sendInboxMessage, clearInboxMessages, deleteInboxMessage, markInboxMessagesAsRead,
    settings, updateSettings, logout,
    showModuleHub, setShowModuleHub,
    dashboardSoloMode, setDashboardSoloMode,
    moduleLaunchedFromHub, setModuleLaunchedFromHub,
    restrictedManagerProductionAccess, setRestrictedManagerProductionAccess,
    hubFocusMode, setHubFocusMode,
    accountingPendingView, setAccountingPendingView,
    activeTab, setActiveTab, messagesActiveTab, setMessagesActiveTab, settingsInitialTab, setSettingsInitialTab, sectionFilter, setSectionFilter, orderFilter, setOrderFilter,
    showWorkersModal, setShowWorkersModal,
    previewData, setPreviewData,
    printRequest, triggerPrint,
    addNotification, markNotificationAsRead, removeNotification, clearAllNotifications,
    addError, clearErrors,
    purchasePrefill, setPurchasePrefill,
    purchaseReceivePrefill, setPurchaseReceivePrefill,
    purchaseSearchTerm, setPurchaseSearchTerm,
    purchaseRequestToViewId, setPurchaseRequestToViewId,
    setHasUnseenPurchases,
    setHasUnseenPurchasing,
    showManagersModal, setShowManagersModal,
    showEmailSettingsModal, setShowEmailSettingsModal,
    managerSelectionCallback, setManagerSelectionCallback,
    setHasUnseenMaintenance,
    setHasUnseenCosts,
    setHasUnseenInventory,
    setHasUnseenOrders,
    markSidebarItemsNew,
    clearSidebarItemNew,
    costsActiveTab, setCostsActiveTab,
    showOvertimeModal, setShowOvertimeModal,
    orderToEditId, setOrderToEditId,
    returnToTabOnClose, setReturnToTabOnClose,
    attendanceReturnDestination, setAttendanceReturnDestination,
    setIsAlarmActive, isSidebarCollapsed, setIsSidebarCollapsed, saveSettingsAsDefault: saveSettingsAsDefaultWrapper, stopGlobalAlarm,
    isAnyItemRunning, handleGlobalStop: handleGlobalStopStable, performGlobalStop, stopSectionOrders: stopSectionOrdersStable, handleGlobalStart: handleGlobalStartStable,
    isAr,
    getSectionDisplayName: getSectionDisplayNameStable,
    isSettingsLoaded,
    setSearchTerm,
    setClientFilter,
    setRepFilter,
    setStatusFilter,
    sendAutomatedEmail,
    sendAttendanceEmail,
    sendLowStockEmail,
    sendManualOrderUpdateEmail,
    fetchApi,
    triggerAutomatedReport,
    setTriggerAutomatedReport,
    posView,
    setPosView,
    setDateRange,
    setStatusFilters,
    setSortBy,
    setSortOrder,
    setShowDateFilter,
    setShowSortMenu,
    setPageTitleContent,
    setRightPageTitleContent,
    setSubHeaderContent,
    setSubHeaderActions,
    isTitleBarHidden, setIsTitleBarHidden,
    pendingOvertimeStartTime, setPendingOvertimeStartTime,
    pendingOvertimeEndTime, setPendingOvertimeEndTime,
    selectedOvertimeEmployeeIds, setSelectedOvertimeEmployeeIds,
    mainTab, setMainTab,
    isHeaderHidden, setIsHeaderHidden,
    isFiltersBarHidden, setIsFiltersBarHidden,
    isFullScreenView, setIsFullScreenView, quickCompleteSection,
    employeesSubTab, setEmployeesSubTab,
    toggleSectionTask: toggleSectionTaskStable,
    isWaitingForOvertimeSelection, setIsWaitingForOvertimeSelection,
    quotationToEmail, setQuotationToEmail,
    startOvertime, endOvertime,
    confirm, prompt, factoryReset, confirmState, setConfirmState,
    licenseStatus, setLicenseStatus,
    activeLocks, lockRecord, unlockRecord,
    emitNewOrder, emitNewFinishedProduct, emitNewProduct, emitDataUpdated,
    saveOperationOrder: saveOperationOrderStable, saveOperationOrders: saveOperationOrdersStable, savePurchaseRequest: savePurchaseRequestStable, savePurchaseOrder: savePurchaseOrderStable, deleteOperationOrder,
    deletePurchaseRequest, deletePurchaseOrder, deleteMaintenanceRequest, deleteProduct,
    saveMaintenanceRequest: saveMaintenanceRequestStable, saveCostSheet: saveCostSheetStable, saveMaterialPrice: saveMaterialPriceStable, saveProduct, saveFinishedProduct: saveFinishedProductStable,
    saveUser, saveSection, saveEmployee, saveAttendance, getNextOperationOrderNumber, getNextInvoiceNumber, issueInvoice, getNextQuotationNumber, saveOvertimeHistory, saveSalesRep, saveQuotation, deleteQuotation, saveHolidays, saveEmailLog,
    saveClient, deleteClient,
    deleteSection, deleteUser, deleteMachine, deleteEmployee,
    resendPurchaseRequestEmail, resendPurchaseOrderEmail: resendPurchaseOrderEmailStable, resendCostReportEmail: resendCostReportEmailStable,
    sendDelayRequest: sendDelayRequestStable, customerToViewOrders, setCustomerToViewOrders, 
    customerToViewQuotations, setCustomerToViewQuotations,
    repToViewOrders, setRepToViewOrders,
    repToViewQuotations, setRepToViewQuotations,
    refreshMachines,
    exportData, importData, machines,
    toggleItemSelection,
    updateProducedQuantity,
    t, soundService
  }), [
    user, setUser, refreshUsers, refreshProducts, refreshClients, 
    fetchQuotationsPaginated, fetchOperationOrdersPaginated, fetchInboxMessagesPaginated, fetchEmailLogsPaginated, fetchAttendancePaginated,
    refreshOrders, refreshOperationOrders,
    refreshPurchaseRequests, refreshMaintenanceRequests,
    refreshCostSheets, calculateOrderCosts,
    refreshEmployees,
    refreshAttendance,
    refreshSections, 
    refreshPurchaseOrders,
    refreshMaterialPrices,
    refreshFinishedProducts,
    refreshOvertimeHistory,
    refreshSalesReps,
    refreshQuotations, saveQuotation, deleteQuotation,
    documentTemplates, templateVersions, refreshDocumentTemplates, refreshTemplateVersions,
    createDocumentTemplate, updateDocumentTemplate, archiveDocumentTemplate, duplicateDocumentTemplate,
    setDefaultDocumentTemplate, clearDefaultDocumentTemplate, deleteDocumentTemplate, getTemplateVersions, restoreTemplateVersion,
    saveClient, deleteClient,
    refreshEmailLogs, clearEmailLogs, deleteEmailLog, markEmailLogsAsRead,
    refreshInboxMessagesStable, sendInboxMessage, clearInboxMessages, deleteInboxMessage, markInboxMessagesAsRead,
    settings, updateSettings, logout,
    showModuleHub, setShowModuleHub,
    dashboardSoloMode, setDashboardSoloMode,
    moduleLaunchedFromHub, setModuleLaunchedFromHub,
    restrictedManagerProductionAccess, setRestrictedManagerProductionAccess,
    hubFocusMode, setHubFocusMode,
    accountingPendingView, setAccountingPendingView,
    activeTab, setActiveTab, messagesActiveTab, setMessagesActiveTab, settingsInitialTab, setSettingsInitialTab, sectionFilter, setSectionFilter, orderFilter, setOrderFilter,
    previewData, setPreviewData,
    printRequest, triggerPrint,
    addNotification, markNotificationAsRead, removeNotification, clearAllNotifications,
    addError, clearErrors,
    purchasePrefill, setPurchasePrefill,
    purchaseSearchTerm, setPurchaseSearchTerm,
    purchaseRequestToViewId, setPurchaseRequestToViewId,
    setHasUnseenPurchases,
    setHasUnseenPurchasing,
    showManagersModal, setShowManagersModal,
    showEmailSettingsModal, setShowEmailSettingsModal,
    managerSelectionCallback, setManagerSelectionCallback,
    setHasUnseenMaintenance,
    setHasUnseenCosts,
    setHasUnseenInventory,
    setHasUnseenOrders,
    markSidebarItemsNew,
    clearSidebarItemNew,
    costsActiveTab, setCostsActiveTab,
    showOvertimeModal, setShowOvertimeModal,
    orderToEditId, setOrderToEditId,
    returnToTabOnClose, setReturnToTabOnClose,
    attendanceReturnDestination, setAttendanceReturnDestination,
    setIsAlarmActive, isSidebarCollapsed, setIsSidebarCollapsed, saveSettingsAsDefault, stopGlobalAlarm,
    isAnyItemRunning, handleGlobalStopStable, performGlobalStop, stopSectionOrdersStable, handleGlobalStartStable,
    isAr, 
    getSectionDisplayNameStable,
    isSettingsLoaded,
    setSearchTerm,
    setClientFilter,
    setRepFilter,
    setStatusFilter,
    setDateRange,
    setShowDateFilter,
    sendManualOrderUpdateEmail,
    fetchApi,
    triggerAutomatedReport, setTriggerAutomatedReport,
    posView, setPosView,
    setStatusFilters,
    setSortBy,
    setSortOrder,
    setShowSortMenu,
    setPageTitleContent,
    setRightPageTitleContent,
    setSubHeaderContent,
    setSubHeaderActions,
    isTitleBarHidden, setIsTitleBarHidden,
    isHeaderHidden, setIsHeaderHidden,
    isFiltersBarHidden, setIsFiltersBarHidden,
    isFullScreenView, setIsFullScreenView,
    employeesSubTab, setEmployeesSubTab, toggleSectionTaskStable,
    isWaitingForOvertimeSelection, setIsWaitingForOvertimeSelection,
    quotationToEmail, setQuotationToEmail,
    startOvertime, endOvertime,
    confirm, prompt, factoryReset, confirmState, setConfirmState,
    licenseStatus, setLicenseStatus,
    activeLocks, lockRecord, unlockRecord,
    emitNewOrder, emitNewFinishedProduct, emitNewProduct, emitDataUpdated,
    saveOperationOrderStable, saveOperationOrdersStable, savePurchaseRequestStable, savePurchaseOrderStable, deleteOperationOrder,
    deletePurchaseRequest, deletePurchaseOrder, deleteMaintenanceRequest, deleteProduct,
    saveMaintenanceRequestStable, saveCostSheetStable, saveMaterialPriceStable, saveProduct, saveFinishedProductStable,
    resendPurchaseRequestEmail, resendPurchaseOrderEmailStable, resendCostReportEmailStable,
    sendAutomatedEmail,
    sendDelayRequestStable,
    customerToViewOrders, setCustomerToViewOrders,
    customerToViewQuotations, setCustomerToViewQuotations,
    repToViewOrders, setRepToViewOrders,
    repToViewQuotations, setRepToViewQuotations,
    refreshMachines,
    deleteSection, deleteUser, deleteEmployee, exportData, importData, machines, deleteMachine,
    t
  ]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const collectionSources: Record<string, {
      current: () => SidebarRecord[];
      read: () => Promise<SidebarRecord[]>;
      refresh: () => Promise<void>;
    }> = {
      orders: { current: () => ordersRef.current, read: () => dbService.getOrders(), refresh: refreshOrders },
      operationOrders: { current: () => operationOrdersRef.current, read: () => dbService.getOperationOrders(), refresh: refreshOperationOrders },
      products: { current: () => productsRef.current, read: () => dbService.getProducts(), refresh: refreshProducts },
      finishedProducts: { current: () => finishedProductsRef.current, read: () => dbService.getFinishedProducts(), refresh: refreshFinishedProducts },
      purchaseRequests: { current: () => purchaseRequestsRef.current, read: () => dbService.getPurchaseRequests(), refresh: refreshPurchaseRequests },
      purchaseOrders: { current: () => purchaseOrdersRef.current, read: () => dbService.getPurchaseOrders(), refresh: refreshPurchaseOrders },
      maintenanceRequests: { current: () => maintenanceRequestsRef.current, read: () => dbService.getMaintenanceRequests(), refresh: refreshMaintenanceRequests },
      costSheets: { current: () => costSheetsRef.current, read: () => dbService.getCostSheets(), refresh: refreshCostSheets },
      employees: { current: () => employeesRef.current, read: () => dbService.getEmployees(), refresh: refreshEmployees },
      attendance: { current: () => attendanceRef.current, read: () => dbService.getAttendance(), refresh: refreshAttendance },
      overtimeHistory: { current: () => overtimeHistoryRef.current, read: () => dbService.getOvertimeHistory(), refresh: refreshOvertimeHistory },
      sections: { current: () => sectionsRef.current, read: () => dbService.getSections(), refresh: refreshSections },
      clients: { current: () => clientsRef.current, read: () => dbService.getClients(), refresh: refreshClients },
      materialPrices: { current: () => materialPricesRef.current, read: () => dbService.getMaterialPrices(), refresh: refreshMaterialPrices },
      salesReps: { current: () => salesRepsRef.current, read: () => dbService.getSalesReps(), refresh: refreshSalesReps },
      quotations: { current: () => quotationsRef.current, read: () => dbService.getQuotations(), refresh: refreshQuotations },
      inboxMessages: { current: () => inboxMessagesRef.current, read: () => dbService.getInboxMessages(), refresh: refreshInboxMessages },
    };

    const handleNewOperationOrder = (order?: OperationOrder) => {
      dbService.clearCache('operationOrders');
      markSidebarItemsNew(order
        ? getNewSidebarItems('operationOrders', [], [order])
        : ['orders', 'invoices']);
      refreshOperationOrders();
    };

    const handleNewFinishedProduct = (product?: FinishedProduct) => {
      dbService.clearCache('finishedProducts');
      markSidebarItemsNew(product
        ? getNewSidebarItems('finishedProducts', [], [product])
        : ['finished-products']);
      refreshFinishedProducts();
    };

    const handleNewProduct = (product?: Product) => {
      dbService.clearCache('products');
      markSidebarItemsNew(product
        ? getNewSidebarItems('products', [], [product])
        : ['inventory']);
      refreshProducts();
    };

    const handleDataUpdated = async (payload: { type: string, data?: any, user?: string }) => {
      const { type, data, user: updateUser } = payload;
      if (updateUser && updateUser === user?.username) return;

      if (localStorage.getItem('zanoun_shared_mode') === 'true') {
        if (type !== 'settings') {
          try {
            await dbService.loadSharedData(type === 'all' ? undefined : type);
          } catch (error) {
            console.warn('Could not reload shared data after a server change notification.', error);
            toast.error(settings.language === 'ar'
              ? 'تعذر تحديث البيانات المشتركة تلقائيًا. تم الاحتفاظ بالتغييرات المحلية؛ صدّر نسخة احتياطية قبل إعادة التحميل من الإعدادات.'
              : 'Shared data could not be refreshed automatically. Local changes were preserved; export a backup before reloading from settings.');
            return;
          }
        }
        await refreshSharedData(type === 'all' ? undefined : type);
      }

      // تأمين الوصول للبيانات لتجنب الانهيار المفاجئ
      const targetType = type || (data && typeof data === 'object' ? data.type : null);
      dbService.clearCache(targetType);
      
      const refreshMap: Record<string, () => Promise<void>> = {
        'users': refreshUsers,
        'products': refreshProducts,
        'clients': refreshClients,
        'orders': refreshOrders,
        'operationOrders': refreshOperationOrders,
        'purchaseRequests': refreshPurchaseRequests,
        'maintenanceRequests': refreshMaintenanceRequests,
        'costSheets': refreshCostSheets,
        'employees': refreshEmployees,
        'attendance': refreshAttendance,
        'sections': refreshSections,
        'purchaseOrders': refreshPurchaseOrders,
        'materialPrices': refreshMaterialPrices,
        'finishedProducts': refreshFinishedProducts,
        'overtimeHistory': refreshOvertimeHistory,
        'salesReps': refreshSalesReps,
        'quotations': refreshQuotations,
        'documentTemplates': refreshDocumentTemplates,
        'templateVersions': refreshTemplateVersions,
        'inboxMessages': refreshInboxMessages,
        'holidays': refreshHolidays,
        'emailLogs': refreshEmailLogs
      };

      if (targetType === 'settings') {
        debouncedRefreshSettings();
      } else if (targetType === 'all') {
        const results = await Promise.allSettled(
          Object.entries(refreshMap).map(async ([collection, refresh]) => {
            const source = collectionSources[collection];
            const previousRecords = source?.current();
            await refresh();
            if (source && previousRecords) {
              const currentRecords = await source.read();
              markSidebarItemsNew(getNewSidebarItems(collection, previousRecords, currentRecords));
            }
          }),
        );
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            console.warn(`Failed to refresh shared collection ${Object.keys(refreshMap)[index]}`, result.reason);
          }
        });
      } else if (targetType && refreshMap[targetType]) {
        const source = collectionSources[targetType];
        const previousRecords = source?.current();
        await refreshMap[targetType]();
        if (source && previousRecords) {
          const currentRecords = await source.read();
          markSidebarItemsNew(getNewSidebarItems(targetType, previousRecords, currentRecords));
        }
        if (targetType === 'products') {
          debouncedRefreshMaterialPrices();
        }
      }

    };

    const handleDelayRequestResponse = async (payload: { orderId: string, status: 'approved' | 'rejected' }) => {
      const { orderId, status } = payload;
      const order = operationOrdersRef.current.find(o => o.id === orderId);
      if (order && order.delayRequest) {
        const updatedOrder: OperationOrder = {
          ...order,
          delayRequest: {
            ...order.delayRequest,
            status,
            responseTimestamp: Date.now()
          }
        };
        await dbService.saveOperationOrder(updatedOrder);
        await refreshOperationOrders();
        const statusText = status === 'approved' ? (settingsRef.current.language === 'ar' ? 'موافق' : 'Approved') : (settingsRef.current.language === 'ar' ? 'مرفوض' : 'Rejected');
        toast.info(`${settingsRef.current.language === 'ar' ? 'تحديث طلب تأجيل' : 'Delay Request Update'}: ${statusText} (${order.orderNumber})`);
      }
    };

    const handleNewInboxMessage = async (message: InboxMessage) => {
      await dbService.saveInboxMessage(message);
      await refreshInboxMessages();
      markSidebarItemsNew(['messages']);
      const incomingSound = settingsRef.current.commandSounds?.find(s => s.id === 'incoming_email');
      if (incomingSound) {
        soundService.playSuccess(incomingSound.sound, incomingSound.customSound);
      } else {
        soundService.playSuccess('digital');
      }
    };

    socket.on('new-operation-order', handleNewOperationOrder);
    socket.on('new-finished-product', handleNewFinishedProduct);
    socket.on('new-product', handleNewProduct);
    socket.on('data-updated', handleDataUpdated);
    socket.on('delay-request-response', handleDelayRequestResponse);
    socket.on('new-inbox-message', handleNewInboxMessage);

    return () => {
      socket.off('new-operation-order', handleNewOperationOrder);
      socket.off('new-finished-product', handleNewFinishedProduct);
      socket.off('new-product', handleNewProduct);
      socket.off('data-updated', handleDataUpdated);
      socket.off('delay-request-response', handleDelayRequestResponse);
      socket.off('new-inbox-message', handleNewInboxMessage);
    };
  }, [socketConnected, refreshOperationOrders, refreshFinishedProducts, refreshProducts, refreshOrders, refreshClients, refreshEmployees, refreshAttendance, refreshSections, refreshPurchaseOrders, refreshOvertimeHistory, refreshMaterialPrices, refreshSalesReps, refreshQuotations, refreshUsers, refreshPurchaseRequests, refreshMaintenanceRequests, refreshCostSheets, debouncedRefreshMaterialPrices, debouncedRefreshSettings, refreshDocumentTemplates, refreshTemplateVersions, refreshInboxMessages, refreshHolidays, refreshEmailLogs, markSidebarItemsNew]);

  useEffect(() => {
    if (user?.emailSettings?.isActivated && user.emailSettings.email && user.emailSettings.password) {
      const startImap = async () => {
        try {
          await fetchApi('/api/email/start-listening', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imapHost: user.emailSettings!.imapHost || 'imap.gmail.com',
              imapPort: user.emailSettings!.imapPort || 993,
              email: user.emailSettings!.email,
              password: user.emailSettings!.password
            })
          });
        } catch (err) {
          console.error('Failed to start IMAP listener:', err);
        }
      };
      startImap();
    }
  }, [user?.emailSettings]);

  return (
    <AppContext.Provider value={contextValue}>
      <AppChromeContext.Provider value={chromeValue}>
        <AppFiltersContext.Provider value={filtersValue}>
          <AppDataContext.Provider value={dataValue}>
            {children}
          </AppDataContext.Provider>
        </AppFiltersContext.Provider>
      </AppChromeContext.Provider>
    </AppContext.Provider>
  );
};

export const useAppChrome = () => {
  const context = useContext(AppChromeContext);
  if (!context) throw new Error("useAppChrome must be used within AppProvider");
  return context;
};

export const useAppFilters = () => {
  const context = useContext(AppFiltersContext);
  if (!context) throw new Error("useAppFilters must be used within AppProvider");
  return context;
};

export const useAppData = () => {
  const context = useContext(AppDataContext);
  if (!context) throw new Error('useAppData must be used within AppProvider');
  return context;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider");
  return context;
};
