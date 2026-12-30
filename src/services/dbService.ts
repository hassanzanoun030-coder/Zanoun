import { fetchApi } from './api';
import { setLocalStorageItem } from '../utils/localStorage';
import { Product, Client, Order, User, Section, UserPermissions, OperationOrder, PurchaseRequest, MaintenanceRequest, CostSheet, Employee, AttendanceRecord, PurchaseOrder, FinishedProduct, OvertimeSessionRecord, MaterialPrice, SalesRep, EmailLog, Machine, Quotation, InboxMessage, AppSettings } from '@root/types';

const SAVED_SETTINGS_KEY = 'zanoun_app_settings';
const STORAGE_KEY = 'AdFactoryDB2';
const SHARED_MODE_KEY = 'zanoun_shared_mode';
const OLD_STORAGE_KEY = 'adfactory_db';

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
}

const isSharedMode = () => {
  return typeof localStorage !== 'undefined' && localStorage.getItem(SHARED_MODE_KEY) === 'true';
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

const initialData: DBStructure = {
  users: [
    { 
      id: 'u-hassan', 
      username: 'hassan zanoun', 
      password: '12345',
      role: 'hassan', 
      permissions: { ...defaultPermissions } 
    }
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
  inboxMessages: []
};

class DBService {
  private cache: Partial<DBStructure> = {};
  private fullCache: DBStructure | null = null;
  private versions: Record<string, number> = {};
  private listeners: ((type: string, data?: any) => void)[] = [];
  private defaultTempPassword: string = '12345';
  private currentUser: string | null = null;
  private saveTimeout: NodeJS.Timeout | null = null;
  private notifyTimeout: NodeJS.Timeout | null = null;
  private pendingNotifications: Set<string> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) {
          this.fullCache = null;
          this.cache = {};
          this.notify('all');
        }
      });
    }
  }

  setCurrentUser(username: string | null) {
    this.currentUser = username;
  }

  private notify(type: string, data?: any) {
    if (type === 'none') return;
    this.pendingNotifications.add(type);
    if (this.notifyTimeout) clearTimeout(this.notifyTimeout);
    this.notifyTimeout = setTimeout(() => {
      const types = Array.from(this.pendingNotifications);
      this.pendingNotifications.clear();
      if (types.includes('all')) {
        this.listeners.forEach(l => l('all', data));
      } else {
        types.forEach(t => this.listeners.forEach(l => l(t, data)));
      }
      this.notifyTimeout = null;
    }, 10);
  }

  getDB(): DBStructure {
    if (this.fullCache) return this.fullCache;
    const db: any = {};
    const initial = JSON.parse(JSON.stringify(initialData));
    Object.keys(initial).forEach(key => {
      const data = typeof localStorage !== 'undefined' ? localStorage.getItem(`${STORAGE_KEY}_${key}`) : null;
      db[key] = data ? JSON.parse(data) : (initial as any)[key];
    });
    this.fullCache = db as DBStructure;
    return this.fullCache;
  }

  private saveCollection<K extends keyof DBStructure>(key: K, data: DBStructure[K]) {
    this.cache[key] = data;
    if (this.fullCache) (this.fullCache as any)[key] = data;
    if (typeof localStorage !== 'undefined') {
      setLocalStorageItem(`${STORAGE_KEY}_${key}`, JSON.stringify(data));
    }
    this.notify(key, data);
  }

  async getEmployees(): Promise<Employee[]> {
    const db = this.getDB();
    return [...(db.employees || [])];
  }

  async saveEmployee(employee: Employee) {
    const employees = await this.getEmployees();
    const index = employees.findIndex(e => e.id === employee.id);
    const newEmployees = [...employees];
    if (index > -1) newEmployees[index] = employee;
    else newEmployees.push(employee);
    this.saveCollection('employees', newEmployees);
  }

  async getAttendance(): Promise<AttendanceRecord[]> {
    const db = this.getDB();
    return [...(db.attendance || [])];
  }

  async saveAttendance(records: AttendanceRecord[]) {
    const attendance = await this.getAttendance();
    const newAttendance = [...attendance];
    records.forEach(rec => {
      const index = newAttendance.findIndex(a => a.employeeId === rec.employeeId && a.date === rec.date);
      if (index > -1) newAttendance[index] = rec;
      else newAttendance.push(rec);
    });
    this.saveCollection('attendance', newAttendance);
  }

  async getOperationOrders(): Promise<OperationOrder[]> {
    const db = this.getDB();
    return [...(db.operationOrders || [])];
  }

  async getSections(): Promise<Section[]> {
    const db = this.getDB();
    return [...(db.sections || [])];
  }

  async getProducts(): Promise<Product[]> {
    const db = this.getDB();
    return [...(db.products || [])];
  }

  async getMaterialPrices(): Promise<MaterialPrice[]> {
    const db = this.getDB();
    return [...(db.materialPrices || [])];
  }

  async getCostSheets(): Promise<CostSheet[]> {
    const db = this.getDB();
    return [...(db.costSheets || [])];
  }

  async saveSettings(settings: AppSettings) {
    setLocalStorageItem(SAVED_SETTINGS_KEY, JSON.stringify(settings));
    this.notify('settings', settings);
  }

  onDataChange(callback: (type: string, data?: any) => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }
}

export const dbService = new DBService();