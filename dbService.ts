import { fetchApi } from '@services/api';
import { Product, InventoryMovementContext, Client, Order, User, Section, UserPermissions, OperationOrder, PurchaseRequest, MaintenanceRequest, CostSheet, Employee, AttendanceRecord, PurchaseOrder, FinishedProduct, OvertimeSessionRecord, MaterialPrice, SalesRep, EmailLog, Machine, Quotation, InboxMessage, AppSettings } from './types';
import { DocumentTemplate, DocumentTemplateVersion, TemplateImportJob, TemplateAuditLog } from './src/types/documentTemplate';
import { createPasswordHash, verifyPasswordHash } from './src/utils/passwordHash';
import { getRecordTimestamp, sortNewestFirst } from './src/utils/sortNewestFirst';
import { getOperationOrderCompletionTimestamp } from './src/utils/operationOrderCompletion';
import { setLocalStorageItem } from './src/utils/localStorage';
import { collectImageDataUrls, collectLargeImageDataUrls, replaceImageDataUrls, recompressDataUrl } from './utils/imageCompression';

const SAVED_SETTINGS_KEY = 'zanoun_app_settings';
const STORAGE_KEY = 'AdFactoryDB2';
const SHARED_MODE_KEY = 'zanoun_shared_mode';
const SHARED_DB_ETAG_KEY = 'zanoun_shared_database_etag';
const SHARED_DB_CONFLICT_KEY = 'zanoun_shared_database_conflict';
const OLD_STORAGE_KEY = 'adfactory_db';
const getStorageKey = () => `${STORAGE_KEY}${isSharedMode() ? '_server' : ''}`;
const getLargeDataDBName = () => `ZanounLocalData${isSharedMode() ? 'Server' : ''}`;
const LARGE_DATA_STORE_NAME = 'collections';
const OPERATION_ORDERS_STORE_NAME = 'operationOrders';
const COLLECTION_RECORDS_STORE_NAME = 'collectionRecords';
const COLLECTION_STATE_STORE_NAME = 'collectionStates';
const IMAGE_BLOBS_STORE_NAME = 'imageBlobs';
const IMAGE_REFERENCE_PREFIX = 'indexeddb-image:';
const INDEXED_DB_COLLECTIONS = new Set<keyof DBStructure>([
  'products',
  'clients',
  'orders',
  'purchaseRequests',
  'maintenanceRequests',
  'costSheets',
  'employees',
  'attendance',
  'purchaseOrders',
  'finishedProducts',
  'overtimeHistory',
  'materialPrices',
  'salesReps',
  'emailLogs',
  'holidays',
  'quotations',
  'inboxMessages',
  'templateVersions',
  'templateImportJobs',
  'templateAuditLogs',
  'documentTemplates',
  'sections'
]);

interface DBStructure {
  products: Product[];
  clients: Client[];
  orders: Order[];
  operationOrders: OperationOrder[];
  purchaseRequests: PurchaseRequest[];
  maintenanceRequests: MaintenanceRequest[];
  users: User[];
  sections: Section[];
  costSheets: CostSheet[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  purchaseOrders: PurchaseOrder[];
  finishedProducts: FinishedProduct[];
  overtimeHistory: OvertimeSessionRecord[];
  materialPrices: MaterialPrice[];
  salesReps: SalesRep[];
  holidays: any[];
  emailLogs: EmailLog[];
  quotations: Quotation[];
  inboxMessages: InboxMessage[];
  documentTemplates: DocumentTemplate[];
  templateVersions: DocumentTemplateVersion[];
  templateImportJobs: TemplateImportJob[];
  templateAuditLogs: TemplateAuditLog[];
}

type SaveDBWaiter = {
  resolve: () => void;
  reject: (error: unknown) => void;
};

type PendingDBSave = {
  db: DBStructure;
  notifyType: string | boolean;
  waiters: SaveDBWaiter[];
};

type StoredImageBlob = { id: string; blob: Blob };
type CollectionStorageState = { key: string; recordsVersion?: number; imageVersion?: number };
type PreparedImageCollection<T> = {
  data: T[];
  blobs: StoredImageBlob[];
  imageIds: Set<string>;
  mappings: Map<string, string>;
};

type RankedRecord<T> = { value: T; index: number };

const compareRankedRecords = <T,>(
  left: RankedRecord<T>,
  right: RankedRecord<T>,
  compare: (left: T, right: T) => number,
  tieBreak: (left: RankedRecord<T>, right: RankedRecord<T>) => number = (a, b) => a.index - b.index
): number => compare(left.value, right.value) || tieBreak(left, right);

const addToBoundedRankedWindow = <T,>(
  heap: RankedRecord<T>[],
  record: RankedRecord<T>,
  maxSize: number,
  compare: (left: T, right: T) => number,
  tieBreak?: (left: RankedRecord<T>, right: RankedRecord<T>) => number
): void => {
  const compareRecords = (left: RankedRecord<T>, right: RankedRecord<T>) =>
    compareRankedRecords(left, right, compare, tieBreak);

  if (heap.length < maxSize) {
    heap.push(record);
    let child = heap.length - 1;
    while (child > 0) {
      const parent = Math.floor((child - 1) / 2);
      if (compareRecords(heap[parent], heap[child]) >= 0) break;
      [heap[parent], heap[child]] = [heap[child], heap[parent]];
      child = parent;
    }
    return;
  }

  if (compareRecords(record, heap[0]) >= 0) return;
  heap[0] = record;
  let parent = 0;
  while (true) {
    const left = parent * 2 + 1;
    const right = left + 1;
    let worst = parent;
    if (left < heap.length && compareRecords(heap[left], heap[worst]) > 0) worst = left;
    if (right < heap.length && compareRecords(heap[right], heap[worst]) > 0) worst = right;
    if (worst === parent) break;
    [heap[parent], heap[worst]] = [heap[worst], heap[parent]];
    parent = worst;
  }
};

// Check if we're in shared mode
const isSharedMode = () => {
  return localStorage.getItem(SHARED_MODE_KEY) === 'true';
};

// Load data from shared database or localStorage
const loadData = async (): Promise<DBStructure> => {
  if (isSharedMode()) {
    try {
      const response = await fetchApi('/api/database/shared');
      if (!response.ok) throw new Error(`Shared database load failed with status ${response.status}`);
      const version = response.headers.get('ETag');
      if (!version) throw new Error('Shared database response did not include its version');
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SHARED_DB_ETAG_KEY, version);
      }
      const sharedData = await response.json();
      return {
        products: sharedData.products || [],
        clients: sharedData.clients || [],
        orders: sharedData.orders || [],
        operationOrders: sharedData.operationOrders || [],
        purchaseRequests: sharedData.purchaseRequests || [],
        maintenanceRequests: sharedData.maintenanceRequests || [],
        users: sharedData.users || [],
        sections: sharedData.sections || [],
        costSheets: sharedData.costSheets || [],
        employees: sharedData.employees || [],
        attendance: sharedData.attendance || [],
        purchaseOrders: sharedData.purchaseOrders || [],
        finishedProducts: sharedData.finishedProducts || [],
        overtimeHistory: sharedData.overtimeHistory || [],
        materialPrices: sharedData.materialPrices || [],
        salesReps: sharedData.salesReps || [],
        holidays: sharedData.holidays || [],
        emailLogs: sharedData.emailLogs || [],
        quotations: sharedData.quotations || [],
        inboxMessages: sharedData.inboxMessages || [],
        documentTemplates: sharedData.documentTemplates || [],
        templateVersions: sharedData.templateVersions || [],
        templateImportJobs: sharedData.templateImportJobs || [],
        templateAuditLogs: sharedData.templateAuditLogs || []
      };
    } catch (error) {
      console.warn('Failed to load shared data:', error);
      throw error;
    }
  }
  
  // Fallback to localStorage
  const data = localStorage.getItem(getStorageKey());
  if (data) {
    try {
      return JSON.parse(data);
    } catch (e) {
      console.warn('Failed to parse local data:', e);
    }
  }
  
  // Try old key for migration
  const oldData = localStorage.getItem(OLD_STORAGE_KEY);
  if (oldData) {
    try {
      const parsed = JSON.parse(oldData);
      setLocalStorageItem(getStorageKey(), oldData);
      localStorage.removeItem(OLD_STORAGE_KEY);
      return parsed;
    } catch (e) {
      console.warn('Failed to parse old local data:', e);
    }
  }
  
  return {
    products: [],
    clients: [],
    orders: [],
    operationOrders: [],
    purchaseRequests: [],
    maintenanceRequests: [],
    users: [],
    sections: [],
    costSheets: [],
    employees: [],
    attendance: [],
    purchaseOrders: [],
    finishedProducts: [],
    overtimeHistory: [],
    materialPrices: [],
    salesReps: [],
    holidays: [],
    emailLogs: [],
    quotations: [],
    inboxMessages: [],
    documentTemplates: [],
    templateVersions: [],
    templateImportJobs: [],
    templateAuditLogs: []
  };
};

// Save data to shared database or localStorage
const saveData = async (data: DBStructure) => {
  if (isSharedMode()) {
    try {
      let version = typeof localStorage !== 'undefined'
        ? localStorage.getItem(SHARED_DB_ETAG_KEY)
        : null;
      if (!version) throw new Error('Shared database version is unavailable. Reload shared data before saving.');

      for (const [collection, items] of Object.entries(data)) {
        const response = await fetchApi('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'If-Match': version },
          body: JSON.stringify({
            type: collection,
            data: { operation: 'sync', items }
          })
        });
        if (response.status === 409 || response.status === 428) {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(SHARED_DB_CONFLICT_KEY, 'true');
          }
          throw new Error('Shared data changed on the server. Reload it before retrying this save.');
        }
        if (!response.ok) throw new Error(`Shared database sync failed with status ${response.status}`);
        const nextVersion = response.headers.get('ETag');
        if (!nextVersion) throw new Error('Shared database saved without returning its new version.');
        version = nextVersion;
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(SHARED_DB_ETAG_KEY, nextVersion);
        }
      }
    } catch (error) {
      console.warn('Failed to sync to shared database:', error);
      throw error;
    }
  } else {
    setLocalStorageItem(getStorageKey(), JSON.stringify(data));
  }
};

const defaultPermissions: UserPermissions = {
  pos: 'full',
  orders: 'full',
  purchases: 'full',
  purchasing: 'full',
  inventory: 'full',
  finishedProducts: 'full',
  costs: 'full',
  employees: 'full',
  clients: 'full',
  customers: 'full',
  reports: 'full',
  maintenance: 'full',
  settings: 'full',
  sales: 'full',
  salesReps: 'full',
  invoices: 'full',
  signatures: 'full',
  messages: 'full',
  quotations: 'full'
};

const normalizeUser = (user: User): User => ({
  ...user,
  canExport: user.canExport !== false,
  canPrint: user.canPrint !== false,
  permissions: user.permissions ? { ...defaultPermissions, ...user.permissions } : { ...defaultPermissions },
});

export const mergeAttendanceRecords = (
  existingRecords: AttendanceRecord[],
  incomingRecords: AttendanceRecord[],
  currentUser: string | null
): AttendanceRecord[] => {
  const mergedRecords = [...existingRecords];
  const recordIndexes = new Map(
    mergedRecords.map((record, index) => [`${record.employeeId}\u0000${record.date}`, index])
  );
  const newlyCreatedIndexes = new Set<number>();

  incomingRecords.forEach((record) => {
    const key = `${record.employeeId}\u0000${record.date}`;
    const index = recordIndexes.get(key);
    const updatedRecord = { ...record };
    if (currentUser) {
      if (index === undefined) updatedRecord.createdBy = currentUser;
      else if (newlyCreatedIndexes.has(index) && !updatedRecord.createdBy) {
        updatedRecord.createdBy = mergedRecords[index].createdBy;
      }
      updatedRecord.updatedBy = currentUser;
    }

    if (index !== undefined) mergedRecords[index] = updatedRecord;
    else {
      const newIndex = mergedRecords.length;
      recordIndexes.set(key, newIndex);
      newlyCreatedIndexes.add(newIndex);
      mergedRecords.push(updatedRecord);
    }
  });

  return mergedRecords;
};

const RESTRICTED_MANAGER_USER: User = {
  id: 'u-hassan-zanoun-2',
  username: 'hassan zanoun 2',
  passwordHash: 'pbkdf2-sha256$120000$889ac2ac885b3f0b723ea1c0dd491a8f$8b94bb01a83a8728486c3365dcddefafb1481228f5a0372bb17084dbb06d6156f8aad3ce8851f61c6db3ab57052cf6a5371b15291b29131fe183b3fb552576e9',
  role: 'manager',
  permissions: {
    ...defaultPermissions,
    purchases: 'none',
    purchasing: 'none',
    inventory: 'none',
    finishedProducts: 'none',
    costs: 'none',
    quotations: 'none',
  },
  canExport: false,
  canPrint: false,
};

const initialData: DBStructure = {
  users: [
    { 
      id: 'u-hassan', 
      username: 'hassan zanoun', 
      password: '00201009228334',
      role: 'hassan', 
      permissions: { ...defaultPermissions } 
    },
    RESTRICTED_MANAGER_USER
  ],
  sections: [],
  products: [],
  clients: [],
  orders: [],
  operationOrders: [],
  purchaseRequests: [],
  maintenanceRequests: [],
  costSheets: [],
  employees: [],
  attendance: [],
  purchaseOrders: [],
  finishedProducts: [],
  overtimeHistory: [],
  materialPrices: [],
  salesReps: [],
  holidays: [],
  emailLogs: [],
  quotations: [],
  inboxMessages: [],
  documentTemplates: [],
  templateVersions: [],
  templateImportJobs: [],
  templateAuditLogs: []
};

const getCollectionChangePrefix = () => `${getStorageKey()}_change_`;
const COLLECTION_CHANGE_CHANNEL = 'zanoun-db-change-v1';

const cloneCachedValue = <T,>(value: T, seen = new WeakMap<object, unknown>()): T => {
  if (value === null || typeof value !== 'object') return value;
  if (typeof structuredClone === 'function') return structuredClone(value);

  const existingClone = seen.get(value);
  if (existingClone) return existingClone as T;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (Array.isArray(value)) {
    const clone: unknown[] = [];
    seen.set(value, clone);
    value.forEach(item => clone.push(cloneCachedValue(item, seen)));
    return clone as T;
  }

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  const clone = Object.create(prototype) as Record<PropertyKey, unknown>;
  seen.set(value, clone);
  Reflect.ownKeys(value).forEach(key => {
    clone[key] = cloneCachedValue((value as Record<PropertyKey, unknown>)[key], seen);
  });
  return clone as T;
};

class DBService {
  private cache: Partial<DBStructure> = {};
  private sortedCollectionCache = new Map<keyof DBStructure, { version: number; data: unknown[] }>();
  private fullCache: DBStructure | null = null;
  private indexedDBCollectionsLoaded = new Set<keyof DBStructure>();
  private largeDataDBConnections = new Map<string, Promise<IDBDatabase>>();
  private readonly imageIdsByCollection = new Map<string, Map<string, string>>();
  private readonly availableImageBlobIds = new Set<string>();
  private versions: Record<string, number> = {};
  private listeners: ((type: string, data?: any, previousData?: any) => void)[] = [];
  private defaultTempPassword: string = '12345';
  private currentUser: string | null = null;
  private saveTimeout: NodeJS.Timeout | null = null;
  private saveIdleCallback: number | null = null;
  private notifyTimeout: NodeJS.Timeout | null = null;
  private pendingNotifications: Set<string> = new Set();
  private pendingNotificationPayloads = new Map<string, { data?: any; previousData?: any }>();
  private persistenceQueue: Promise<void> = Promise.resolve();
  private productWriteQueue: Promise<void> = Promise.resolve();
  private pendingDBSave: PendingDBSave | null = null;
  private changeChannel: BroadcastChannel | null = null;
  private readonly changeSourceId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  private changeSequence = 0;
  private readonly receivedChangeIds = new Set<string>();
  private sharedDatabaseVersion: string | null = null;
  private sharedDataNeedsResolution = false;
  private localWriteGeneration = 0;

  constructor() {
    if (typeof localStorage !== 'undefined') {
      this.sharedDatabaseVersion = localStorage.getItem(SHARED_DB_ETAG_KEY);
      this.sharedDataNeedsResolution = localStorage.getItem(SHARED_DB_CONFLICT_KEY) === 'true';
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === getStorageKey() || (!isSharedMode() && e.key === OLD_STORAGE_KEY)) {
          if (e.newValue !== null) this.applyExternalCollectionChange('all');
          return;
        }

        if (e.key?.startsWith(getCollectionChangePrefix())) {
          if (!e.newValue) return;
          try {
            this.receiveCollectionChange(JSON.parse(e.newValue));
          } catch (error) {
            console.warn('Could not process a cross-window database change marker.', error);
          }
          return;
        }

      });
    }

    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        this.changeChannel = new BroadcastChannel(COLLECTION_CHANGE_CHANNEL);
        this.changeChannel.addEventListener('message', event => {
          this.receiveCollectionChange(event.data);
        });
      } catch (error) {
        this.changeChannel = null;
        console.warn('BroadcastChannel is unavailable; database changes will use storage events.', error);
      }
    }
  }

  setDefaultTempPassword(pass: string) {
    this.defaultTempPassword = pass;
  }

  setCurrentUser(username: string | null) {
    this.currentUser = username;
  }

  setSharedDatabaseVersion(version: string | null) {
    this.sharedDatabaseVersion = version;
    if (typeof localStorage === 'undefined') return;
    try {
      if (version) localStorage.setItem(SHARED_DB_ETAG_KEY, version);
      else localStorage.removeItem(SHARED_DB_ETAG_KEY);
      if (version) {
        this.sharedDataNeedsResolution = false;
        localStorage.removeItem(SHARED_DB_CONFLICT_KEY);
      }
    } catch (error) {
      console.warn('Could not persist the shared database version; it will need to be reloaded.', error);
    }
  }

  hasUnresolvedSharedConflict(): boolean {
    return this.sharedDataNeedsResolution;
  }

  private markSharedDataConflict() {
    this.sharedDataNeedsResolution = true;
    this.setSharedDatabaseVersion(null);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(SHARED_DB_CONFLICT_KEY, 'true');
      } catch (error) {
        console.warn('Could not persist the shared data conflict marker.', error);
      }
    }
  }

  private async syncSharedDatabase(payload: { type: string; data: Record<string, unknown> }): Promise<void> {
    if (!this.sharedDatabaseVersion) {
      this.markSharedDataConflict();
      throw new Error('Shared database version is unavailable. Reload shared data before saving.');
    }

    let response: Response;
    try {
      response = await fetchApi('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'If-Match': this.sharedDatabaseVersion,
        },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      this.markSharedDataConflict();
      throw error;
    }

    if (response.status === 409 || response.status === 428) {
      this.markSharedDataConflict();
      throw new Error('Shared data changed on the server. Reload it before retrying this save.');
    }
    if (!response.ok) {
      this.markSharedDataConflict();
      throw new Error(`Shared database sync failed with status ${response.status}`);
    }

    const nextVersion = response.headers.get('ETag');
    if (!nextVersion) {
      this.markSharedDataConflict();
      throw new Error('Shared database saved but the server did not return its new version.');
    }
    this.setSharedDatabaseVersion(nextVersion);
  }

  clearCache(type?: string) {
    if (type && type !== 'all') {
      delete this.cache[type as keyof DBStructure];
      this.sortedCollectionCache.delete(type as keyof DBStructure);
      this.indexedDBCollectionsLoaded.delete(type as keyof DBStructure);
      this.fullCache = null;
      this.incrementVersion(type);
    } else {
      const previouslyLoadedCollections = this.indexedDBCollectionsLoaded;
      const retainedIndexedDBData: Partial<DBStructure> = {};
      (Object.keys(initialData) as (keyof DBStructure)[]).forEach(key => {
        if ((key === 'operationOrders' || INDEXED_DB_COLLECTIONS.has(key)) &&
            previouslyLoadedCollections.has(key) &&
            this.cache[key] !== undefined) {
          (retainedIndexedDBData as any)[key] = this.cache[key];
        }
      });
      this.cache = retainedIndexedDBData;
      this.sortedCollectionCache.clear();
      this.fullCache = null;
      this.indexedDBCollectionsLoaded.clear();
      (Object.keys(initialData) as (keyof DBStructure)[]).forEach(key => {
        this.versions[key] = (this.versions[key] || 0) + 1;
      });
      this.incrementVersion('all');
    }
  }

  getCollectionVersion(type: string): number {
    return this.versions[type] || 0;
  }

  private incrementVersion(type: string) {
    this.versions[type] = (this.versions[type] || 0) + 1;
    if (type !== 'all') this.versions['all'] = (this.versions['all'] || 0) + 1;
  }

  private applyExternalCollectionChange(collection: string): void {
    if (collection === 'all') {
      this.cache = {};
      this.sortedCollectionCache.clear();
      this.indexedDBCollectionsLoaded.clear();
      this.fullCache = null;
      (Object.keys(initialData) as (keyof DBStructure)[]).forEach(key => {
        this.versions[key] = (this.versions[key] || 0) + 1;
      });
      this.incrementVersion('all');
    } else if (Object.prototype.hasOwnProperty.call(initialData, collection)) {
      const key = collection as keyof DBStructure;
      delete this.cache[key];
      this.sortedCollectionCache.delete(key);
      this.indexedDBCollectionsLoaded.delete(key);
      this.fullCache = null;
      this.incrementVersion(collection);
    } else {
      return;
    }
    this.notify(collection, { __dbServiceExternalChange: true });
  }

  private receiveCollectionChange(message: unknown): void {
    if (!message || typeof message !== 'object') return;
    const change = message as { sourceId?: unknown; id?: unknown; collection?: unknown };
    if (change.sourceId === this.changeSourceId || typeof change.id !== 'string' ||
        typeof change.collection !== 'string' ||
        (change.collection !== 'all' && !Object.prototype.hasOwnProperty.call(initialData, change.collection)) ||
        this.receivedChangeIds.has(change.id)) {
      return;
    }

    this.receivedChangeIds.add(change.id);
    if (this.receivedChangeIds.size > 500) {
      const oldestId = this.receivedChangeIds.values().next().value;
      if (oldestId) this.receivedChangeIds.delete(oldestId);
    }
    this.applyExternalCollectionChange(change.collection);
  }

  private publishCollectionChange(collection: keyof DBStructure | 'all'): void {
    const message = {
      sourceId: this.changeSourceId,
      id: `${this.changeSourceId}:${++this.changeSequence}`,
      collection,
      version: this.versions[collection] || this.versions.all || 0,
    };
    try {
      this.changeChannel?.postMessage(message);
      if (this.changeChannel) return;
    } catch (error) {
      console.warn('Could not broadcast a database change; trying the storage-event fallback.', error);
    }

    if (typeof localStorage === 'undefined' ||
        !setLocalStorageItem(`${getCollectionChangePrefix()}${collection}`, JSON.stringify(message))) {
      console.warn(`Database change for ${String(collection)} was saved, but could not be announced to other windows.`);
    }
  }

  private enqueueOperationOrdersWrite<T>(write: () => Promise<T>, preserveCache = false): Promise<T> {
    const pendingSave = this.flushPendingDBSave();
    return pendingSave.then(() => {
      this.getDB();
      return this.enqueuePersistence(() => this.withOperationOrdersLock(async () => {
        if (!preserveCache) this.clearCache('operationOrders');
        return write();
      }));
    });
  }

  private enqueuePersistence<T>(write: () => Promise<T>): Promise<T> {
    const result = this.persistenceQueue.then(write, write);
    this.persistenceQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  private withProductsWrite<T>(write: () => Promise<T>): Promise<T> {
    const runWrite = async () => {
      const writeWithLatestData = async () => {
        if (typeof navigator !== 'undefined' && navigator.locks) {
          this.clearCache('products');
        }
        return write();
      };
      if (typeof navigator !== 'undefined' && navigator.locks) {
        return navigator.locks.request(`${getStorageKey()}:products`, writeWithLatestData);
      }
      return writeWithLatestData();
    };
    const result = this.productWriteQueue.then(runWrite, runWrite);
    this.productWriteQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  private withOperationOrdersLock<T>(write: () => Promise<T>): Promise<T> {
    if (typeof navigator === 'undefined' || !navigator.locks) return write();
    return navigator.locks.request(`${getStorageKey()}:operationOrders`, write);
  }

  private async flushPendingDBSave(): Promise<void> {
    const pending = this.pendingDBSave;
    if (!pending) return;

    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    if (this.saveIdleCallback !== null && typeof window !== 'undefined') {
      (window as any).cancelIdleCallback?.(this.saveIdleCallback);
      this.saveIdleCallback = null;
    }
    this.pendingDBSave = null;

    try {
      await this.enqueuePersistence(() =>
        this.withOperationOrdersLock(() => this.persistDatabase(pending.db))
      );
      this.publishDatabaseSnapshot(pending.db, pending.notifyType);
      this.notifyForDBSave(pending.notifyType, pending.db);
      pending.waiters.forEach(waiter => waiter.resolve());
    } catch (error) {
      pending.waiters.forEach(waiter => waiter.reject(error));
      throw error;
    }
  }

  private publishDatabaseSnapshot(db: DBStructure, notifyType: string | boolean): void {
    this.fullCache = db;
    this.sortedCollectionCache.clear();
    (Object.keys(db) as (keyof DBStructure)[]).forEach(key => {
      (this.cache as any)[key] = db[key];
      this.versions[key] = (this.versions[key] || 0) + 1;
    });
    this.incrementVersion('all');
    this.publishCollectionChange('all');
  }

  private notifyForDBSave(notifyType: string | boolean, db: DBStructure): void {
    if (notifyType === true || notifyType === 'all') {
      this.notify('all', db);
    } else if (typeof notifyType === 'string') {
      this.notify(notifyType, db);
    }
  }

  onDataChange(callback: (type: string, data?: any, previousData?: any) => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  private notify(type: string, data?: any, previousData?: any) {
    if (type === 'none') return;
    this.pendingNotifications.add(type);
    const pendingPayload = this.pendingNotificationPayloads.get(type);
    this.pendingNotificationPayloads.set(type, {
      data,
      previousData: pendingPayload?.previousData ?? previousData,
    });
    
    if (this.notifyTimeout) clearTimeout(this.notifyTimeout);
    
    this.notifyTimeout = setTimeout(() => {
      const types = Array.from(this.pendingNotifications);
      this.pendingNotifications.clear();
      
      // If 'all' is in the list, just send 'all'
      if (types.includes('all')) {
        const payload = this.pendingNotificationPayloads.get('all');
        this.listeners.forEach(l => l('all', payload?.data));
      } else {
        types.forEach(t => {
          const payload = this.pendingNotificationPayloads.get(t);
          this.listeners.forEach(l => l(t, payload?.data, payload?.previousData));
        });
      }
      this.pendingNotificationPayloads.clear();
      this.notifyTimeout = null;
    }, 0); // Immediate notification flush for faster UI updates
  }

  private getInitialData(): DBStructure {
    const copy = { ...initialData } as DBStructure;
    (Object.keys(copy) as (keyof DBStructure)[]).forEach((key) => {
      (copy as any)[key] = [...initialData[key]];
    });
    copy.users = initialData.users.map((user) => ({
      ...user,
      permissions: user.permissions ? { ...user.permissions } : user.permissions
    }));
    return copy;
  }

  private getSortedCollection<K extends keyof DBStructure>(key: K, data: DBStructure[K]): DBStructure[K] {
    const version = this.versions[key] || 0;
    const cached = this.sortedCollectionCache.get(key);
    if (cached?.version === version) return cloneCachedValue(cached.data) as DBStructure[K];

    const sorted = sortNewestFirst(data as DBStructure[K] as unknown as any[]);
    this.sortedCollectionCache.set(key, { version, data: sorted });
    return cloneCachedValue(sorted) as DBStructure[K];
  }

  private ensureCollections(db: any): boolean {
    const collections: (keyof DBStructure)[] = [
      'products', 'clients', 'orders', 'operationOrders', 
      'purchaseRequests', 'maintenanceRequests', 'users', 
      'sections', 'costSheets', 'employees', 'attendance', 'purchaseOrders',
      'finishedProducts', 'overtimeHistory', 'materialPrices', 'salesReps', 'holidays', 'emailLogs', 'quotations', 'inboxMessages',
      'documentTemplates', 'templateVersions', 'templateImportJobs', 'templateAuditLogs'
    ];
    
    let modified = false;
    collections.forEach(key => {
      if (!db[key]) {
        (db as any)[key] = [];
        modified = true;
      }
    });
    return modified;
  }

  private syncInventory(db: any): boolean {
    const products = db.products || [];
    const materialPrices = db.materialPrices || [];
    let modified = false;
    
    // Create a map for faster lookup and update it during the loop
    const priceMap = new Map(materialPrices.map((p: any) => [p.materialName.toLowerCase(), p]));
    
    products.forEach((product: any) => {
      const nameKey = product.name.toLowerCase();
      if (!priceMap.has(nameKey)) {
        const newPrice = {
          id: Math.random().toString(36).substr(2, 9),
          materialName: product.name,
          price: product.cost,
          unit: product.unit || '',
          lastUpdated: new Date().toISOString(),
          category: product.category || ''
        };
        materialPrices.push(newPrice);
        priceMap.set(nameKey, newPrice); // Update map to prevent duplicates in same loop
        modified = true;
      }
    });
    
    if (modified) {
      db.materialPrices = materialPrices;
    }
    return modified;
  }

  getDB(): DBStructure {
    if (this.fullCache) return this.fullCache;

    const initial = this.getInitialData();
    const collectionKeys = Object.keys(initial) as (keyof DBStructure)[];
    const parsedGranularCollections = new Map<keyof DBStructure, unknown[]>();
    const isMigrated = typeof localStorage !== 'undefined' ? localStorage.getItem(`${getStorageKey()}_migrated`) === 'true' : false;
    const hasAllGranularCollections = typeof localStorage !== 'undefined' && collectionKeys.every((key) => {
      if (localStorage.getItem(`${getStorageKey()}_indexed_${key}`) === 'true') return true;
      const savedCollection = localStorage.getItem(`${getStorageKey()}_${key}`);
      if (!savedCollection) return false;
      try {
        const parsed: unknown = JSON.parse(savedCollection);
        if (!Array.isArray(parsed)) return false;
        parsedGranularCollections.set(key, parsed);
        return true;
      } catch {
        return false;
      }
    });
    const hasLegacyDatabase = typeof localStorage !== 'undefined' &&
      (localStorage.getItem(getStorageKey()) !== null ||
        (!isSharedMode() && localStorage.getItem(OLD_STORAGE_KEY) !== null));
    if (typeof localStorage !== 'undefined' && (!isMigrated || (!hasAllGranularCollections && hasLegacyDatabase))) {
      // Migration logic from old key to new key
      const oldData = isSharedMode() ? null : localStorage.getItem(OLD_STORAGE_KEY);
      const data = localStorage.getItem(getStorageKey()) || oldData;
      if (data) {
        try {
          const db = JSON.parse(data);
          this.ensureCollections(db);
          this.syncInventory(db);
          
          const localCollectionsSaved = (Object.keys(db) as (keyof DBStructure)[])
            .filter(key => key !== 'operationOrders' && !INDEXED_DB_COLLECTIONS.has(key))
            .every(key => setLocalStorageItem(`${getStorageKey()}_${key}`, JSON.stringify(db[key])));
          if (localCollectionsSaved) {
            void this.migrateLegacyDatabaseToIndexedDB(db).catch(error =>
              console.error('Could not migrate legacy database to IndexedDB', error)
            );
          }
          
          this.fullCache = db;
          // Populate granular cache
          Object.keys(db).forEach(key => {
            (this.cache as any)[key] = db[key];
          });
          this.persistRestrictedManagerIfNeeded(db);
          return db;
        } catch (e) {
          console.error("Failed to parse old DB during migration", e);
        }
      }
    }

    // Reconstruct full DB from granular keys if needed
    const db: any = {};
    collectionKeys.forEach(key => {
      const parsed = parsedGranularCollections.get(key);
      if (parsed) {
        db[key] = parsed;
        return;
      }

      const data = typeof localStorage !== 'undefined' ? localStorage.getItem(`${getStorageKey()}_${key}`) : null;
      if (!data) {
        const hasIndexedData = typeof localStorage !== 'undefined' &&
          localStorage.getItem(`${getStorageKey()}_indexed_${key}`) === 'true';
        const cachedCollection = this.cache[key];
        db[key] = hasIndexedData && Array.isArray(cachedCollection) ? cachedCollection : initial[key];
        return;
      }

      try {
        const savedCollection: unknown = JSON.parse(data);
        if (!Array.isArray(savedCollection)) throw new Error('Expected a collection array');
        db[key] = savedCollection;
      } catch (error) {
        console.error(`Failed to parse collection ${key}; keeping its saved value and loading an empty collection.`, error);
        db[key] = initial[key];
      }
    });
    
    this.fullCache = db as DBStructure;
    // Populate granular cache
    Object.keys(this.fullCache).forEach(key => {
      (this.cache as any)[key] = (this.fullCache as any)[key];
    });
    this.persistRestrictedManagerIfNeeded(this.fullCache);
    return this.fullCache;
  }

  async loadLocalData(): Promise<void> {
    const collectionKeys = Object.keys(this.getInitialData()) as (keyof DBStructure)[];
    await Promise.all(collectionKeys.map(key =>
      key === 'operationOrders' ? this.getOperationOrders() : this.getCollectionAsync(key)
    ));
  }

  private persistRestrictedManagerIfNeeded(db: DBStructure): void {
    if (!this.ensureRestrictedManager(db)) return;

    void this.saveCollection('users', db.users, true)
      .then(() => setLocalStorageItem(`${getStorageKey()}_restricted_manager_seeded`, '2'))
      .catch(error => console.error('Could not persist restricted manager user', error));
  }

  private ensureRestrictedManager(db: DBStructure): boolean {
    const markerKey = `${getStorageKey()}_restricted_manager_seeded`;
    if (typeof localStorage !== 'undefined' && localStorage.getItem(markerKey) === '2') return false;

    const userIndex = (db.users || []).findIndex(user =>
      user?.username?.trim().toLowerCase() === RESTRICTED_MANAGER_USER.username.toLowerCase()
    );
    if (userIndex === -1) {
      db.users = [...(db.users || []), RESTRICTED_MANAGER_USER];
    } else {
      const existingUser = db.users[userIndex];
      db.users[userIndex] = {
        ...existingUser,
        role: 'manager',
        permissions: {
          ...defaultPermissions,
          ...RESTRICTED_MANAGER_USER.permissions,
          sectionPermissions: existingUser.permissions?.sectionPermissions,
        },
        canExport: false,
        canPrint: false,
      };
    }

    return true;
  }

  private markLocalStorageMigratedIfReady(): void {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(`${getStorageKey()}_migrated`) === 'true') return;

    const allCollectionsAvailable = typeof localStorage !== 'undefined' &&
      Object.keys(this.getInitialData()).every(key => {
        const data = localStorage.getItem(`${getStorageKey()}_${key}`);
        if (!data) return false;
        try {
          return Array.isArray(JSON.parse(data));
        } catch {
          return false;
        }
      });
    if (allCollectionsAvailable) {
      setLocalStorageItem(`${getStorageKey()}_migrated`, 'true');
    }
  }

  private async migrateLegacyDatabaseToIndexedDB(db: DBStructure): Promise<void> {
    await this.enqueuePersistence(async () => {
    let allCollectionsSaved = true;
    for (const key of Object.keys(db) as (keyof DBStructure)[]) {
      if (key === 'operationOrders' || INDEXED_DB_COLLECTIONS.has(key)) {
        let collection = db[key] as unknown[];
        try {
          if (typeof localStorage !== 'undefined' &&
              localStorage.getItem(`${getStorageKey()}_indexed_${key}`) === 'true') {
            const indexedData = await this.readLargeCollection(String(key));
            if (indexedData !== null) continue;
          }
          const granularValue = typeof localStorage !== 'undefined'
            ? localStorage.getItem(`${getStorageKey()}_${key}`)
            : null;
          if (granularValue !== null) {
            const parsed: unknown = JSON.parse(granularValue);
            if (Array.isArray(parsed)) collection = parsed;
          }
          await this.writeLargeCollection(String(key), collection);
          const markerSaved = typeof localStorage === 'undefined' ||
            setLocalStorageItem(`${getStorageKey()}_indexed_${key}`, 'true');
          if (!markerSaved) throw new Error(`Could not record IndexedDB migration for ${String(key)}`);
          this.indexedDBCollectionsLoaded.add(key);
          if (typeof localStorage !== 'undefined') {
            localStorage.removeItem(`${getStorageKey()}_${key}`);
          }
        } catch (error) {
          const savedToLocalStorage = typeof localStorage !== 'undefined' &&
            setLocalStorageItem(`${getStorageKey()}_${key}`, JSON.stringify(collection));
          if (savedToLocalStorage && typeof localStorage !== 'undefined') {
            localStorage.removeItem(`${getStorageKey()}_indexed_${key}`);
            this.indexedDBCollectionsLoaded.delete(key);
          }
          allCollectionsSaved = savedToLocalStorage && allCollectionsSaved;
          console.warn(`Could not migrate ${String(key)} to IndexedDB; ${savedToLocalStorage ? 'preserving it in localStorage' : 'legacy database remains as backup'}.`, error);
        }
      }
    }

    if (allCollectionsSaved && typeof localStorage !== 'undefined') {
      const allCollectionsAvailable = Object.keys(this.getInitialData()).every(key =>
        localStorage.getItem(`${getStorageKey()}_indexed_${key}`) === 'true' ||
        localStorage.getItem(`${getStorageKey()}_${key}`) !== null
      );
      const migrationMarked = allCollectionsAvailable &&
        setLocalStorageItem(`${getStorageKey()}_migrated`, 'true');
      if (migrationMarked) {
        localStorage.removeItem(getStorageKey());
        if (!isSharedMode()) localStorage.removeItem(OLD_STORAGE_KEY);
      }
    }
    });
  }

  private openLargeDataDB(): Promise<IDBDatabase> {
    const databaseName = getLargeDataDBName();
    const existingConnection = this.largeDataDBConnections.get(databaseName);
    if (existingConnection) return existingConnection;

    let connectionPromise: Promise<IDBDatabase>;
    connectionPromise = new Promise((resolve, reject) => {
      let settled = false;
      if (typeof indexedDB === 'undefined') {
        settled = true;
        reject(new Error('IndexedDB is not available'));
        return;
      }

      const request = indexedDB.open(databaseName, 4);
      request.onupgradeneeded = () => {
        const db = request.result;
        const transaction = request.transaction;
        const hasCollectionsStore = db.objectStoreNames.contains(LARGE_DATA_STORE_NAME);
        const collectionsStore = hasCollectionsStore
          ? transaction?.objectStore(LARGE_DATA_STORE_NAME)
          : db.createObjectStore(LARGE_DATA_STORE_NAME, { keyPath: 'key' });

        if (!db.objectStoreNames.contains(OPERATION_ORDERS_STORE_NAME)) {
          const ordersStore = db.createObjectStore(OPERATION_ORDERS_STORE_NAME, { keyPath: 'id' });
          if (collectionsStore) {
            const legacyRequest = collectionsStore.get('operationOrders');
            legacyRequest.onsuccess = () => {
              const legacyOrders = legacyRequest.result?.data;
              if (!Array.isArray(legacyOrders)) return;
              for (const order of legacyOrders) {
                if (order && typeof order.id === 'string') ordersStore.put(order);
              }
              collectionsStore.delete('operationOrders');
            };
          }
        }

        if (!db.objectStoreNames.contains(COLLECTION_RECORDS_STORE_NAME)) {
          db.createObjectStore(COLLECTION_RECORDS_STORE_NAME, { keyPath: ['collection', 'ordinal'] });
        }
        if (!db.objectStoreNames.contains(COLLECTION_STATE_STORE_NAME)) {
          db.createObjectStore(COLLECTION_STATE_STORE_NAME, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(IMAGE_BLOBS_STORE_NAME)) {
          db.createObjectStore(IMAGE_BLOBS_STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => {
        if (settled) {
          request.result.close();
          return;
        }
        settled = true;
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          if (this.largeDataDBConnections.get(databaseName) === connectionPromise) {
            this.largeDataDBConnections.delete(databaseName);
          }
        };
        resolve(database);
      };
      request.onerror = () => {
        if (settled) return;
        settled = true;
        if (this.largeDataDBConnections.get(databaseName) === connectionPromise) {
          this.largeDataDBConnections.delete(databaseName);
        }
        reject(request.error || new Error('Could not open local data database'));
      };
      request.onblocked = () => {
        if (settled) return;
        settled = true;
        if (this.largeDataDBConnections.get(databaseName) === connectionPromise) {
          this.largeDataDBConnections.delete(databaseName);
        }
        reject(new Error('Opening local data database is blocked by another application window'));
      };
    });
    this.largeDataDBConnections.set(databaseName, connectionPromise);
    void connectionPromise.catch(() => {
      if (this.largeDataDBConnections.get(databaseName) === connectionPromise) {
        this.largeDataDBConnections.delete(databaseName);
      }
    });
    return connectionPromise;
  }

  private imageCollectionRange(collection: string): IDBKeyRange {
    const prefix = `${collection}::`;
    return IDBKeyRange.bound(prefix, `${prefix}\uffff`);
  }

  private imageOwnerRange(collection: string, owner: string): IDBKeyRange {
    const prefix = `${collection}::${encodeURIComponent(owner)}::`;
    return IDBKeyRange.bound(prefix, `${prefix}\uffff`);
  }

  private async readCollectionImageState(key: string): Promise<CollectionStorageState | undefined> {
    const db = await this.openLargeDataDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(COLLECTION_STATE_STORE_NAME, 'readonly');
      const request = transaction.objectStore(COLLECTION_STATE_STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error(`Could not read ${key} storage state`));
    });
  }

  private imageReferenceId(value: unknown): string | null {
    return typeof value === 'string' && value.startsWith(IMAGE_REFERENCE_PREFIX)
      ? value.slice(IMAGE_REFERENCE_PREFIX.length)
      : null;
  }

  private collectImageReferenceIds(value: unknown, found: Set<string>): void {
    if (this.imageReferenceId(value)) {
      found.add(this.imageReferenceId(value)!);
    } else if (Array.isArray(value)) {
      for (const item of value) this.collectImageReferenceIds(item, found);
    } else if (value && typeof value === 'object') {
      for (const item of Object.values(value as Record<string, unknown>)) {
        this.collectImageReferenceIds(item, found);
      }
    }
  }

  private getImageOwner(record: unknown, index: number): string {
    if (record && typeof record === 'object') {
      const item = record as Record<string, unknown>;
      const id = item.id ?? item._id ?? item.key;
      if (typeof id === 'string' || typeof id === 'number') return `${typeof id}:${String(id)}`;
    }
    return `ordinal:${index}`;
  }

  private async prepareImages<T>(collection: string, data: T[]): Promise<PreparedImageCollection<T>> {
    const existingMappings = this.imageIdsByCollection.get(collection) || new Map<string, string>();
    const mappings = new Map<string, string>();
    const blobs: StoredImageBlob[] = [];
    const blobIds = new Set<string>();
    const storedData = data.map(record => cloneCachedValue(record));

    for (let index = 0; index < storedData.length; index += 1) {
      const record = storedData[index];
      const owner = this.getImageOwner(record, index);
      const cacheKeyPrefix = `${owner}\u0000`;
      const images = new Set<string>();
      collectImageDataUrls(record, images);
      const replacements = new Map<string, string>();

      for (const imageDataUrl of images) {
        const cacheKey = `${cacheKeyPrefix}${imageDataUrl}`;
        let id = mappings.get(cacheKey) || existingMappings.get(cacheKey);
        if (!id || (!this.availableImageBlobIds.has(id) && !blobIds.has(id))) {
          const randomId = globalThis.crypto?.randomUUID?.()
            || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
          id = `${collection}::${encodeURIComponent(owner)}::${randomId}`;
          const response = await fetch(imageDataUrl);
          if (!response.ok) throw new Error(`Could not read image data for ${collection}`);
          blobs.push({ id, blob: await response.blob() });
          blobIds.add(id);
        }
        mappings.set(cacheKey, id);
        replacements.set(imageDataUrl, `${IMAGE_REFERENCE_PREFIX}${id}`);
      }

      if (replacements.size > 0) replaceImageDataUrls(record, replacements);
    }

    const imageIds = new Set<string>();
    this.collectImageReferenceIds(storedData, imageIds);
    return { data: storedData, blobs, imageIds, mappings };
  }

  private commitImageMappings(
    collection: string,
    mappings: Map<string, string>,
    insertedIds: Iterable<string>,
    deletedIds: Iterable<string>
  ): void {
    let collectionMappings = this.imageIdsByCollection.get(collection);
    if (!collectionMappings) {
      collectionMappings = new Map<string, string>();
      this.imageIdsByCollection.set(collection, collectionMappings);
    }
    for (const [key, id] of mappings) collectionMappings.set(key, id);
    for (const id of insertedIds) this.availableImageBlobIds.add(id);
    const removed = new Set(deletedIds);
    for (const id of removed) this.availableImageBlobIds.delete(id);
    if (removed.size > 0) {
      for (const [key, id] of collectionMappings) {
        if (removed.has(id)) collectionMappings.delete(key);
      }
    }
  }

  private async blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Could not decode stored image data'));
      };
      reader.onerror = () => reject(reader.error || new Error('Could not read stored image data'));
      reader.readAsDataURL(blob);
    });
  }

  private async hydrateImageReferences<T>(data: T[], collectionHint?: string): Promise<T[]> {
    const imageIds = new Set<string>();
    this.collectImageReferenceIds(data, imageIds);
    if (imageIds.size === 0) return data;

    const db = await this.openLargeDataDB();
    const blobs = await Promise.all(Array.from(imageIds, id => new Promise<StoredImageBlob>((resolve, reject) => {
      const transaction = db.transaction(IMAGE_BLOBS_STORE_NAME, 'readonly');
      const request = transaction.objectStore(IMAGE_BLOBS_STORE_NAME).get(id);
      request.onsuccess = () => {
        if (!request.result?.blob) {
          reject(new Error(`Stored image ${id} is missing`));
          return;
        }
        resolve(request.result as StoredImageBlob);
      };
      request.onerror = () => reject(request.error || new Error(`Could not read stored image ${id}`));
    })));

    const replacements = new Map<string, string>();
    await Promise.all(blobs.map(async ({ id, blob }) => {
      const dataUrl = await this.blobToDataUrl(blob);
      replacements.set(`${IMAGE_REFERENCE_PREFIX}${id}`, dataUrl);
      this.availableImageBlobIds.add(id);

      const separator = id.indexOf('::');
      const ownerSeparator = id.indexOf('::', separator + 2);
      const collection = collectionHint || id.slice(0, separator);
      const owner = decodeURIComponent(id.slice(separator + 2, ownerSeparator));
      const collectionMappings = this.imageIdsByCollection.get(collection) || new Map<string, string>();
      collectionMappings.set(`${owner}\u0000${dataUrl}`, id);
      this.imageIdsByCollection.set(collection, collectionMappings);
    }));
    replaceImageDataUrls(data, replacements);
    return data;
  }

  private async readLargeCollection<T>(key: string): Promise<T[] | null> {
    const db = await this.openLargeDataDB();
    if (key !== 'operationOrders') {
      const state = await new Promise<{ key: string; recordsVersion: number; imageVersion?: number } | undefined>((resolve, reject) => {
        const transaction = db.transaction(COLLECTION_STATE_STORE_NAME, 'readonly');
        const request = transaction.objectStore(COLLECTION_STATE_STORE_NAME).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error(`Could not read ${key} storage state`));
      });

      if (state?.recordsVersion === 1) {
        const storedData = await new Promise<T[]>((resolve, reject) => {
          const transaction = db.transaction(COLLECTION_RECORDS_STORE_NAME, 'readonly');
          const request = transaction.objectStore(COLLECTION_RECORDS_STORE_NAME)
            .getAll(IDBKeyRange.bound([key, 0], [key, Number.MAX_SAFE_INTEGER]));
          request.onsuccess = () => resolve((request.result as Array<{ data: T }>).map(record => record.data));
          request.onerror = () => reject(request.error || new Error(`Could not read ${key} records`));
        });
        if (state.imageVersion !== 1) await this.writeRecordCollection(key, storedData);
        return this.hydrateImageReferences(storedData, key);
      }

      const legacyData = await new Promise<T[] | null>((resolve, reject) => {
        const transaction = db.transaction(LARGE_DATA_STORE_NAME, 'readonly');
        const request = transaction.objectStore(LARGE_DATA_STORE_NAME).get(key);
        request.onsuccess = () => {
          const records = request.result?.data;
          resolve(Array.isArray(records) ? records as T[] : null);
        };
        request.onerror = () => reject(request.error || new Error(`Could not read ${key} from local data database`));
      });
      if (legacyData !== null) await this.writeRecordCollection(key, legacyData);
      return legacyData;
    }

    const storedData = await new Promise<T[] | null>((resolve, reject) => {
      const transaction = db.transaction([OPERATION_ORDERS_STORE_NAME, LARGE_DATA_STORE_NAME], 'readonly');
      let collectionData: T[] | null = null;
      let operationOrders: T[] | null = null;
      let completedRequests = 0;
      const completeRequest = () => {
        completedRequests += 1;
        if (completedRequests !== 2) return;
        resolve(operationOrders ?? collectionData);
      };

      const request = transaction.objectStore(OPERATION_ORDERS_STORE_NAME).getAll();
      request.onsuccess = () => {
        operationOrders = request.result as T[];
        if (operationOrders.length === 0) operationOrders = null;
        completeRequest();
      };
      request.onerror = () => reject(request.error || new Error(`Could not read ${key} from local data database`));

      const legacyRequest = transaction.objectStore(LARGE_DATA_STORE_NAME).get(key);
      legacyRequest.onsuccess = () => {
        if (operationOrders === null && Array.isArray(legacyRequest.result?.data)) {
          collectionData = legacyRequest.result.data as T[];
        }
        completeRequest();
      };
      legacyRequest.onerror = () => reject(legacyRequest.error || new Error('Could not read empty operation-order marker'));
    });

    if (storedData === null) return null;
    const state = await new Promise<{ key: string; imageVersion?: number } | undefined>((resolve, reject) => {
      const transaction = db.transaction(COLLECTION_STATE_STORE_NAME, 'readonly');
      const request = transaction.objectStore(COLLECTION_STATE_STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not read operation-order image state'));
    });
    if (state?.imageVersion !== 1) await this.writeLargeCollection(key, storedData);
    return this.hydrateImageReferences(storedData, key);
  }

  private async writeLargeCollection<T>(key: string, data: T[]): Promise<void> {
    if (key !== 'operationOrders') {
      await this.writeRecordCollection(key, data);
      return;
    }

    const db = await this.openLargeDataDB();
    const prepared = await this.prepareImages(key, data);
    const deletedImageIds = new Set<string>();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(
        [OPERATION_ORDERS_STORE_NAME, LARGE_DATA_STORE_NAME, COLLECTION_STATE_STORE_NAME, IMAGE_BLOBS_STORE_NAME],
        'readwrite'
      );
      const ordersStore = transaction.objectStore(OPERATION_ORDERS_STORE_NAME);
      const collectionsStore = transaction.objectStore(LARGE_DATA_STORE_NAME);
      ordersStore.clear();
      collectionsStore.delete('operationOrders');
      for (const order of prepared.data as OperationOrder[]) ordersStore.put(order);
      if (data.length === 0) collectionsStore.put({ key, data: [] });
      transaction.objectStore(COLLECTION_STATE_STORE_NAME).put({ key, imageVersion: 1 });
      const imageStore = transaction.objectStore(IMAGE_BLOBS_STORE_NAME);
      for (const image of prepared.blobs) imageStore.put(image);
      const imageCursorRequest = imageStore.openCursor(this.imageCollectionRange(key));
      imageCursorRequest.onsuccess = () => {
        const cursor = imageCursorRequest.result;
        if (!cursor) return;
        const id = (cursor.value as StoredImageBlob).id;
        if (!prepared.imageIds.has(id)) {
          deletedImageIds.add(id);
          cursor.delete();
        }
        cursor.continue();
      };
      imageCursorRequest.onerror = () => reject(imageCursorRequest.error || new Error('Could not update stored images'));
      transaction.oncomplete = () => {
        this.commitImageMappings(key, prepared.mappings, prepared.blobs.map(image => image.id), deletedImageIds);
        resolve();
      };
      transaction.onerror = () => {
        reject(transaction.error || new Error(`Could not save ${key} to local data database`));
      };
      transaction.onabort = () => {
        reject(transaction.error || new Error(`Could not save ${key} to local data database`));
      };
    });
  }

  private async writeRecordCollection<T>(key: string, data: T[]): Promise<void> {
    const db = await this.openLargeDataDB();
    const sortedData = sortNewestFirst(data as unknown as any[]);
    const prepared = await this.prepareImages(key, sortedData as T[]);
    const deletedImageIds = new Set<string>();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(
        [COLLECTION_RECORDS_STORE_NAME, COLLECTION_STATE_STORE_NAME, LARGE_DATA_STORE_NAME, IMAGE_BLOBS_STORE_NAME],
        'readwrite'
      );
      const recordsStore = transaction.objectStore(COLLECTION_RECORDS_STORE_NAME);
      const range = IDBKeyRange.bound([key, 0], [key, Number.MAX_SAFE_INTEGER]);
      recordsStore.delete(range);
      prepared.data.forEach((record, ordinal) => recordsStore.put({ collection: key, ordinal, data: record }));
      transaction.objectStore(COLLECTION_STATE_STORE_NAME).put({ key, recordsVersion: 1, imageVersion: 1 });
      transaction.objectStore(LARGE_DATA_STORE_NAME).delete(key);
      const imageStore = transaction.objectStore(IMAGE_BLOBS_STORE_NAME);
      for (const image of prepared.blobs) imageStore.put(image);
      const imageCursorRequest = imageStore.openCursor(this.imageCollectionRange(key));
      imageCursorRequest.onsuccess = () => {
        const cursor = imageCursorRequest.result;
        if (!cursor) return;
        const id = (cursor.value as StoredImageBlob).id;
        if (!prepared.imageIds.has(id)) {
          deletedImageIds.add(id);
          cursor.delete();
        }
        cursor.continue();
      };
      imageCursorRequest.onerror = () => reject(imageCursorRequest.error || new Error(`Could not update ${key} images`));
      transaction.oncomplete = () => {
        this.commitImageMappings(key, prepared.mappings, prepared.blobs.map(image => image.id), deletedImageIds);
        resolve();
      };
      transaction.onerror = () => reject(transaction.error || new Error(`Could not save ${key} records`));
      transaction.onabort = () => reject(transaction.error || new Error(`Could not save ${key} records`));
    });
  }

  private async deleteLargeCollection(key: string): Promise<void> {
    const db = await this.openLargeDataDB();
    await new Promise<void>((resolve, reject) => {
      const isOperationOrders = key === 'operationOrders';
      const storeNames = isOperationOrders
        ? [OPERATION_ORDERS_STORE_NAME, COLLECTION_STATE_STORE_NAME, LARGE_DATA_STORE_NAME, IMAGE_BLOBS_STORE_NAME]
        : [COLLECTION_RECORDS_STORE_NAME, COLLECTION_STATE_STORE_NAME, LARGE_DATA_STORE_NAME, IMAGE_BLOBS_STORE_NAME];
      const transaction = db.transaction(storeNames, 'readwrite');
      transaction.objectStore(COLLECTION_STATE_STORE_NAME).delete(key);
      transaction.objectStore(IMAGE_BLOBS_STORE_NAME).delete(this.imageCollectionRange(key));
      if (isOperationOrders) {
        transaction.objectStore(OPERATION_ORDERS_STORE_NAME).clear();
        transaction.objectStore(LARGE_DATA_STORE_NAME).delete(key);
      } else {
        transaction.objectStore(COLLECTION_RECORDS_STORE_NAME)
          .delete(IDBKeyRange.bound([key, 0], [key, Number.MAX_SAFE_INTEGER]));
        transaction.objectStore(COLLECTION_STATE_STORE_NAME).delete(key);
        transaction.objectStore(LARGE_DATA_STORE_NAME).delete(key);
      }
      transaction.oncomplete = () => {
        this.imageIdsByCollection.delete(key);
        for (const id of this.availableImageBlobIds) {
          if (id.startsWith(`${key}::`)) this.availableImageBlobIds.delete(id);
        }
        resolve();
      };
      transaction.onerror = () => {
        reject(transaction.error || new Error(`Could not remove ${key} from local data database`));
      };
      transaction.onabort = () => {
        reject(transaction.error || new Error(`Could not remove ${key} from local data database`));
      };
    });
  }

  private async writeOperationOrderRecord(order: OperationOrder): Promise<void> {
    const state = await this.readCollectionImageState('operationOrders');
    if (state?.imageVersion !== 1) {
      await this.readLargeCollection<OperationOrder>('operationOrders');
    }

    const db = await this.openLargeDataDB();
    const prepared = await this.prepareImages('operationOrders', [order]);
    const owner = this.getImageOwner(order, 0);
    const deletedImageIds = new Set<string>();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(
        [OPERATION_ORDERS_STORE_NAME, COLLECTION_STATE_STORE_NAME, IMAGE_BLOBS_STORE_NAME],
        'readwrite'
      );
      transaction.objectStore(OPERATION_ORDERS_STORE_NAME).put(prepared.data[0]);
      transaction.objectStore(COLLECTION_STATE_STORE_NAME).put({ key: 'operationOrders', imageVersion: 1 });
      const imageStore = transaction.objectStore(IMAGE_BLOBS_STORE_NAME);
      for (const image of prepared.blobs) imageStore.put(image);
      const imageCursorRequest = imageStore.openCursor(this.imageOwnerRange('operationOrders', owner));
      imageCursorRequest.onsuccess = () => {
        const cursor = imageCursorRequest.result;
        if (!cursor) return;
        const id = (cursor.value as StoredImageBlob).id;
        if (!prepared.imageIds.has(id)) {
          deletedImageIds.add(id);
          cursor.delete();
        }
        cursor.continue();
      };
      imageCursorRequest.onerror = () => reject(imageCursorRequest.error || new Error('Could not update operation-order images'));
      transaction.oncomplete = () => {
        this.commitImageMappings('operationOrders', prepared.mappings, prepared.blobs.map(image => image.id), deletedImageIds);
        resolve();
      };
      transaction.onerror = () => {
        reject(transaction.error || new Error('Could not save operation order to local data database'));
      };
      transaction.onabort = () => {
        reject(transaction.error || new Error('Could not save operation order to local data database'));
      };
    });

    const persistedOrder = await this.readOperationOrderRecord(order.id);
    const originalComparable = cloneCachedValue(order);
    const persistedComparable = persistedOrder && cloneCachedValue(persistedOrder);
    const imageDataUrls = new Set<string>();
    collectImageDataUrls(originalComparable, imageDataUrls);
    if (persistedComparable) collectImageDataUrls(persistedComparable, imageDataUrls);
    const imagePlaceholders = new Map(Array.from(imageDataUrls, imageDataUrl => [imageDataUrl, '__stored-image__']));
    replaceImageDataUrls(originalComparable, imagePlaceholders);
    if (persistedComparable) replaceImageDataUrls(persistedComparable, imagePlaceholders);
    if (!persistedComparable || JSON.stringify(persistedComparable) !== JSON.stringify(originalComparable)) {
      throw new Error(`Verification failed after saving operation order ${order.id}`);
    }
  }

  private async readOperationOrderRecord(id: string): Promise<OperationOrder | null> {
    const db = await this.openLargeDataDB();
    const record = await new Promise<OperationOrder | null>((resolve, reject) => {
      const transaction = db.transaction(OPERATION_ORDERS_STORE_NAME, 'readonly');
      const request = transaction.objectStore(OPERATION_ORDERS_STORE_NAME).get(id);
      request.onsuccess = () => {
        resolve(request.result ?? null);
      };
      request.onerror = () => {
        reject(request.error || new Error(`Could not verify operation order ${id}`));
      };
    });
    if (!record) return null;
    return (await this.hydrateImageReferences([record], 'operationOrders'))[0];
  }

  private async deleteOperationOrderRecord(id: string): Promise<void> {
    const db = await this.openLargeDataDB();
    const owner = `string:${id}`;
    const deletedImageIds = new Set<string>();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([OPERATION_ORDERS_STORE_NAME, IMAGE_BLOBS_STORE_NAME], 'readwrite');
      transaction.objectStore(OPERATION_ORDERS_STORE_NAME).delete(id);
      const request = transaction.objectStore(IMAGE_BLOBS_STORE_NAME).openCursor(this.imageOwnerRange('operationOrders', owner));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        deletedImageIds.add((cursor.value as StoredImageBlob).id);
        cursor.delete();
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error('Could not delete operation-order images'));
      transaction.oncomplete = () => {
        this.commitImageMappings('operationOrders', new Map(), [], deletedImageIds);
        resolve();
      };
      transaction.onerror = () => {
        reject(transaction.error || new Error('Could not delete operation order from local data database'));
      };
      transaction.onabort = () => {
        reject(transaction.error || new Error('Could not delete operation order from local data database'));
      };
    });
  }

  private getCollection<K extends keyof DBStructure>(key: K): DBStructure[K] {
    if (this.cache[key]) return this.getSortedCollection(key, this.cache[key] as DBStructure[K]);
    
    if (typeof localStorage !== 'undefined') {
      const data = localStorage.getItem(`${getStorageKey()}_${key}`);
      if (data) {
        try {
          const parsed = JSON.parse(data);
          this.cache[key] = parsed;
          return this.getSortedCollection(key, parsed);
        } catch (e) {
          console.error(`Failed to parse collection ${key}`, e);
        }
      }
    }

    // Fallback to full DB or initial data
    const db = this.getDB();
    const fallback = db[key] || (this.getInitialData() as any)[key] || [];
    this.cache[key] = fallback;
    return this.getSortedCollection(key, fallback);
  }

  private async getCollectionAsync<K extends keyof DBStructure>(key: K): Promise<DBStructure[K]> {
    if (!INDEXED_DB_COLLECTIONS.has(key) || this.indexedDBCollectionsLoaded.has(key)) {
      return this.getCollection(key);
    }
    const initialVersion = this.versions[key] || 0;
    const indexedDBIsAuthoritative = this.isIndexedDBAuthoritative(key);

    const storageKey = `${getStorageKey()}_${key}`;
    const indexedMarkerKey = `${getStorageKey()}_indexed_${key}`;
    const hasAuthoritativeLocalFallback =
      typeof localStorage !== 'undefined' &&
      localStorage.getItem(indexedMarkerKey) !== 'true' &&
      localStorage.getItem(storageKey) !== null;

    try {
      const persistedData = hasAuthoritativeLocalFallback
        ? null
        : await this.readLargeCollection<DBStructure[K][number]>(String(key));
      if (persistedData !== null) {
        if (this.versions[key] !== initialVersion) {
          const currentData = this.cache[key] as DBStructure[K] | undefined;
          return currentData
            ? this.getSortedCollection(key, currentData)
            : this.getCollectionAsync(key);
        }
        this.cache[key] = persistedData as DBStructure[K];
        if (this.fullCache) this.fullCache[key] = persistedData as DBStructure[K];
        this.sortedCollectionCache.delete(key);
        this.incrementVersion(String(key));
        if (typeof localStorage !== 'undefined') {
          if (setLocalStorageItem(indexedMarkerKey, 'true')) {
            localStorage.removeItem(storageKey);
          }
        }
        this.indexedDBCollectionsLoaded.add(key);
        return this.getSortedCollection(key, persistedData as DBStructure[K]);
      }

      const cachedData = this.cache[key] as DBStructure[K] | undefined;
      const localData = this.getStoredCollection(key);
      const legacyData = this.getLegacyCollection(key);
      if (indexedDBIsAuthoritative && (!cachedData || cachedData.length === 0)) {
        throw new Error(`IndexedDB is the only saved copy of ${String(key)}, but its collection is missing.`);
      }
      const fallbackData = initialVersion > 0 && cachedData
        ? cachedData
        : localData ?? legacyData ?? cachedData ?? this.getCollection(key);
      let resolvedData = fallbackData;
      await this.enqueuePersistence(async () => {
        const latestPersistedData = await this.readLargeCollection<DBStructure[K][number]>(String(key));
        if (this.versions[key] !== initialVersion && !this.cache[key]) return;
        const dataToMigrate = latestPersistedData ??
          ((this.versions[key] !== initialVersion && this.cache[key])
            ? this.cache[key] as DBStructure[K]
            : fallbackData);
        if (latestPersistedData === null) {
          await this.writeLargeCollection(String(key), dataToMigrate as unknown as unknown[]);
        }
        if (typeof localStorage !== 'undefined') {
          if (setLocalStorageItem(indexedMarkerKey, 'true')) {
            localStorage.removeItem(storageKey);
          }
        }
        if (this.versions[key] !== initialVersion && this.cache[key]) {
          resolvedData = this.cache[key] as DBStructure[K];
          return;
        }
        resolvedData = dataToMigrate as DBStructure[K];
        this.indexedDBCollectionsLoaded.add(key);
        this.cache[key] = resolvedData;
        this.sortedCollectionCache.delete(key);
        this.incrementVersion(String(key));
        if (this.fullCache) this.fullCache[key] = resolvedData;
      });
      if (this.versions[key] !== initialVersion && !this.cache[key]) {
        return this.getCollectionAsync(key);
      }
      return this.getSortedCollection(key, resolvedData);
    } catch (error) {
      console.warn(`Could not load or migrate ${String(key)} to IndexedDB; using local storage.`, error);
      const cachedData = this.cache[key] as DBStructure[K] | undefined;
      if (indexedDBIsAuthoritative && (!cachedData || cachedData.length === 0)) {
        throw new Error(`Could not read the saved ${String(key)} collection from IndexedDB; refusing to replace it with an empty collection.`, { cause: error });
      }
      if (this.versions[key] !== initialVersion && cachedData) {
        return this.getSortedCollection(key, cachedData);
      }
      const localData = (this.versions[key] !== initialVersion && cachedData)
        ? cachedData
        : this.getStoredCollection(key) ?? this.getLegacyCollection(key) ?? cachedData ?? this.getCollection(key);
      this.cache[key] = localData;
      if (this.fullCache) this.fullCache[key] = localData;
      if (!indexedDBIsAuthoritative) this.indexedDBCollectionsLoaded.add(key);
      return this.getSortedCollection(key, localData);
    }
  }

  private getLegacyCollection<K extends keyof DBStructure>(key: K): DBStructure[K] | null {
    if (typeof localStorage === 'undefined') return null;
    const legacyKeys = isSharedMode() ? [getStorageKey()] : [getStorageKey(), OLD_STORAGE_KEY];
    for (const legacyKey of legacyKeys) {
      const raw = localStorage.getItem(legacyKey);
      if (!raw) continue;
      try {
        const database = JSON.parse(raw);
        if (Array.isArray(database?.[key])) return database[key] as DBStructure[K];
      } catch (error) {
        console.error(`Could not recover ${String(key)} from legacy database ${legacyKey}`, error);
      }
    }
    return null;
  }

  private getStoredCollection<K extends keyof DBStructure>(key: K): DBStructure[K] | null {
    if (typeof localStorage === 'undefined') return null;
    const storedData = localStorage.getItem(`${getStorageKey()}_${key}`);
    if (storedData === null) return null;
    try {
      const parsed: unknown = JSON.parse(storedData);
      return Array.isArray(parsed) ? parsed as DBStructure[K] : null;
    } catch (error) {
      console.error(`Could not parse stored collection ${String(key)}`, error);
      return null;
    }
  }

  private isIndexedDBAuthoritative<K extends keyof DBStructure>(key: K): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(`${getStorageKey()}_indexed_${key}`) === 'true' &&
      localStorage.getItem(`${getStorageKey()}_${key}`) === null &&
      this.getLegacyCollection(key) === null;
  }

  private snapshotDatabase(db: DBStructure): DBStructure {
    if (!db || typeof db !== 'object' || Array.isArray(db)) {
      throw new Error('Cannot save an invalid database object');
    }
    const snapshot: Record<string, unknown> = {};
    for (const key of Object.keys(this.getInitialData()) as (keyof DBStructure)[]) {
      if (!Array.isArray(db[key])) {
        throw new Error(`Cannot save database: collection ${String(key)} is missing or invalid`);
      }
      snapshot[key] = JSON.parse(JSON.stringify(db[key]));
    }
    return snapshot as unknown as DBStructure;
  }

  saveDB(db: DBStructure, notifyType: string | boolean = false, immediate = false): Promise<void> {
    const snapshot = this.snapshotDatabase(db);
    this.localWriteGeneration += 1;

    if (immediate) {
      const pendingSave = this.flushPendingDBSave();
      return this.enqueuePersistence(async () => {
        await pendingSave;
        await this.withOperationOrdersLock(() => this.persistDatabase(snapshot));
        this.publishDatabaseSnapshot(snapshot, notifyType);
        this.notifyForDBSave(notifyType, snapshot);
      });
    }

    return new Promise<void>((resolve, reject) => {
      if (this.pendingDBSave) {
        this.pendingDBSave.db = snapshot;
        this.pendingDBSave.notifyType = notifyType === 'all' || notifyType === true
          ? 'all'
          : this.pendingDBSave.notifyType || notifyType;
        this.pendingDBSave.waiters.push({ resolve, reject });
      } else {
        this.pendingDBSave = { db: snapshot, notifyType, waiters: [{ resolve, reject }] };
      }

      if (this.saveTimeout) clearTimeout(this.saveTimeout);
      if (this.saveIdleCallback !== null && typeof window !== 'undefined') {
        (window as any).cancelIdleCallback?.(this.saveIdleCallback);
        this.saveIdleCallback = null;
      }
      this.saveTimeout = setTimeout(() => {
        this.saveTimeout = null;
        if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
          this.saveIdleCallback = (window as any).requestIdleCallback(() => {
            this.saveIdleCallback = null;
            void this.flushPendingDBSave().catch(error => console.error('Failed to save database', error));
          }, { timeout: 1000 });
        } else {
          void this.flushPendingDBSave().catch(error => console.error('Failed to save database', error));
        }
      }, 300);
    });
  }

  private async persistDatabase(db: DBStructure, syncShared = true): Promise<void> {
    const keys = Object.keys(db) as (keyof DBStructure)[];
    const serialized = new Map<keyof DBStructure, string>();
    for (const key of keys) serialized.set(key, JSON.stringify(db[key]));

    const largeKeys = keys.filter(key => key === 'operationOrders' || INDEXED_DB_COLLECTIONS.has(key));
    const previousLargeData = new Map<keyof DBStructure, unknown[] | null>();
    const unreadableLargeKeys = new Set<keyof DBStructure>();
    const localKeys = new Set<string>([
      ...keys.map(key => `${getStorageKey()}_${key}`),
      ...keys.filter(key => key === 'operationOrders' || INDEXED_DB_COLLECTIONS.has(key))
        .map(key => `${getStorageKey()}_indexed_${key}`),
      `${getStorageKey()}_migrated`,
      getStorageKey(),
      ...(!isSharedMode() ? [OLD_STORAGE_KEY] : [])
    ]);
    const previousLocalData = new Map<string, string | null>();
    const changedLocalKeys = new Set<string>();
    const writtenLargeKeys = new Set<keyof DBStructure>();
    const previouslyLoadedCollections = new Set(this.indexedDBCollectionsLoaded);
    const hasLocalStorage = typeof localStorage !== 'undefined';

    if (hasLocalStorage) {
      localKeys.forEach(key => previousLocalData.set(key, localStorage.getItem(key)));
    }

    for (const key of largeKeys) {
      try {
        previousLargeData.set(key, await this.readLargeCollection(String(key)));
      } catch (error) {
        previousLargeData.set(key, null);
        unreadableLargeKeys.add(key);
        if (!hasLocalStorage) {
          throw new Error(`Cannot confirm existing ${String(key)} data before saving`, { cause: error });
        }
      }
    }

    try {
      for (const key of largeKeys) {
        const data = db[key] as unknown[];
        const storageKey = `${getStorageKey()}_${key}`;
        const markerKey = `${getStorageKey()}_indexed_${key}`;
        let persistedInIndexedDB = false;
        try {
          if (!unreadableLargeKeys.has(key)) {
            writtenLargeKeys.add(key);
            await this.writeLargeCollection(String(key), data);
            persistedInIndexedDB = true;
          }
        } catch (indexedDbError) {
          if (!hasLocalStorage) {
            throw new Error(`Could not save ${String(key)} to IndexedDB`, { cause: indexedDbError });
          }
          persistedInIndexedDB = false;
        }

        if (!persistedInIndexedDB) {
          if (!hasLocalStorage || !setLocalStorageItem(storageKey, serialized.get(key)!)) {
            throw new Error(`Could not save ${String(key)} to IndexedDB or local storage`);
          }
          if (localStorage.getItem(storageKey) !== serialized.get(key)) {
            throw new Error(`Could not verify ${String(key)} in local storage`);
          }
          changedLocalKeys.add(storageKey);
          localStorage.removeItem(markerKey);
          changedLocalKeys.add(markerKey);
          this.indexedDBCollectionsLoaded.add(key);
          continue;
        }

        if (hasLocalStorage) {
          if (!setLocalStorageItem(markerKey, 'true')) {
            if (!setLocalStorageItem(storageKey, serialized.get(key)!)) {
              throw new Error(`Could not record or preserve ${String(key)} after IndexedDB save`);
            }
            changedLocalKeys.add(storageKey);
            localStorage.removeItem(markerKey);
            changedLocalKeys.add(markerKey);
          } else {
            changedLocalKeys.add(markerKey);
            localStorage.removeItem(storageKey);
            changedLocalKeys.add(storageKey);
          }
        }
        this.indexedDBCollectionsLoaded.add(key);
      }

      for (const key of keys) {
        if (largeKeys.includes(key)) continue;
        if (!hasLocalStorage) {
          throw new Error(`Local storage is unavailable for collection ${String(key)}`);
        }
        const storageKey = `${getStorageKey()}_${key}`;
        const value = serialized.get(key)!;
        if (localStorage.getItem(storageKey) !== value) {
          if (!setLocalStorageItem(storageKey, value) || localStorage.getItem(storageKey) !== value) {
            throw new Error(`Could not save or verify collection ${String(key)} in local storage`);
          }
          changedLocalKeys.add(storageKey);
        }
      }
    } catch (error) {
      const rollbackErrors: unknown[] = [];
      const unrestoredLargeKeys = new Set<keyof DBStructure>();
      for (const key of writtenLargeKeys) {
        try {
          const previous = previousLargeData.get(key);
          if (previous === null) await this.deleteLargeCollection(String(key));
          else await this.writeLargeCollection(String(key), previous as unknown[]);
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
          unrestoredLargeKeys.add(key);
          const fallbackKey = `${getStorageKey()}_${key}`;
          const previous = previousLargeData.get(key);
          if (hasLocalStorage && previous !== null && previous !== undefined) {
            if (!setLocalStorageItem(fallbackKey, JSON.stringify(previous))) {
              rollbackErrors.push(new Error(`Could not preserve the previous ${String(key)} data during rollback`));
            } else {
              localStorage.removeItem(`${getStorageKey()}_indexed_${key}`);
            }
          }
        }
      }
      this.indexedDBCollectionsLoaded.clear();
      previouslyLoadedCollections.forEach(key => this.indexedDBCollectionsLoaded.add(key));
      for (const key of changedLocalKeys) {
        if ([...unrestoredLargeKeys].some(largeKey => key === `${getStorageKey()}_indexed_${largeKey}`)) {
          try {
            localStorage.removeItem(key);
          } catch (rollbackError) {
            rollbackErrors.push(rollbackError);
          }
          continue;
        }
        try {
          const previous = previousLocalData.get(key);
          if (previous === null || previous === undefined) localStorage.removeItem(key);
          else if (!setLocalStorageItem(key, previous)) throw new Error(`Could not restore ${key}`);
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
      if (rollbackErrors.length) {
        throw new AggregateError([error, ...rollbackErrors], 'Database save failed and rollback was incomplete');
      }
      throw error;
    }

    if (syncShared && isSharedMode()) {
      await this.syncSharedDatabase({ type: 'full', data: { operation: 'sync', db } });
    }

    if (hasLocalStorage) {
      const allCollectionsAvailable = keys.every(key => {
        if (largeKeys.includes(key)) {
          return localStorage.getItem(`${getStorageKey()}_indexed_${key}`) === 'true' ||
            localStorage.getItem(`${getStorageKey()}_${key}`) !== null;
        }
        return localStorage.getItem(`${getStorageKey()}_${key}`) !== null;
      });
      if (allCollectionsAvailable && setLocalStorageItem(`${getStorageKey()}_migrated`, 'true')) {
        localStorage.removeItem(getStorageKey());
        if (!isSharedMode()) localStorage.removeItem(OLD_STORAGE_KEY);
      }
    }
  }

  private async persistCollection<K extends keyof DBStructure>(key: K, data: DBStructure[K]): Promise<void> {
    const storageKey = `${getStorageKey()}_${key}`;
    const indexedMarkerKey = `${getStorageKey()}_indexed_${key}`;
    const previousData = this.cache[key] ??
      this.getStoredCollection(key) ??
      this.getLegacyCollection(key) ??
      ([] as DBStructure[K]);
    const serialized = JSON.stringify(data);
    if (key === 'operationOrders' || INDEXED_DB_COLLECTIONS.has(key)) {
      try {
        await this.writeLargeCollection(String(key), data as unknown[]);
        if (typeof localStorage !== 'undefined') {
          if (!setLocalStorageItem(indexedMarkerKey, 'true')) {
            if (!setLocalStorageItem(storageKey, serialized)) {
              throw new Error(`Could not mark or preserve ${String(key)} after IndexedDB save`);
            }
          } else {
            localStorage.removeItem(storageKey);
          }
        }
        this.indexedDBCollectionsLoaded.add(key);
      } catch (indexedDbError) {
        if (typeof localStorage === 'undefined' ||
            !setLocalStorageItem(storageKey, serialized) ||
            localStorage.getItem(storageKey) !== serialized) {
          throw new Error(`Could not save collection ${String(key)} to IndexedDB or local storage`, { cause: indexedDbError });
        }
        localStorage.removeItem(indexedMarkerKey);
        this.indexedDBCollectionsLoaded.add(key);
        console.warn(`IndexedDB unavailable; ${String(key)} remains in localStorage.`, indexedDbError);
      }
    } else {
      if (typeof localStorage === 'undefined' ||
          (localStorage.getItem(storageKey) !== serialized &&
            (!setLocalStorageItem(storageKey, serialized) || localStorage.getItem(storageKey) !== serialized))) {
        throw new Error(`Could not save collection ${String(key)} to local storage`);
      }
    }

    if (isSharedMode()) {
      await this.syncSharedDatabase({
        type: String(key),
        data: { operation: 'sync', items: data as unknown as unknown[] },
      });
    }

    (this.cache as any)[key] = data;
    this.sortedCollectionCache.delete(key);
    if (this.fullCache) (this.fullCache as any)[key] = data;
    this.incrementVersion(key);
    this.publishCollectionChange(key);
    this.markLocalStorageMigratedIfReady();
    this.notify(key, data, previousData);
  }

  async saveCollection<K extends keyof DBStructure>(key: K, data: DBStructure[K], immediate = false): Promise<void> {
    if (!Array.isArray(data)) throw new Error(`Cannot save invalid collection ${String(key)}`);
    this.localWriteGeneration += 1;
    const savedData = JSON.parse(JSON.stringify(data)) as DBStructure[K];
    const pendingSave = this.flushPendingDBSave();
    await this.enqueuePersistence(async () => {
      await pendingSave;
      if (key === 'operationOrders') {
        await this.withOperationOrdersLock(() => this.persistCollection(key, savedData));
      } else {
        await this.persistCollection(key, savedData);
      }
    });
  }

  // ضغط لمرة واحدة للصور الكبيرة المخزنة سابقًا؛ تُقرأ البيانات مرة ثانية قبل الحفظ كي لا تضيع تعديلات المستخدم.
  async compressStoredImages(): Promise<void> {
    const markerKey = `${getStorageKey()}_images_compressed_v1`;
    if (typeof localStorage === 'undefined' || localStorage.getItem(markerKey) === 'true') return;

    const keys: (keyof DBStructure)[] = ['operationOrders', 'employees', 'salesReps', 'finishedProducts', 'products', 'sections'];
    const load = async (key: keyof DBStructure): Promise<any[]> =>
      key === 'operationOrders' ? this.getOperationOrders() : [...(await this.getCollectionAsync(key) as any[])];

    try {
      for (const key of keys) {
        const found = new Set<string>();
        collectLargeImageDataUrls(await load(key), found);
        if (found.size === 0) continue;

        const replacements = new Map<string, string>();
        for (const original of found) {
          const compressed = await recompressDataUrl(original);
          if (compressed !== original) replacements.set(original, compressed);
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        if (replacements.size === 0) continue;

        const latest = await load(key);
        if (replaceImageDataUrls(latest, replacements)) {
          await this.saveCollection(key, latest as any);
        }
      }
      setLocalStorageItem(markerKey, 'true');
    } catch (error) {
      console.warn('Stored image compression failed; it will retry on next launch.', error);
    }
  }

  private normalizeImportedDatabase(data: unknown): DBStructure {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Invalid backup: the root value must be a database object');
    }
    const source = data as Record<string, unknown>;
    const defaults = this.getInitialData();
    const keys = Object.keys(defaults) as (keyof DBStructure)[];
    if (!Array.isArray(source.users)) {
      throw new Error('Invalid backup: users must be an array');
    }
    if (!keys.some(key => key !== 'users' && Object.prototype.hasOwnProperty.call(source, key))) {
      throw new Error('Invalid backup: no database collections were found');
    }
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(source, key) && !Array.isArray(source[key])) {
        throw new Error(`Invalid backup: ${String(key)} must be an array`);
      }
      const rows = source[key];
      if (Array.isArray(rows) && rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
        throw new Error(`Invalid backup: ${String(key)} contains an invalid record`);
      }
    }
    if (source.users.some((user: any) =>
      typeof user.id !== 'string' || !user.id.trim() ||
      typeof user.username !== 'string' || !user.username.trim()
    )) {
      throw new Error('Invalid backup: each user must have an id and username');
    }

    return Object.fromEntries(keys.map(key => [
      key,
      Array.isArray(source[key]) ? source[key] : defaults[key]
    ])) as unknown as DBStructure;
  }

  async importDB(jsonString: string): Promise<boolean> {
    const normalized = this.normalizeImportedDatabase(JSON.parse(jsonString.replace(/^\uFEFF/, '')));
    await this.saveDB(normalized, 'all', true);
    return true;
  }

  exportDB(): string {
    const exported = structuredClone(this.getDB());
    for (const collection of ['users', 'sections'] as const) {
      const records = exported[collection] as Array<User | Section>;
      for (const record of records) {
        delete record.password;
        delete record.passwordHash;
        if ('emailSettings' in record && record.emailSettings && typeof record.emailSettings === 'object') {
          delete record.emailSettings.password;
        }
      }
    }
    return JSON.stringify(exported);
  }

  async resetDB(): Promise<void> {
    const resetData = this.getInitialData();
    await this.saveDB(resetData, 'all', true);
  }

  async updateCurrentProfile(userId: string, newUsername: string, newPassword?: string) {
    const normalizedUsername = newUsername.trim();
    if (normalizedUsername.length < 3 || normalizedUsername.length > 80 ||
        (newPassword !== undefined && (newPassword.length < 12 || newPassword.length > 256))) return false;

    if (isSharedMode()) {
      const collection = userId.startsWith('dept-') ? 'sections' : 'users';
      const profile = collection === 'users'
        ? (await this.getUsers()).find(candidate => candidate.id === userId)
        : (await this.getSections()).find(candidate => `dept-${candidate.id}` === userId);
      if (!profile || !this.currentUser || profile.username !== this.currentUser) return false;

      try {
        await this.enqueuePersistence(() => this.syncSharedDatabase({
          type: collection,
          data: {
            operation: 'profile-update',
            item: { id: collection === 'users' ? userId : userId.slice('dept-'.length), username: normalizedUsername },
            ...(newPassword !== undefined ? { password: newPassword } : {}),
          },
        }));
      } catch (error) {
        console.warn('Shared profile update failed.', error);
        return false;
      }
      this.currentUser = normalizedUsername;
      this.clearCache(collection);
      return true;
    }

    // Update Admin/Manager users
    const users = await this.getUsers();
    const userIdx = users.findIndex(u => u.id === userId);
    if (userIdx > -1) {
      const currentUser = users[userIdx];
      if (!this.currentUser || currentUser.username !== this.currentUser) return false;
      const newUsers = [...users];
      const updatedUser = { ...currentUser, username: normalizedUsername };
      if (newPassword) {
        updatedUser.passwordHash = await createPasswordHash(newPassword);
        delete updatedUser.password;
      } else if (!updatedUser.passwordHash && updatedUser.password) {
        updatedUser.passwordHash = await createPasswordHash(updatedUser.password);
        delete updatedUser.password;
      }
      newUsers[userIdx] = updatedUser;
      await this.saveCollection('users', newUsers);
      this.currentUser = normalizedUsername;
      return true;
    }

    // Update Section (Department) users
    const sections = await this.getSections();
    const sectionIdx = sections.findIndex(s => `dept-${s.id}` === userId);
    if (sectionIdx > -1) {
      const currentSection = sections[sectionIdx];
      if (!this.currentUser || currentSection.username !== this.currentUser) return false;
      const newSections = [...sections];
      const updatedSection = { ...currentSection, username: normalizedUsername };
      if (newPassword) updatedSection.passwordHash = await createPasswordHash(newPassword);
      else if (!updatedSection.passwordHash && updatedSection.password) {
        updatedSection.passwordHash = await createPasswordHash(updatedSection.password);
      }
      delete updatedSection.password;
      newSections[sectionIdx] = updatedSection;
      await this.saveCollection('sections', newSections);
      this.currentUser = normalizedUsername;
      return true;
    }

    return false;
  }

  async getUsers(): Promise<User[]> {
    return [...this.getCollection('users')];
  }

  async saveUser(user: User) {
    const users = await this.getUsers();
    const index = users.findIndex(u => u.id === user.id);
    const newUsers = [...users];
    
    // Enforce 10 users limit (excluding the main admin 'hassan' if it's a new user)
    if (index === -1 && newUsers.length >= 10) {
      throw new Error('Maximum limit of 10 users reached');
    }

    const updatedUser = normalizeUser({ ...user });
    const existingUser = index > -1 ? newUsers[index] : undefined;
    if (updatedUser.password) {
      updatedUser.passwordHash = await createPasswordHash(updatedUser.password);
      delete updatedUser.password;
    } else if (!updatedUser.passwordHash && existingUser?.passwordHash) {
      updatedUser.passwordHash = existingUser.passwordHash;
    } else if (!updatedUser.passwordHash && existingUser?.password) {
      updatedUser.passwordHash = await createPasswordHash(existingUser.password);
      delete updatedUser.password;
    }
    if (this.currentUser) {
      if (index === -1) updatedUser.createdBy = this.currentUser;
      updatedUser.updatedBy = this.currentUser;
    }

    if (index > -1) newUsers[index] = updatedUser;
    else newUsers.push(updatedUser);
    await this.saveCollection('users', newUsers);
  }

  async deleteUser(id: string) {
    const users = await this.getUsers();
    const newUsers = users.filter(u => u.id !== id);
    await this.saveCollection('users', newUsers);
  }

  async login(username: string, pass: string): Promise<User | null> {
    const db = this.getDB();
    const sectionList = await this.getCollectionAsync('sections');
    
    // 1. Check regular users (Admins, Managers, etc.)
    const user = db.users.find(candidate => candidate.username === username);
    if (user) {
      const passwordMatches = user.passwordHash
        ? await verifyPasswordHash(pass, user.passwordHash)
        : user.password === pass || (!user.password && pass === this.defaultTempPassword);
      if (passwordMatches) {
        const safeUser = { ...user };
        delete safeUser.password;
        delete safeUser.passwordHash;
        return normalizeUser(safeUser);
      }
    }
    
    // 2. Check department users (Sections)
    const section = (sectionList || []).find(s => s.username === username);
    const sectionPasswordMatches = section?.passwordHash
      ? await verifyPasswordHash(pass, section.passwordHash)
      : section?.password === pass;
    if (section && sectionPasswordMatches) {
      return {
        id: `dept-${section.id}`,
        username: section.username!,
        role: 'department',
        jobTitle: section.name,
        permissions: {
          ...defaultPermissions,
          pos: 'none',
          orders: 'full',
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
          invoices: 'none'
        }
      };
    }
    
    return null;
  }

  // Sections
  async getSections(): Promise<Section[]> {
    return [...((await this.getCollectionAsync('sections')) || [])].filter(s => s && typeof s === 'object');
  }

  async saveSection(section: Section) {
    if (!section || !section.id) return;
    const sections = await this.getSections();
    const filteredSections = sections.filter(s => s && typeof s === 'object');
    
    // Automatically calculate section operating cost based on machines
    const oldSection = filteredSections.find(s => s.id === section.id);
    const updatedMachines = (section.machines || []).map(m => {
      const oldMachine = oldSection?.machines?.find(om => om.id === m.id);
      const updatedMachine = { ...m };
      if (this.currentUser) {
        if (!oldMachine) updatedMachine.createdBy = this.currentUser;
        updatedMachine.updatedBy = this.currentUser;
      }
      return updatedMachine;
    });

    const totalMachineCost = updatedMachines.reduce((sum, m) => sum + (m.operatingCostPerHour || 0), 0);
    const updatedSection = { ...section, machines: updatedMachines, operatingCostPerHour: totalMachineCost };

    const index = filteredSections.findIndex(s => s.id === updatedSection.id);
    const existingSection = index > -1 ? filteredSections[index] : undefined;
    if (updatedSection.password) {
      updatedSection.passwordHash = await createPasswordHash(updatedSection.password);
    } else if (!updatedSection.passwordHash && existingSection?.passwordHash) {
      updatedSection.passwordHash = existingSection.passwordHash;
    } else if (!updatedSection.passwordHash && existingSection?.password) {
      updatedSection.passwordHash = await createPasswordHash(existingSection.password);
    }
    delete updatedSection.password;
    if (this.currentUser) {
      if (index === -1) updatedSection.createdBy = this.currentUser;
      updatedSection.updatedBy = this.currentUser;
    }

    const newSections = [...filteredSections];
    if (index > -1) newSections[index] = updatedSection;
    else newSections.push(updatedSection);
    await this.saveCollection('sections', newSections);
  }

  async deleteSection(id: string) {
    const sections = await this.getSections();
    const newSections = sections.filter(s => s && s.id !== id);
    await this.saveCollection('sections', newSections);
  }

  // Operation Orders
  async saveOperationOrders(orders: OperationOrder[]) {
    this.localWriteGeneration += 1;
    return this.enqueueOperationOrdersWrite(async () => {
      const currentOrders = await this.readOperationOrders(false);
      const newOrders = [...currentOrders];

      for (const order of orders) {
        const index = newOrders.findIndex(o => o.id === order.id);
        const updatedOrder = { ...order };
        if (this.currentUser) {
          if (index === -1) updatedOrder.createdBy = this.currentUser;
          updatedOrder.updatedBy = this.currentUser;
        }
        if (index > -1) newOrders[index] = updatedOrder;
        else newOrders.push(updatedOrder);
      }

      await this.persistCollection('operationOrders', newOrders);
    });
  }

  async getOperationOrders(): Promise<OperationOrder[]> {
    return this.readOperationOrders(true);
  }

  private async readOperationOrders(migrateToIndexedDB: boolean): Promise<OperationOrder[]> {
    const initialVersion = this.versions.operationOrders || 0;
    const cachedOrders = this.cache.operationOrders;
    if (this.indexedDBCollectionsLoaded.has('operationOrders') && cachedOrders) {
      return cloneCachedValue(cachedOrders);
    }
    const indexedDBIsAuthoritative = this.isIndexedDBAuthoritative('operationOrders');

    try {
      const canUseIndexedDB = typeof localStorage === 'undefined' ||
        localStorage.getItem(`${getStorageKey()}_indexed_operationOrders`) === 'true' ||
        localStorage.getItem(`${getStorageKey()}_operationOrders`) === null;
      const persistedOrders = canUseIndexedDB
        ? await this.readLargeCollection<OperationOrder>('operationOrders')
        : null;
      if (persistedOrders !== null) {
        if (this.versions.operationOrders !== initialVersion) {
          const currentOrders = this.cache.operationOrders;
          return currentOrders
            ? cloneCachedValue(currentOrders)
            : this.readOperationOrders(migrateToIndexedDB);
        }
        const sortedOrders = sortNewestFirst(persistedOrders);
        this.cache.operationOrders = sortedOrders;
        if (this.fullCache) this.fullCache.operationOrders = sortedOrders;
        this.sortedCollectionCache.delete('operationOrders');
        this.incrementVersion('operationOrders');
        this.indexedDBCollectionsLoaded.add('operationOrders');
        if (typeof localStorage !== 'undefined') {
          if (setLocalStorageItem(`${getStorageKey()}_indexed_operationOrders`, 'true')) {
            localStorage.removeItem(`${getStorageKey()}_operationOrders`);
          }
        }
        return this.getSortedCollection('operationOrders', sortedOrders);
      }
      if (indexedDBIsAuthoritative && (!cachedOrders || cachedOrders.length === 0)) {
        throw new Error('IndexedDB is the only saved copy of operation orders, but its collection is missing.');
      }
    } catch (error) {
      console.warn('Could not read operation orders from IndexedDB; using localStorage.', error);
      if (indexedDBIsAuthoritative && (!cachedOrders || cachedOrders.length === 0)) {
        throw new Error('Could not read saved operation orders from IndexedDB; refusing to replace them with an empty collection.', { cause: error });
      }
    }

    const currentCachedOrders = this.cache.operationOrders;
    const orders = [
      ...(initialVersion > 0 && currentCachedOrders
        ? currentCachedOrders
        : this.getStoredCollection('operationOrders') ??
          this.getLegacyCollection('operationOrders') ??
          currentCachedOrders ??
          this.getCollection('operationOrders'))
    ];
    let finalOrders = orders;
    let migrationCompleted = false;
    try {
      const migrate = async () => {
        const latest = await this.readLargeCollection<OperationOrder>('operationOrders');
        const versionAtRead = this.versions.operationOrders || 0;
        if (versionAtRead !== initialVersion && !this.cache.operationOrders) return;
        const dataToWrite = latest ??
          ((versionAtRead !== initialVersion && this.cache.operationOrders)
            ? this.cache.operationOrders
            : orders);
        if (latest === null) await this.writeLargeCollection('operationOrders', dataToWrite);
        if (typeof localStorage !== 'undefined') {
          if (setLocalStorageItem(`${getStorageKey()}_indexed_operationOrders`, 'true')) {
            localStorage.removeItem(`${getStorageKey()}_operationOrders`);
          }
        }
        if (this.versions.operationOrders !== initialVersion && !this.cache.operationOrders) return;
        if (this.versions.operationOrders !== initialVersion && this.cache.operationOrders) {
          finalOrders = this.cache.operationOrders;
          return;
        }
        finalOrders = sortNewestFirst(dataToWrite);
        this.cache.operationOrders = finalOrders;
        this.sortedCollectionCache.delete('operationOrders');
        this.incrementVersion('operationOrders');
        if (this.fullCache) this.fullCache.operationOrders = this.cache.operationOrders;
        migrationCompleted = true;
      };
      if (migrateToIndexedDB) {
        await this.enqueuePersistence(() =>
          this.withOperationOrdersLock(migrate)
        );
      } else {
        await migrate();
      }
      if (migrationCompleted) {
        this.indexedDBCollectionsLoaded.add('operationOrders');
      }
    } catch (error) {
      console.warn('Could not migrate operation orders to IndexedDB; keeping localStorage data.', error);
    }
    if (this.versions.operationOrders !== initialVersion && !this.cache.operationOrders) {
      return this.readOperationOrders(migrateToIndexedDB);
    }
    return cloneCachedValue(finalOrders);
  }

  private getOrderDateKey(order: OperationOrder, mode: 'registration' | 'scheduled_delivery' | 'actual_delivery' = 'registration'): string | null {
    const parseDateKey = (value: any): string | null => {
      if (!value) return null;
      if (typeof value === 'number') {
        const date = new Date(value);
        return isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
      }
      const text = String(value).trim();
      const isoMatch = text.match(/^(\d{4}-\d{2}-\d{2})/);
      if (isoMatch) return isoMatch[1];
      const altMatch = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
      if (altMatch) {
        const first = Number(altMatch[1]);
        const second = Number(altMatch[2]);
        const month = first > 12 ? second : first;
        const day = first > 12 ? first : second;
        if (month < 1 || month > 12 || day < 1 || day > 31) return null;
        return `${altMatch[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
      const date = new Date(text);
      return isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
    };

    if (mode === 'scheduled_delivery') {
      return parseDateKey(order.deadline);
    }

    if (mode === 'actual_delivery') {
      return parseDateKey(order.deliveryDate) || parseDateKey(order.deliveryTimestamp);
    }

    return parseDateKey(order.registrationTimestamp ?? order.registrationDate);
  }

  private getStatusDateKey(order: OperationOrder, status: string): string | null {
    if (!order || !order.statusHistory || order.statusHistory.length === 0) return null;
    const history = [...order.statusHistory].reverse();
    const match = history.find(h => String(h.status) === String(status));
    if (!match || !match.ts) return null;
    const date = new Date(match.ts);
    return isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
  }

  async saveOperationOrder(
    order: OperationOrder,
    options: { syncSingleRecord?: boolean; skipLocalNotification?: boolean } = {}
  ) {
    const { syncSingleRecord = false, skipLocalNotification = false } = options;
    this.localWriteGeneration += 1;
    const cachedOrders = syncSingleRecord ? this.cache.operationOrders : undefined;
    return this.enqueueOperationOrdersWrite(async () => {
      const orders = cachedOrders
        ? [...cachedOrders]
        : await this.readOperationOrders(false);
      const index = orders.findIndex(o => o.id === order.id);
      const newOrders = [...orders];
      const updatedOrder = { ...order };
      if (this.currentUser) {
        if (index === -1) updatedOrder.createdBy = this.currentUser;
        updatedOrder.updatedBy = this.currentUser;
      }
      if (index > -1) newOrders[index] = updatedOrder;
      else newOrders.push(updatedOrder);

      let indexedDBWriteSucceeded = false;
      try {
        const hasAuthoritativeLocalFallback = typeof localStorage !== 'undefined' &&
          localStorage.getItem(`${getStorageKey()}_indexed_operationOrders`) !== 'true' &&
          localStorage.getItem(`${getStorageKey()}_operationOrders`) !== null;
        if (syncSingleRecord && !hasAuthoritativeLocalFallback) {
          await this.writeOperationOrderRecord(updatedOrder);
        } else if (hasAuthoritativeLocalFallback) {
          await this.writeLargeCollection('operationOrders', newOrders);
        } else {
          await this.writeOperationOrderRecord(updatedOrder);
        }
        indexedDBWriteSucceeded = true;
        if (typeof localStorage !== 'undefined') {
          if (!setLocalStorageItem(`${getStorageKey()}_indexed_operationOrders`, 'true')) {
            if (!setLocalStorageItem(`${getStorageKey()}_operationOrders`, JSON.stringify(newOrders))) {
              throw new Error('Could not record operation-order persistence');
            }
          } else {
            localStorage.removeItem(`${getStorageKey()}_operationOrders`);
          }
          this.markLocalStorageMigratedIfReady();
        }
      } catch (error) {
        if (typeof localStorage === 'undefined') throw error;
        if (indexedDBWriteSucceeded) {
          localStorage.removeItem(`${getStorageKey()}_operationOrders`);
          this.indexedDBCollectionsLoaded.add('operationOrders');
          console.warn('Operation order is verified in IndexedDB; local fallback cleanup was required.', error);
        } else {
        try {
          if (!setLocalStorageItem(`${getStorageKey()}_operationOrders`, JSON.stringify(newOrders))) {
            throw new Error('Could not persist operation orders in local storage', { cause: error });
          }
          localStorage.removeItem(`${getStorageKey()}_indexed_operationOrders`);
          this.markLocalStorageMigratedIfReady();
          console.warn('IndexedDB unavailable; operation orders remain in localStorage.', error);
        } catch (storageError) {
          console.error('Failed to persist operation order', storageError);
          throw storageError;
        }
        }
      }

      if (isSharedMode()) {
        await this.syncSharedDatabase({
          type: 'operationOrders',
          data: syncSingleRecord
            ? {
                operation: index > -1 ? 'update' : 'add',
                item: updatedOrder,
              }
            : { operation: 'sync', items: newOrders },
        });
      }

      this.cache.operationOrders = newOrders;
      if (this.fullCache) this.fullCache.operationOrders = newOrders;
      this.indexedDBCollectionsLoaded.add('operationOrders');
      this.sortedCollectionCache.delete('operationOrders');
      this.incrementVersion('operationOrders');
      this.publishCollectionChange('operationOrders');
      if (!skipLocalNotification) this.notify('operationOrders', newOrders, orders);
    }, syncSingleRecord);
  }

  async deleteOperationOrder(id: string) {
    this.localWriteGeneration += 1;
    return this.enqueueOperationOrdersWrite(async () => {
      const orders = await this.readOperationOrders(false);
      const newOrders = orders.filter(o => o.id !== id);

      let indexedDBWriteSucceeded = false;
      try {
        await this.writeLargeCollection('operationOrders', newOrders);
        indexedDBWriteSucceeded = true;
        if (typeof localStorage !== 'undefined') {
          if (!setLocalStorageItem(`${getStorageKey()}_indexed_operationOrders`, 'true')) {
            if (!setLocalStorageItem(`${getStorageKey()}_operationOrders`, JSON.stringify(newOrders))) {
              throw new Error('Could not record operation-order deletion');
            }
          } else {
            localStorage.removeItem(`${getStorageKey()}_operationOrders`);
          }
          this.markLocalStorageMigratedIfReady();
        }
      } catch (error) {
        if (typeof localStorage === 'undefined') throw error;
        if (indexedDBWriteSucceeded) {
          localStorage.removeItem(`${getStorageKey()}_operationOrders`);
          this.indexedDBCollectionsLoaded.add('operationOrders');
          console.warn('Operation-order deletion is verified in IndexedDB; local fallback cleanup was required.', error);
        } else {
        try {
          if (!setLocalStorageItem(`${getStorageKey()}_operationOrders`, JSON.stringify(newOrders))) {
            throw new Error('Could not persist operation-order deletion in local storage', { cause: error });
          }
          localStorage.removeItem(`${getStorageKey()}_indexed_operationOrders`);
          this.markLocalStorageMigratedIfReady();
          console.warn('IndexedDB unavailable; operation orders remain in localStorage.', error);
        } catch (storageError) {
          console.error('Failed to delete operation order', storageError);
          throw storageError;
        }
        }
      }

      if (isSharedMode()) {
        await this.syncSharedDatabase({
          type: 'operationOrders',
          data: { operation: 'sync', items: newOrders },
        });
      }

      this.cache.operationOrders = newOrders;
      if (this.fullCache) this.fullCache.operationOrders = newOrders;
      this.sortedCollectionCache.delete('operationOrders');
      this.incrementVersion('operationOrders');
      this.publishCollectionChange('operationOrders');
      this.notify('operationOrders', newOrders, orders);
    });
  }

  // Purchase Requests
  async savePurchaseRequests(requests: PurchaseRequest[]) {
    const currentRequests = await this.getPurchaseRequests();
    const newRequests = [...currentRequests];
    
    for (const request of requests) {
      const index = newRequests.findIndex(r => r.id === request.id);
      const updatedRequest = { ...request };
      if (this.currentUser) {
        if (index === -1) updatedRequest.createdBy = this.currentUser;
        updatedRequest.updatedBy = this.currentUser;
      }
      if (index > -1) newRequests[index] = updatedRequest;
      else newRequests.push(updatedRequest);
    }
    
    await this.saveCollection('purchaseRequests', newRequests);
  }

  async getPurchaseRequests(): Promise<PurchaseRequest[]> {
    return [...await this.getCollectionAsync('purchaseRequests')];
  }

  async savePurchaseRequest(request: PurchaseRequest) {
    const requests = await this.getPurchaseRequests();
    const index = requests.findIndex(r => r.id === request.id);
    const updatedRequest = { ...request };
    if (this.currentUser) {
      if (index === -1) updatedRequest.createdBy = this.currentUser;
      updatedRequest.updatedBy = this.currentUser;
    }
    const newRequests = [...requests];
    if (index > -1) newRequests[index] = updatedRequest;
    else newRequests.push(updatedRequest);
    await this.saveCollection('purchaseRequests', newRequests);
  }

  async deletePurchaseRequest(id: string) {
    const requests = await this.getPurchaseRequests();
    const newRequests = requests.filter(r => r.id !== id);
    await this.saveCollection('purchaseRequests', newRequests);
  }

  // Purchase Orders
  async savePurchaseOrders(orders: PurchaseOrder[]) {
    const currentOrders = await this.getPurchaseOrders();
    const newOrders = [...currentOrders];
    
    for (const order of orders) {
      const index = newOrders.findIndex(o => o.id === order.id);
      const updatedOrder = { ...order };
      if (this.currentUser) {
        if (index === -1) updatedOrder.createdBy = this.currentUser;
        updatedOrder.updatedBy = this.currentUser;
      }
      if (index > -1) newOrders[index] = updatedOrder;
      else newOrders.push(updatedOrder);
    }
    
    await this.saveCollection('purchaseOrders', newOrders);
  }

  async getPurchaseOrders(): Promise<PurchaseOrder[]> {
    return [...await this.getCollectionAsync('purchaseOrders')];
  }

  async savePurchaseOrder(order: PurchaseOrder) {
    const orders = await this.getPurchaseOrders();
    const index = orders.findIndex(o => o.id === order.id);
    const updatedOrder = { ...order };
    if (this.currentUser) {
      if (index === -1) updatedOrder.createdBy = this.currentUser;
      updatedOrder.updatedBy = this.currentUser;
    }
    const newOrders = [...orders];
    if (index > -1) newOrders[index] = updatedOrder;
    else newOrders.push(updatedOrder);
    await this.saveCollection('purchaseOrders', newOrders);
  }

  async deletePurchaseOrder(id: string) {
    const orders = await this.getPurchaseOrders();
    const newOrders = orders.filter(o => o.id !== id);
    await this.saveCollection('purchaseOrders', newOrders);
  }

  // Cost Sheets
  async getCostSheets(): Promise<CostSheet[]> {
    return [...await this.getCollectionAsync('costSheets')];
  }

  async saveCostSheet(sheet: CostSheet) {
    const sheets = await this.getCostSheets();
    const index = sheets.findIndex(s => s.orderId === sheet.orderId);
    const updatedSheet = { ...sheet };
    if (this.currentUser) {
      if (index === -1) updatedSheet.createdBy = this.currentUser;
      updatedSheet.updatedBy = this.currentUser;
    }
    const newSheets = [...sheets];
    if (index > -1) newSheets[index] = updatedSheet;
    else newSheets.push(updatedSheet);
    await this.saveCollection('costSheets', newSheets);
  }

  async deleteCostSheet(orderId: string) {
    const sheets = await this.getCostSheets();
    const newSheets = sheets.filter(s => s.orderId !== orderId);
    await this.saveCollection('costSheets', newSheets);
  }

  // Maintenance
  async getMaintenanceRequests(): Promise<MaintenanceRequest[]> {
    return [...await this.getCollectionAsync('maintenanceRequests')];
  }

  async saveMaintenanceRequest(request: MaintenanceRequest) {
    const requests = await this.getMaintenanceRequests();
    const index = requests.findIndex(r => r.id === request.id);
    const updatedRequest = { ...request };
    if (this.currentUser) {
      if (index === -1) updatedRequest.createdBy = this.currentUser;
      updatedRequest.updatedBy = this.currentUser;
    }
    const newRequests = [...requests];
    if (index > -1) newRequests[index] = updatedRequest;
    else newRequests.push(updatedRequest);
    await this.saveCollection('maintenanceRequests', newRequests);
  }

  async deleteMaintenanceRequest(id: string) {
    const requests = await this.getMaintenanceRequests();
    const newRequests = requests.filter(r => r.id !== id);
    await this.saveCollection('maintenanceRequests', newRequests);
  }

  // Employees & Attendance
  async getEmployees(): Promise<Employee[]> {
    return [...await this.getCollectionAsync('employees')];
  }

  async saveEmployee(employee: Employee) {
    const employees = await this.getEmployees();
    const index = employees.findIndex(e => e.id === employee.id);
    const updatedEmployee = { ...employee };
    if (this.currentUser) {
      if (index === -1) updatedEmployee.createdBy = this.currentUser;
      updatedEmployee.updatedBy = this.currentUser;
    }
    const newEmployees = [...employees];
    if (index > -1) newEmployees[index] = updatedEmployee;
    else newEmployees.push(updatedEmployee);
    await this.saveCollection('employees', newEmployees);
  }

  async deleteEmployee(id: string) {
    const employees = await this.getEmployees();
    const newEmployees = employees.filter(e => e.id !== id);
    
    const attendance = await this.getAttendance();
    const newAttendance = attendance.filter(a => a.employeeId !== id);
    
    await this.saveCollection('employees', newEmployees);
    await this.saveCollection('attendance', newAttendance);
  }

  async getAttendance(): Promise<AttendanceRecord[]> {
    return [...await this.getCollectionAsync('attendance')];
  }

  async saveAttendance(records: AttendanceRecord[]) {
    const attendance = await this.getAttendance();
    const newAttendance = mergeAttendanceRecords(attendance, records, this.currentUser);
    await this.saveCollection('attendance', newAttendance);
  }

  // Products
  async getProducts(): Promise<Product[]> { 
    return [...await this.getCollectionAsync('products')]; 
  }

  async saveProduct(product: Product, movementContext?: InventoryMovementContext) {
    return this.withProductsWrite(async () => {
      const products = await this.getProducts();
      const index = products.findIndex(p => p.id === product.id);
      const updatedProduct = { ...product };
      const previousProduct = index > -1 ? products[index] : undefined;
      const stockBefore = Number(previousProduct?.stock) || 0;
      const stockAfter = Number(updatedProduct.stock) || 0;
      const stockDelta = stockAfter - stockBefore;
      const movementHistory = previousProduct?.inventoryMovements || updatedProduct.inventoryMovements || [];
      if (stockDelta !== 0) {
        const source = movementContext?.source || 'adjustment';
        const unitCost = Math.max(0, Number(movementContext?.unitCost ?? updatedProduct.cost) || 0);
        updatedProduct.inventoryMovements = [
          ...movementHistory,
          {
            id: `movement-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            date: new Date().toISOString(),
            productId: updatedProduct.id,
            productName: updatedProduct.name,
            direction: stockDelta > 0 ? 'in' : 'out',
            source,
            quantity: Math.abs(stockDelta),
            unit: updatedProduct.unit || '',
            unitCost,
            totalCost: Number((Math.abs(stockDelta) * unitCost).toFixed(2)),
            stockBefore,
            stockAfter,
            supplierName: movementContext?.supplierName || updatedProduct.supplierName,
            reference: movementContext?.reference,
            notes: movementContext?.notes,
            ...(this.currentUser ? { createdBy: this.currentUser } : {})
          }
        ];
      } else {
        updatedProduct.inventoryMovements = movementHistory;
      }
      if (this.currentUser) {
        if (index === -1) updatedProduct.createdBy = this.currentUser;
        updatedProduct.updatedBy = this.currentUser;
      }
      const newProducts = [...products];
      if (index > -1) newProducts[index] = updatedProduct;
      else newProducts.push(updatedProduct);

      // Sync with materialPrices
      const materialPrices = await this.getMaterialPrices();
      const newPrices = [...materialPrices];
      const priceIndex = newPrices.findIndex(p => p.materialName.toLowerCase() === updatedProduct.name.toLowerCase());
      const now = new Date().toISOString();

      if (priceIndex > -1) {
        const updatedPrice = {
          ...newPrices[priceIndex],
          price: updatedProduct.cost,
          unit: updatedProduct.unit || newPrices[priceIndex].unit || '',
          lastUpdated: now
        };
        if (this.currentUser) {
          updatedPrice.updatedBy = this.currentUser;
        }
        newPrices[priceIndex] = updatedPrice;
      } else {
        const newPrice: any = {
          id: Math.random().toString(36).substr(2, 9),
          materialName: updatedProduct.name,
          price: updatedProduct.cost,
          unit: updatedProduct.unit || '',
          lastUpdated: now,
          category: updatedProduct.category || ''
        };
        if (this.currentUser) {
          newPrice.createdBy = this.currentUser;
          newPrice.updatedBy = this.currentUser;
        }
        newPrices.push(newPrice);
      }

      await this.saveCollection('products', newProducts);
      await this.saveCollection('materialPrices', newPrices);
      return updatedProduct;
    });
  }

  async deleteProduct(id: string) {
    return this.withProductsWrite(async () => {
      const products = await this.getProducts();
      const newProducts = products.filter(p => p.id !== id);
      await this.saveCollection('products', newProducts);
    });
  }

  // Clients
  async getClients(): Promise<Client[]> { 
    return [...await this.getCollectionAsync('clients')]; 
  }

  async saveClient(client: Client) {
    const clients = await this.getClients();
    const index = clients.findIndex(c => c.id === client.id);
    const updatedClient = { ...client };
    if (this.currentUser) {
      if (index === -1) updatedClient.createdBy = this.currentUser;
      updatedClient.updatedBy = this.currentUser;
    }
    const newClients = [...clients];
    if (index > -1) newClients[index] = updatedClient;
    else newClients.push(updatedClient);
    await this.saveCollection('clients', newClients);
  }

  async deleteClient(id: string) {
    const clients = await this.getClients();
    const newClients = clients.filter(c => c.id !== id);
    await this.saveCollection('clients', newClients);
  }

  // Legacy Orders
  async getOrders(): Promise<Order[]> { 
    return [...await this.getCollectionAsync('orders')]; 
  }

  async addOrder(order: Order) {
    const orders = await this.getOrders();
    const updatedOrder = { ...order };
    if (this.currentUser) {
      updatedOrder.createdBy = this.currentUser;
      updatedOrder.updatedBy = this.currentUser;
    }
    const newOrders = [...orders, updatedOrder];
    await this.saveCollection('orders', newOrders);
  }

  // Finished Products
  async getFinishedProducts(): Promise<FinishedProduct[]> {
    return [...(await this.getCollectionAsync('finishedProducts') || [])];
  }

  async saveFinishedProduct(product: FinishedProduct) {
    await this.saveFinishedProducts([product]);
  }

  async saveFinishedProducts(productsToSave: FinishedProduct[]) {
    const products = await this.getFinishedProducts();
    const indexesById = new Map(products.map((product, index) => [product.id, index]));

    for (const product of productsToSave) {
      const index = indexesById.get(product.id);
      const updatedProduct = { ...product };
      if (this.currentUser) {
        if (index === undefined) updatedProduct.createdBy = this.currentUser;
        updatedProduct.updatedBy = this.currentUser;
      }

      if (index === undefined) {
        indexesById.set(product.id, products.length);
        products.push(updatedProduct);
      } else {
        products[index] = updatedProduct;
      }
    }

    await this.saveCollection('finishedProducts', products);
  }

  async deleteFinishedProduct(id: string) {
    const products = await this.getFinishedProducts();
    const newProducts = products.filter(p => p.id !== id);
    await this.saveCollection('finishedProducts', newProducts);
  }

  async getNextFinishedProductCode(): Promise<string> {
    const products = await this.getFinishedProducts();
    if (products.length === 0) return '1000';
    
    const codes = products.map(p => parseInt(p.code)).filter(c => !isNaN(c));
    if (codes.length === 0) return '1000';
    
    const maxCode = Math.max(...codes);
    return (maxCode + 1).toString();
  }

  async getNextOperationOrderNumber(): Promise<string> {
    const orders = await this.getOperationOrders();
    if (orders.length === 0) return '000001';
    
    const numbers = orders.map(o => parseInt(o.orderNumber || '0')).filter(n => !isNaN(n));
    if (numbers.length === 0) return '000001';
    
    const maxNum = Math.max(...numbers);
    return (maxNum + 1).toString().padStart(6, '0');
  }

  async getNextInvoiceNumber(): Promise<string> {
    const orders = await this.getOperationOrders();
    const quotations = await this.getQuotations();
    
    const orderInvoiceNumbers = orders.map(o => parseInt(o.invoiceNumber || '0')).filter(n => !isNaN(n) && n >= 88100100);
    const quotationInvoiceNumbers = quotations.map(q => parseInt(q.invoiceNumber || '0')).filter(n => !isNaN(n) && n >= 88100100);
    
    const allNumbers = [...orderInvoiceNumbers, ...quotationInvoiceNumbers];
    if (allNumbers.length === 0) return '88100100';
    
    const maxNum = Math.max(...allNumbers);
    return (maxNum + 1).toString();
  }

  // Overtime History
  async getOvertimeHistory(): Promise<OvertimeSessionRecord[]> {
    return [...(await this.getCollectionAsync('overtimeHistory') || [])];
  }

  async saveOvertimeHistory(record: OvertimeSessionRecord) {
    const history = await this.getOvertimeHistory();
    const index = history.findIndex(r => r.id === record.id);
    const updatedRecord = { ...record };
    if (this.currentUser) {
      if (index === -1) updatedRecord.createdBy = this.currentUser;
      updatedRecord.updatedBy = this.currentUser;
    }
    const newHistory = [...history];
    if (index > -1) newHistory[index] = updatedRecord;
    else newHistory.push(updatedRecord);
    await this.saveCollection('overtimeHistory', newHistory);
  }

  async deleteOvertimeHistory(id: string) {
    const history = await this.getOvertimeHistory();
    const newHistory = history.filter(r => r.id !== id);
    await this.saveCollection('overtimeHistory', newHistory);
  }

  // Material Prices
  async getMaterialPrices(): Promise<MaterialPrice[]> {
    return [...await this.getCollectionAsync('materialPrices')];
  }

  async saveMaterialPrice(price: MaterialPrice) {
    return this.withProductsWrite(async () => {
      const prices = await this.getMaterialPrices();
      const index = prices.findIndex(p => p.id === price.id);
      const updatedPrice = { ...price };
      if (this.currentUser) {
        if (index === -1) updatedPrice.createdBy = this.currentUser;
        updatedPrice.updatedBy = this.currentUser;
      }
      const newPrices = [...prices];
      if (index > -1) newPrices[index] = updatedPrice;
      else newPrices.push(updatedPrice);

      // Sync with products
      const products = await this.getProducts();
      const newProducts = [...products];
      const productIndex = newProducts.findIndex(p => p.name.toLowerCase() === updatedPrice.materialName.toLowerCase());
      if (productIndex > -1) {
        const product = newProducts[productIndex];
        const oldCost = (product.cost || 0) + (product.tax || 0);
        const newCost = (updatedPrice.price || 0) + (product.tax || 0);
        let newPrice = product.price;

        if (newCost !== oldCost && oldCost > 0) {
          const margin = product.price / oldCost;
          newPrice = Number((newCost * margin).toFixed(2));
        } else if (product.price === 0 && newCost > 0) {
          newPrice = Number((newCost * 1.2).toFixed(2));
        }

        const updatedProduct = {
          ...product,
          cost: updatedPrice.price,
          price: newPrice,
          unit: updatedPrice.unit || product.unit || ''
        };
        if (this.currentUser) {
          updatedProduct.updatedBy = this.currentUser;
        }
        newProducts[productIndex] = updatedProduct;
      }

      await this.saveCollection('materialPrices', newPrices);
      if (productIndex > -1) {
        await this.saveCollection('products', newProducts);
      }
    });
  }

  async updateMaterialPrice(data: { 
    materialName: string; 
    price: number; 
    unit?: string; 
    supplierName?: string; 
    supplierPhone?: string;
    lastUpdated?: string;
  }) {
    return this.withProductsWrite(async () => {
      const prices = await this.getMaterialPrices();
      const newPrices = [...prices];
      const index = newPrices.findIndex(p => p.materialName.toLowerCase() === data.materialName.toLowerCase());
      const now = data.lastUpdated || new Date().toISOString();

      if (index > -1) {
        const updatedPrice = {
          ...newPrices[index],
          price: data.price,
          unit: data.unit || newPrices[index].unit || '',
          lastUpdated: now,
          ...(data.supplierName && { supplierName: data.supplierName }),
          ...(data.supplierPhone && { supplierPhone: data.supplierPhone })
        };
        if (this.currentUser) {
          updatedPrice.updatedBy = this.currentUser;
        }
        newPrices[index] = updatedPrice;
      } else {
        const newPrice: any = {
          id: Math.random().toString(36).substr(2, 9),
          materialName: data.materialName,
          price: data.price,
          unit: data.unit || '',
          lastUpdated: now,
          supplierName: data.supplierName,
          supplierPhone: data.supplierPhone
        };
        if (this.currentUser) {
          newPrice.createdBy = this.currentUser;
          newPrice.updatedBy = this.currentUser;
        }
        newPrices.push(newPrice);
      }

      // Sync with products
      const products = await this.getProducts();
      const newProducts = [...products];
      const productIndex = newProducts.findIndex(p => p.name.toLowerCase() === data.materialName.toLowerCase());
      if (productIndex > -1) {
        const product = newProducts[productIndex];
        const oldCost = (product.cost || 0) + (product.tax || 0);
        const newCost = (data.price || 0) + (product.tax || 0);
        let newPrice = product.price;

        if (newCost !== oldCost && oldCost > 0) {
          const margin = product.price / oldCost;
          newPrice = Number((newCost * margin).toFixed(2));
        } else if (product.price === 0 && newCost > 0) {
          newPrice = Number((newCost * 1.2).toFixed(2));
        }

        const updatedProduct = {
          ...product,
          cost: data.price,
          price: newPrice,
          unit: data.unit || product.unit || ''
        };
        if (this.currentUser) {
          updatedProduct.updatedBy = this.currentUser;
        }
        newProducts[productIndex] = updatedProduct;
      }

      await this.saveCollection('materialPrices', newPrices);
      if (productIndex > -1) {
        await this.saveCollection('products', newProducts);
      }
    });
  }

  async deleteMaterialPrice(id: string) {
    const prices = await this.getMaterialPrices();
    const newPrices = prices.filter(p => p.id !== id);
    await this.saveCollection('materialPrices', newPrices);
  }

  // Sales Reps
  async getSalesReps(): Promise<SalesRep[]> {
    return [...await this.getCollectionAsync('salesReps')];
  }

  async saveSalesRep(rep: SalesRep) {
    const reps = await this.getSalesReps();
    const index = reps.findIndex(r => r.id === rep.id);
    const updatedRep = { ...rep };
    if (this.currentUser) {
      if (index === -1) updatedRep.createdBy = this.currentUser;
      updatedRep.updatedBy = this.currentUser;
    }
    const newReps = [...reps];
    if (index > -1) newReps[index] = updatedRep;
    else newReps.push(updatedRep);
    await this.saveCollection('salesReps', newReps);
  }

  async deleteSalesRep(id: string) {
    const reps = await this.getSalesReps();
    const newReps = reps.filter(r => r.id !== id);
    await this.saveCollection('salesReps', newReps);
  }

  // Machines
  async getMachines(): Promise<Machine[]> {
    const sectionList = await this.getCollectionAsync('sections');
    const allMachines: Machine[] = [];
    (sectionList || []).forEach(section => {
      if (section.machines) {
        allMachines.push(...section.machines);
      }
    });
    return allMachines;
  }

  async deleteMachine(id: string) {
    const sections = await this.getSections();
    const newSections = sections.map(section => {
      if (section.machines) {
        return {
          ...section,
          machines: section.machines.filter(m => m.id !== id)
        };
      }
      return section;
    });
    await this.saveCollection('sections', newSections);
  }

  // Backup
  async exportData(): Promise<DBStructure> {
    await Promise.all([
      ...Array.from(INDEXED_DB_COLLECTIONS).map(key => this.getCollectionAsync(key)),
      this.getOperationOrders()
    ]);
    return this.getDB();
  }

  async importData(data: unknown): Promise<void> {
    const normalized = this.normalizeImportedDatabase(data);
    await this.saveDB(normalized, 'all', true);
  }

  // Holidays
  async getHolidays(): Promise<any[]> {
    return [...await this.getCollectionAsync('holidays')];
  }

  async saveHolidays(holidays: any[]) {
    await this.saveCollection('holidays', holidays);
  }

  // Settings
  async getSettings(): Promise<AppSettings | null> {
    const saved = localStorage.getItem(SAVED_SETTINGS_KEY);
    let localSettings: AppSettings | null = null;
    if (saved) {
      try {
        localSettings = JSON.parse(saved);
      } catch (error) {
        console.error('Failed to parse saved application settings; using defaults.', error);
      }
    }

    try {
      const response = await fetchApi('/api/settings/defaults');
      if (response.ok) {
        const serverSettings = await response.json();
        if (serverSettings && typeof serverSettings === 'object' && Object.keys(serverSettings).length > 0) {
          const mergedSettings = { ...localSettings, ...serverSettings } as AppSettings;
          return mergedSettings;
        }
      }
    } catch (e) {
      console.warn('Failed to load server settings defaults:', e);
    }

    return localSettings;
  }

  async saveSettings(settings: AppSettings) {
    setLocalStorageItem(SAVED_SETTINGS_KEY, JSON.stringify(settings));
    this.notify('settings', settings);
    
    // Persist to server if possible
    try {
      await fetchApi('/api/settings/save-defaults', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
    } catch (e) {
      console.warn("Failed to persist settings to server:", e);
    }
  }

  async getEmailLogs(): Promise<EmailLog[]> {
    return [...await this.getCollectionAsync('emailLogs')];
  }

  async saveEmailLog(log: EmailLog) {
    const logs = await this.getEmailLogs();
    const updatedLog = { ...log };
    if (this.currentUser) {
      updatedLog.createdBy = this.currentUser;
      updatedLog.updatedBy = this.currentUser;
    }
    const newLogs = [...logs, updatedLog];
    // Keep only last 100 logs to avoid bloating localStorage
    if (newLogs.length > 100) {
      newLogs.shift();
    }
    await this.saveCollection('emailLogs', newLogs);
  }

  async clearEmailLogs() {
    await this.saveCollection('emailLogs', []);
  }

  async markEmailLogsAsRead() {
    const logs = await this.getEmailLogs();
    const newLogs = logs.map(log => ({ ...log, isRead: true }));
    await this.saveCollection('emailLogs', newLogs);
  }

  async deleteEmailLog(id: string) {
    const logs = await this.getEmailLogs();
    const newLogs = logs.filter(log => log.id !== id);
    await this.saveCollection('emailLogs', newLogs);
  }

  // Inbox Messages
  async getInboxMessages(): Promise<InboxMessage[]> {
    return [...await this.getCollectionAsync('inboxMessages')];
  }

  async saveInboxMessage(message: InboxMessage) {
    const messages = await this.getInboxMessages();
    const index = messages.findIndex(m => m.id === message.id);
    const updatedMessage = { ...message };
    if (this.currentUser) {
      if (index === -1) updatedMessage.createdBy = this.currentUser;
      updatedMessage.updatedBy = this.currentUser;
    }
    const newMessages = [...messages];
    if (index > -1) newMessages[index] = updatedMessage;
    else newMessages.push(updatedMessage);
    await this.saveCollection('inboxMessages', newMessages);
  }

  async clearInboxMessages() {
    await this.saveCollection('inboxMessages', []);
  }

  async markInboxMessagesAsRead(ids?: string[]) {
    const messages = await this.getInboxMessages();
    const newMessages = messages.map(m => {
      if (!ids || ids.includes(m.id)) {
        return { ...m, isRead: true };
      }
      return m;
    });
    await this.saveCollection('inboxMessages', newMessages);
  }

  async deleteInboxMessage(id: string) {
    const messages = await this.getInboxMessages();
    const newMessages = messages.filter(m => m.id !== id);
    await this.saveCollection('inboxMessages', newMessages);
  }

  // Quotations
  async getQuotations(): Promise<Quotation[]> {
    return [...await this.getCollectionAsync('quotations')];
  }

  async getDocumentTemplates(): Promise<DocumentTemplate[]> {
    return [...await this.getCollectionAsync('documentTemplates')];
  }

  async saveDocumentTemplate(template: DocumentTemplate): Promise<void> {
    const templates = await this.getDocumentTemplates();
    const index = templates.findIndex(item => item.id === template.id);
    const updatedTemplate = { ...template, updatedBy: this.currentUser || template.updatedBy };
    if (index >= 0) templates[index] = updatedTemplate;
    else templates.push({ ...updatedTemplate, createdBy: template.createdBy || this.currentUser || undefined });
    await this.saveCollection('documentTemplates', templates);
  }

  async deleteDocumentTemplate(id: string): Promise<void> {
    const templates = await this.getDocumentTemplates();
    await this.saveCollection('documentTemplates', templates.filter(template => template.id !== id));
  }

  async getTemplateVersions(): Promise<DocumentTemplateVersion[]> {
    return [...await this.getCollectionAsync('templateVersions')];
  }

  async saveTemplateVersion(version: DocumentTemplateVersion): Promise<void> {
    const versions = await this.getTemplateVersions();
    const index = versions.findIndex(item => item.id === version.id);
    if (index >= 0) versions[index] = version;
    else versions.push(version);
    await this.saveCollection('templateVersions', versions);
  }

  async getTemplateImportJobs(): Promise<TemplateImportJob[]> {
    return [...await this.getCollectionAsync('templateImportJobs')];
  }

  async saveTemplateImportJob(job: TemplateImportJob): Promise<void> {
    const jobs = await this.getTemplateImportJobs();
    const index = jobs.findIndex(item => item.id === job.id);
    if (index >= 0) jobs[index] = job;
    else jobs.push(job);
    await this.saveCollection('templateImportJobs', jobs);
  }

  async getTemplateAuditLogs(): Promise<TemplateAuditLog[]> {
    return [...await this.getCollectionAsync('templateAuditLogs')];
  }

  async saveTemplateAuditLog(log: TemplateAuditLog): Promise<void> {
    const logs = await this.getTemplateAuditLogs();
    logs.push(log);
    await this.saveCollection('templateAuditLogs', logs);
  }

  // Pagination support
  async getPaginatedCollection<K extends keyof DBStructure>(
    key: K, 
    page: number = 1, 
    limit: number = 20,
    filters?: Partial<Record<keyof DBStructure[K][0], any>>
  ): Promise<{ data: DBStructure[K], total: number, pages: number }> {
    if (key !== 'operationOrders' && INDEXED_DB_COLLECTIONS.has(key)) {
      await this.ensureRecordCollection(key);
      return this.getRecordCollectionPage(key, page, limit, filters);
    }

    const allData = await this.getCollectionAsync(key) as any[];
    
    let filteredData = allData;
    if (filters) {
      filteredData = allData.filter(item => {
        return Object.entries(filters).every(([fKey, fValue]) => {
          if (fValue === undefined || fValue === null || fValue === '') return true;
          const itemValue = item[fKey];
          if (typeof fValue === 'string' && typeof itemValue === 'string') {
            return itemValue.toLowerCase().includes(fValue.toLowerCase());
          }
          return itemValue === fValue;
        });
      });
    }

    const total = filteredData.length;
    const pages = Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const paginatedData = filteredData.slice(start, start + limit);

    return {
      data: paginatedData as unknown as DBStructure[K],
      total,
      pages
    };
  }

  private async ensureRecordCollection<K extends keyof DBStructure>(key: K): Promise<void> {
    const db = await this.openLargeDataDB();
    const state = await this.readCollectionImageState(String(key));
    if (state?.recordsVersion === 1 && state.imageVersion === 1) return;

    const storageKey = `${getStorageKey()}_${String(key)}`;
    const indexedMarkerKey = `${getStorageKey()}_indexed_${String(key)}`;
    const hasAuthoritativeLocalFallback =
      typeof localStorage !== 'undefined' &&
      localStorage.getItem(indexedMarkerKey) !== 'true' &&
      localStorage.getItem(storageKey) !== null;
    if (!hasAuthoritativeLocalFallback) {
      const existingData = await this.readLargeCollection(String(key));
      if (existingData !== null) return;
    }

    const fallbackData = await this.getCollectionAsync(key);
    const latestState = await this.readCollectionImageState(String(key));
    if (latestState?.recordsVersion !== 1 || latestState.imageVersion !== 1) {
      await this.writeRecordCollection(String(key), fallbackData as unknown[]);
    }
  }

  private async getRecordCollectionPage<K extends keyof DBStructure>(
    key: K,
    page: number,
    limit: number,
    filters?: Partial<Record<keyof DBStructure[K][0], any>>
  ): Promise<{ data: DBStructure[K], total: number, pages: number }> {
    const safeLimit = Number.isFinite(limit) ? Math.min(500, Math.max(1, Math.floor(limit))) : 20;
    const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / safeLimit);
    const safePage = Number.isFinite(page) ? Math.min(maxPage, Math.max(1, Math.floor(page))) : 1;
    const start = (safePage - 1) * safeLimit;
    const hasFilters = !!filters && Object.values(filters).some(value =>
      value !== undefined && value !== null && value !== ''
    );
    const db = await this.openLargeDataDB();
    const range = IDBKeyRange.bound([key, 0], [key, Number.MAX_SAFE_INTEGER]);

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(COLLECTION_RECORDS_STORE_NAME, 'readonly');
      const store = transaction.objectStore(COLLECTION_RECORDS_STORE_NAME);
      const data: unknown[] = [];
      let total = 0;
      let countReady = hasFilters;
      let cursorReady = false;
      let cursorStarted = false;
      let resolved = false;
      const finish = () => {
        if (!countReady || !cursorReady || resolved) return;
        resolved = true;
        const pages = Math.ceil(total / safeLimit);
        void this.hydrateImageReferences(data, String(key))
          .then(hydrated => resolve({ data: hydrated as DBStructure[K], total, pages }))
          .catch(reject);
      };

      if (!hasFilters) {
        const countRequest = store.count(range);
        countRequest.onsuccess = () => {
          total = countRequest.result;
          countReady = true;
          finish();
        };
        countRequest.onerror = () => reject(countRequest.error || new Error(`Could not count ${String(key)} records`));
      }

      const request = store.openCursor(range);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          cursorReady = true;
          finish();
          return;
        }

        if (!hasFilters) {
          if (!cursorStarted && start > 0) {
            cursorStarted = true;
            cursor.advance(start);
            return;
          }
          cursorStarted = true;
          data.push((cursor.value as { data: unknown }).data);
          if (data.length >= safeLimit) {
            cursorReady = true;
            finish();
            return;
          }
          cursor.continue();
          return;
        }

        const item = (cursor.value as { data: Record<string, unknown> }).data;
        const matches = Object.entries(filters || {}).every(([field, value]) => {
          if (value === undefined || value === null || value === '') return true;
          const itemValue = item[field];
          if (typeof value === 'string' && typeof itemValue === 'string') {
            return itemValue.toLocaleLowerCase().includes(value.toLocaleLowerCase());
          }
          return itemValue === value;
        });
        if (matches) {
          if (total >= start && data.length < safeLimit) data.push(item);
          total += 1;
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error || new Error(`Could not page ${String(key)} records`));
      transaction.onerror = () => reject(transaction.error || new Error(`Could not page ${String(key)} records`));
    });
  }

  private async forEachRecord<K extends keyof DBStructure>(
    key: K,
    visit: (record: DBStructure[K][number], index: number) => void
  ): Promise<void> {
    await this.ensureRecordCollection(key);
    const db = await this.openLargeDataDB();
    const range = IDBKeyRange.bound([key, 0], [key, Number.MAX_SAFE_INTEGER]);

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(COLLECTION_RECORDS_STORE_NAME, 'readonly');
      const request = transaction.objectStore(COLLECTION_RECORDS_STORE_NAME).openCursor(range);
      let index = 0;
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        try {
          visit((cursor.value as { data: DBStructure[K][number] }).data, index++);
          cursor.continue();
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error || new Error(`Could not scan ${String(key)} records`));
      transaction.onerror = () => reject(transaction.error || new Error(`Could not scan ${String(key)} records`));
    });
  }

  private async forEachOperationOrder(
    visit: (record: OperationOrder, index: number) => void
  ): Promise<void> {
    await this.ensureOperationOrdersIndexed();
    const db = await this.openLargeDataDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(OPERATION_ORDERS_STORE_NAME, 'readonly');
      const request = transaction.objectStore(OPERATION_ORDERS_STORE_NAME).openCursor();
      let index = 0;
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        try {
          visit(cursor.value as OperationOrder, index++);
          cursor.continue();
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error || new Error('Could not scan operation orders'));
      transaction.onerror = () => reject(transaction.error || new Error('Could not scan operation orders'));
    });
  }

  private async ensureOperationOrdersIndexed(): Promise<void> {
    const imageState = await this.readCollectionImageState('operationOrders');
    if (imageState?.imageVersion === 1 &&
      this.indexedDBCollectionsLoaded.has('operationOrders') && this.cache.operationOrders) return;

    const hasAuthoritativeLocalFallback =
      typeof localStorage !== 'undefined' &&
      localStorage.getItem(`${getStorageKey()}_indexed_operationOrders`) !== 'true' &&
      localStorage.getItem(`${getStorageKey()}_operationOrders`) !== null;
    if (hasAuthoritativeLocalFallback) {
      await this.readOperationOrders(true);
      return;
    }

    const db = await this.openLargeDataDB();
    const recordCount = await new Promise<number>((resolve, reject) => {
      const transaction = db.transaction(OPERATION_ORDERS_STORE_NAME, 'readonly');
      const request = transaction.objectStore(OPERATION_ORDERS_STORE_NAME).count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not inspect operation-order storage'));
    });
    if (recordCount === 0) {
      const cachedOrders = this.cache.operationOrders;
      if (cachedOrders?.length) {
        await this.writeLargeCollection('operationOrders', cachedOrders);
      } else {
        await this.readOperationOrders(true);
      }
    } else if (imageState?.imageVersion !== 1) {
      await this.readLargeCollection<OperationOrder>('operationOrders');
    }
  }

  async getQuotationsPaginated(page: number = 1, limit: number = 20, filters?: any) {
    const safeLimit = Number.isFinite(limit) ? Math.min(500, Math.max(1, Math.floor(limit))) : 20;
    const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / safeLimit);
    const safePage = Number.isFinite(page) ? Math.min(maxPage, Math.max(1, Math.floor(page))) : 1;
    const start = (safePage - 1) * safeLimit;
    const end = start + safeLimit;
    const { searchTerm, statusFilter, repFilter, dateRange, sortBy, sortOrder } = filters || {};
    const lowerSearch = typeof searchTerm === 'string' ? searchTerm.toLowerCase() : '';
    const today = new Date().toISOString().split('T')[0];
    let sampleQuotationNumbers: Set<string> | undefined;

    if (statusFilter === 'samples') {
      sampleQuotationNumbers = new Set<string>();
      await this.forEachOperationOrder(order => {
        if (order.orderType === 'sample' && order.quotationId) {
          sampleQuotationNumbers!.add(order.quotationId);
        }
      });
    }

    const matches = (quotation: Quotation): boolean => {
      if (lowerSearch &&
        !quotation.clientName.toLowerCase().includes(lowerSearch) &&
        !quotation.quotationNumber.toLowerCase().includes(lowerSearch) &&
        !(quotation.orderNumber || '').toLowerCase().includes(lowerSearch)) return false;

      if (statusFilter && statusFilter !== 'all') {
        if (statusFilter === 'samples') {
          if (!quotation.sampleOrderId && !sampleQuotationNumbers?.has(quotation.quotationNumber)) return false;
        } else if (statusFilter === 'expired') {
          const isNotOrder = !quotation.orderNumber && !['approved', 'accepted', 'produced', 'in_factory'].includes(quotation.status);
          if (!isNotOrder || quotation.validUntil >= today) return false;
        } else if (quotation.status !== statusFilter) return false;
      }

      if (repFilter && repFilter !== 'all' && quotation.representative !== repFilter) return false;
      if (dateRange?.from && dateRange?.to && (quotation.date < dateRange.from || quotation.date > dateRange.to)) return false;
      return true;
    };

    const compare = sortBy
      ? (left: Quotation, right: Quotation): number => {
          let leftValue: unknown = left[sortBy as keyof Quotation];
          let rightValue: unknown = right[sortBy as keyof Quotation];
          if (sortBy === 'date') {
            leftValue = new Date(String(leftValue)).getTime();
            rightValue = new Date(String(rightValue)).getTime();
          }
          if (typeof leftValue === 'string' || typeof rightValue === 'string') {
            const result = String(leftValue || '').localeCompare(String(rightValue || ''));
            return sortOrder === 'desc' ? -result : result;
          }
          const result = Number(leftValue ?? 0) - Number(rightValue ?? 0);
          return sortOrder === 'desc' ? -result : result;
        }
      : (left: Quotation, right: Quotation): number => {
          const leftTimestamp = getRecordTimestamp(left);
          const rightTimestamp = getRecordTimestamp(right);
          if (leftTimestamp !== null && rightTimestamp !== null) return rightTimestamp - leftTimestamp;
          if (leftTimestamp !== null) return -1;
          if (rightTimestamp !== null) return 1;
          return 0;
        };
    const ranked: RankedRecord<Quotation>[] = [];
    let total = 0;
    let totalSum = 0;

    await this.forEachRecord('quotations', (quotation, index) => {
      if (!matches(quotation)) return;
      total += 1;
      totalSum += quotation.total || 0;
      addToBoundedRankedWindow(ranked, { value: quotation, index }, end, compare);
    });

    ranked.sort((left, right) => compareRankedRecords(left, right, compare));
    const data = await this.hydrateImageReferences(ranked.slice(start, end).map(record => record.value), 'quotations');
    return { data, total, pages: Math.ceil(total / safeLimit), totalSum };
  }

  async getOperationOrdersPaginated(page: number = 1, limit: number = 20, filters?: any) {
    const safeLimit = Number.isFinite(limit) ? Math.min(500, Math.max(1, Math.floor(limit))) : 20;
    const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / safeLimit);
    const safePage = Number.isFinite(page) ? Math.min(maxPage, Math.max(1, Math.floor(page))) : 1;
    const start = (safePage - 1) * safeLimit;
    const end = start + safeLimit;
    const { searchTerm, orderFilter, statusFilter, sectionFilter, dateRange, clientFilter, repFilter, sortBy, sortOrder, dateMode } = filters || {};
    const orderFilterValue = orderFilter || statusFilter;
    const lowerSearch = typeof searchTerm === 'string' ? searchTerm.toLowerCase() : '';

    const matches = (order: OperationOrder): boolean => {
      if (order.mergedIntoId) return false;
      if (lowerSearch &&
        !(order.clientName || '').toLowerCase().includes(lowerSearch) &&
        !(order.orderNumber || '').toLowerCase().includes(lowerSearch) &&
        !(order.id || '').toLowerCase().includes(lowerSearch) &&
        !(order.representative || '').toLowerCase().includes(lowerSearch) &&
        !(order.quotationId || '').toLowerCase().includes(lowerSearch) &&
        !(order.items || []).some(item => String(item.itemName || '').toLowerCase().includes(lowerSearch))) return false;

      if (orderFilterValue && orderFilterValue !== 'all') {
        if (orderFilterValue === 'active' && (order.status === 'completed' || order.status === 'delivered')) return false;
        if (orderFilterValue === 'running' && !(order.items || []).some(item =>
          Object.values(item.statusPerSection || {}).includes('running')
        )) return false;
        if (orderFilterValue === 'pending') {
          const hasRunning = (order.items || []).some(item =>
            Object.values(item.statusPerSection || {}).some(status => status === 'running')
          );
          if (hasRunning || !((order.items || []).some(item =>
            Object.values(item.statusPerSection || {}).some(status => status === 'pending')
          ) || order.status === 'pending')) return false;
        } else if (!['active', 'running'].includes(orderFilterValue) && order.status !== orderFilterValue) return false;
      }

      if (sectionFilter && sectionFilter !== 'all' &&
        !(order.items || []).some(item => (item.sections || []).includes(sectionFilter))) return false;
      if (clientFilter && clientFilter !== 'all' && order.clientName !== clientFilter) return false;
      if (repFilter && repFilter !== 'all' && order.representative !== repFilter) return false;

      if (dateRange?.from && dateRange?.to) {
        const statusDateKey = orderFilter && orderFilter !== 'all' ? this.getStatusDateKey(order, orderFilter) : null;
        const orderDateKey = statusDateKey || this.getOrderDateKey(order, dateMode || 'registration');
        if (!orderDateKey || (dateMode === 'scheduled_delivery' && order.status === 'delivered')) return false;
        if (orderDateKey < dateRange.from || orderDateKey > dateRange.to) return false;
      }
      return true;
    };

    const compare = sortBy
      ? (left: OperationOrder, right: OperationOrder): number => {
          if (sortBy === 'completionDate') {
            const leftTimestamp = getOperationOrderCompletionTimestamp(left);
            const rightTimestamp = getOperationOrderCompletionTimestamp(right);
            if (leftTimestamp === null && rightTimestamp === null) return 0;
            if (leftTimestamp === null) return 1;
            if (rightTimestamp === null) return -1;
            return sortOrder === 'asc' ? leftTimestamp - rightTimestamp : rightTimestamp - leftTimestamp;
          }

          let leftValue: any = left[sortBy as keyof OperationOrder];
          let rightValue: any = right[sortBy as keyof OperationOrder];
          if (sortBy === 'registrationDate' || sortBy === 'deadline') {
            leftValue = this.getOrderDateKey(left, sortBy === 'registrationDate' ? 'registration' : 'scheduled_delivery');
            rightValue = this.getOrderDateKey(right, sortBy === 'registrationDate' ? 'registration' : 'scheduled_delivery');
            leftValue = leftValue ? new Date(leftValue).getTime() : 0;
            rightValue = rightValue ? new Date(rightValue).getTime() : 0;
          }
          if (sortBy === 'orderNumber') {
            leftValue = Number(left.orderNumber ?? left.id ?? 0) || 0;
            rightValue = Number(right.orderNumber ?? right.id ?? 0) || 0;
          }
          if (typeof leftValue === 'string' || typeof rightValue === 'string') {
            const result = String(leftValue || '').localeCompare(String(rightValue || ''));
            return sortOrder === 'desc' ? -result : result;
          }
          const result = Number(leftValue || 0) - Number(rightValue || 0);
          return sortOrder === 'desc' ? -result : result;
        }
      : (left: OperationOrder, right: OperationOrder): number => {
          const leftTimestamp = getRecordTimestamp(left);
          const rightTimestamp = getRecordTimestamp(right);
          if (leftTimestamp !== null && rightTimestamp !== null) return rightTimestamp - leftTimestamp;
          if (leftTimestamp !== null) return -1;
          if (rightTimestamp !== null) return 1;
          return 0;
        };
    const ranked: RankedRecord<OperationOrder>[] = [];
    let total = 0;
    const tieBreak = (left: RankedRecord<OperationOrder>, right: RankedRecord<OperationOrder>) => {
      if (getRecordTimestamp(left.value) === null && getRecordTimestamp(right.value) === null) {
        return right.index - left.index;
      }
      return left.index - right.index;
    };

    await this.forEachOperationOrder((order, index) => {
      if (!matches(order)) return;
      total += 1;
      addToBoundedRankedWindow(ranked, { value: order, index }, end, compare, tieBreak);
    });

    ranked.sort((left, right) => compareRankedRecords(left, right, compare, tieBreak));
    const data = await this.hydrateImageReferences(ranked.slice(start, end).map(record => record.value), 'operationOrders');
    return { data, total, pages: Math.max(1, Math.ceil(total / safeLimit)) };
  }

  async getInboxMessagesPaginated(page: number = 1, limit: number = 20, filters?: any) {
    return this.getPaginatedCollection('inboxMessages', page, limit, filters);
  }

  async getEmailLogsPaginated(page: number = 1, limit: number = 20, filters?: any) {
    return this.getPaginatedCollection('emailLogs', page, limit, filters);
  }

  async getAttendancePaginated(page: number = 1, limit: number = 20, filters?: any) {
    return this.getPaginatedCollection('attendance', page, limit, filters);
  }

  async saveQuotation(quotation: Quotation) {
    const quotations = await this.getQuotations();
    const index = quotations.findIndex(q => q.id === quotation.id);
    const updatedQuotation = { ...quotation };
    if (this.currentUser) {
      if (index === -1) updatedQuotation.createdBy = this.currentUser;
      updatedQuotation.updatedBy = this.currentUser;
    }
    const newQuotations = [...quotations];
    if (index > -1) newQuotations[index] = updatedQuotation;
    else newQuotations.push(updatedQuotation);
    await this.saveCollection('quotations', newQuotations);
  }

  async deleteQuotation(id: string) {
    const quotations = await this.getQuotations();
    const newQuotations = quotations.filter(q => q.id !== id);
    await this.saveCollection('quotations', newQuotations);
  }

  async autoDeleteEmailLogs(days: number) {
    if (days <= 0) return;
    const logs = await this.getEmailLogs();
    const now = Date.now();
    const cutoff = now - (days * 24 * 60 * 60 * 1000);
    const newLogs = logs.filter(log => log.timestamp > cutoff);
    if (newLogs.length !== logs.length) {
      await this.saveCollection('emailLogs', newLogs);
    }
  }

  async inspectSharedDatabase(): Promise<void> {
    if (!isSharedMode()) throw new Error('Shared mode is not enabled');

    // Read server data only.
    const response = await fetchApi('/api/database/shared');
    if (!response.ok) throw new Error(`Shared database inspection failed: ${response.status}`);
    if (!response.headers.get('ETag')) throw new Error('Missing shared database version');

    const serverData: unknown = await response.json();
    if (!serverData || typeof serverData !== 'object' || Array.isArray(serverData)) {
      throw new Error('Invalid shared database response');
    }

    const keys = Object.keys(this.getInitialData()) as (keyof DBStructure)[];
    const server = serverData as Record<string, unknown>;
    const localCounts: Record<string, number> = {};
    const indexedCounts: Record<string, number> = {};

    // Read localStorage without changing it.
    if (typeof localStorage !== 'undefined') {
      let fullLocal: Record<string, unknown> = {};
      try {
        const raw = localStorage.getItem(getStorageKey());
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            fullLocal = parsed as Record<string, unknown>;
          }
        }
      } catch {
        console.warn('[SharedDatabase] Could not parse full localStorage snapshot.');
      }

      for (const key of keys) {
        try {
          const raw = localStorage.getItem(`${getStorageKey()}_${key}`);
          const value = raw !== null ? JSON.parse(raw) : fullLocal[key];
          localCounts[String(key)] = Array.isArray(value) ? value.length : 0;
        } catch {
          localCounts[String(key)] = -1;
        }
      }
    }

    // Open only an already-existing IndexedDB database.
    if (typeof indexedDB !== 'undefined') {
      const factory = indexedDB as IDBFactory & {
        databases?: () => Promise<Array<{ name?: string }>>;
      };

      if (factory.databases) {
        const databaseName = getLargeDataDBName();
        const existing = await factory.databases();
        if (existing.some(item => item.name === databaseName)) {
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open(databaseName);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error('Could not open existing local database'));
            request.onupgradeneeded = () => {
              request.transaction?.abort();
              reject(new Error('Local database unexpectedly required an upgrade; inspection stopped.'));
            };
          });

          try {
            const readAll = (storeName: string): Promise<any[]> => {
              if (!db.objectStoreNames.contains(storeName)) return Promise.resolve([]);
              return new Promise((resolve, reject) => {
                const transaction = db.transaction(storeName, 'readonly');
                const request = transaction.objectStore(storeName).getAll();
                request.onsuccess = () => resolve(request.result || []);
                request.onerror = () => reject(request.error || new Error(`Could not read ${storeName}`));
              });
            };

            const [records, legacy, orders] = await Promise.all([
              readAll(COLLECTION_RECORDS_STORE_NAME),
              readAll(LARGE_DATA_STORE_NAME),
              readAll(OPERATION_ORDERS_STORE_NAME)
            ]);

            for (const key of keys) {
              const name = String(key);
              if (name === 'operationOrders' && orders.length > 0) {
                indexedCounts[name] = orders.length;
              } else {
                const currentRecords = records.filter(record => record?.collection === name);
                const legacyEntry = legacy.find(entry => entry?.key === name);
                const legacyData = legacyEntry?.data;
                indexedCounts[name] = currentRecords.length > 0
                  ? currentRecords.length
                  : Array.isArray(legacyData) ? legacyData.length : 0;
              }
            }
          } finally {
            db.close();
          }
        }
      } else {
        console.warn('[SharedDatabase] Browser does not support listing existing IndexedDB databases; local IndexedDB was not opened.');
      }
    }

    const comparison = keys.map(key => {
      const name = String(key);
      const remote = server[name];
      return {
        collection: name,
        postgres: Array.isArray(remote) ? remote.length : -1,
        indexedDB: indexedCounts[name] ?? -1,
        localStorage: localCounts[name] ?? -1
      };
    });

    console.table(comparison);
    console.info('[SharedDatabase] Read-only comparison completed. No local or server data was changed.');
  }

  async loadSharedData(collection?: string, serverUrl?: string, allowConflictResolution = false) {
    if (!isSharedMode()) return;
    if (this.sharedDataNeedsResolution && !allowConflictResolution) {
      throw new Error('Local shared-data changes need to be preserved before reloading server data.');
    }
    
    try {
      do {
        await this.flushPendingDBSave();
      } while (this.pendingDBSave);
      if (this.sharedDataNeedsResolution && !allowConflictResolution) {
        throw new Error('A pending shared-data save conflicted with the server; local changes were preserved.');
      }
      const loadGeneration = this.localWriteGeneration;
      if (!collection) {
        const collectionKeys = Object.keys(this.getInitialData()) as (keyof DBStructure)[];
        await Promise.all(collectionKeys.map(key =>
          key === 'operationOrders' ? this.getOperationOrders() : this.getCollectionAsync(key)
        ));
      }
      const localSnapshot = this.snapshotDatabase(this.getDB());
      const query = collection ? `?collection=${encodeURIComponent(collection)}` : '';
      const endpointBase = serverUrl
        ? `${serverUrl.replace(/\/$/, '')}/api/database/shared`
        : '/api/database/shared';
      await this.enqueuePersistence(async () => {
        if (loadGeneration !== this.localWriteGeneration) {
          this.markSharedDataConflict();
          throw new Error('Local data changed while shared data was loading; local edits were preserved.');
        }
        const response = await fetchApi(`${endpointBase}${query}`);
        if (!response.ok) throw new Error(`Shared database load failed with status ${response.status}`);
        const version = response.headers.get('ETag');
        if (!version) throw new Error('Shared database response did not include its version');
        const sharedData = await response.json();
        if (loadGeneration !== this.localWriteGeneration) {
          this.markSharedDataConflict();
          throw new Error('Local data changed while shared data was loading; local edits were preserved.');
        }
        if (!collection && !allowConflictResolution) {
          const emptyRemoteCollections = (Object.keys(sharedData) as (keyof DBStructure)[])
            .filter(key => key !== 'users' &&
              Array.isArray(sharedData[key]) &&
              sharedData[key].length === 0 &&
              localSnapshot[key].length > 0);
          if (emptyRemoteCollections.length > 0) {
            this.markSharedDataConflict();
            throw new Error(
              `The shared database has empty collections while local saved data exists (${emptyRemoteCollections.join(', ')}); local data was preserved for conflict resolution.`
            );
          }
        }
        const mergedData: DBStructure = {
          ...localSnapshot,
          ...sharedData
        };
        await this.persistDatabase(mergedData, false);
        if (loadGeneration !== this.localWriteGeneration) {
          this.markSharedDataConflict();
          throw new Error('Local data changed while shared data was loading; local edits were preserved.');
        }
        this.setSharedDatabaseVersion(version);
        this.publishDatabaseSnapshot(mergedData, 'all');
      });
      console.log('Shared data loaded successfully');
    } catch (error) {
      console.warn('Failed to load shared data:', error);
      throw error;
    }
  }
}


export const dbService = new DBService();

if (typeof window !== 'undefined') {
  window.setTimeout(() => { void dbService.compressStoredImages(); }, 20000);
}
