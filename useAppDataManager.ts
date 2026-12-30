import { useState, useCallback, useRef, useEffect } from 'react';
import { dbService } from './dbService';
import { Product, Order, OperationOrder, Client, Employee, AttendanceRecord, Section, PurchaseOrder, FinishedProduct, OvertimeSessionRecord, MaterialPrice, SalesRep, Quotation, User, PurchaseRequest, MaintenanceRequest, CostSheet, Machine } from './types';
import { DocumentTemplate, DocumentTemplateVersion } from './src/types/documentTemplate';

export const useAppDataManager = () => {
  // State
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [operationOrders, setOperationOrders] = useState<OperationOrder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [finishedProducts, setFinishedProducts] = useState<FinishedProduct[]>([]);
  const [overtimeHistory, setOvertimeHistory] = useState<OvertimeSessionRecord[]>([]);
  const [materialPrices, setMaterialPrices] = useState<MaterialPrice[]>([]);
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [maintenanceRequests, setMaintenanceRequests] = useState<MaintenanceRequest[]>([]);
  const [costSheets, setCostSheets] = useState<CostSheet[]>([]);
  const [documentTemplates, setDocumentTemplates] = useState<DocumentTemplate[]>([]);
  const [templateVersions, setTemplateVersions] = useState<DocumentTemplateVersion[]>([]);
  
  // Versions and Refs
  const versionsRef = useRef<Record<string, number>>({});
  const invalidateLoadedVersions = useCallback(() => {
    versionsRef.current = {};
  }, []);
  const productsRef = useRef(products);
  const ordersRef = useRef(orders);
  const operationOrdersRef = useRef(operationOrders);
  const clientsRef = useRef(clients);
  const employeesRef = useRef(employees);
  const attendanceRef = useRef(attendance);
  const sectionsRef = useRef(sections);
  const purchaseRequestsRef = useRef(purchaseRequests);
  const costSheetsRef = useRef(costSheets);
  const purchaseOrdersRef = useRef(purchaseOrders);
  const finishedProductsRef = useRef(finishedProducts);
  const overtimeHistoryRef = useRef(overtimeHistory);
  const materialPricesRef = useRef(materialPrices);
  const salesRepsRef = useRef(salesReps);
  const quotationsRef = useRef(quotations);
  const usersRef = useRef(users);
  const maintenanceRequestsRef = useRef(maintenanceRequests);
  const documentTemplatesRef = useRef(documentTemplates);
  const machinesRef = useRef((sections || []).flatMap(s => s.machines || []));

  // Sync Refs with State
  useEffect(() => { productsRef.current = products; }, [products]);
  useEffect(() => { ordersRef.current = orders; }, [orders]);
  useEffect(() => { operationOrdersRef.current = operationOrders; }, [operationOrders]);
  useEffect(() => { clientsRef.current = clients; }, [clients]);
  useEffect(() => { employeesRef.current = employees; }, [employees]);
  useEffect(() => { attendanceRef.current = attendance; }, [attendance]);
  useEffect(() => { sectionsRef.current = sections; }, [sections]);
  useEffect(() => { purchaseRequestsRef.current = purchaseRequests; }, [purchaseRequests]);
  useEffect(() => { costSheetsRef.current = costSheets; }, [costSheets]);
  useEffect(() => { purchaseOrdersRef.current = purchaseOrders; }, [purchaseOrders]);
  useEffect(() => { finishedProductsRef.current = finishedProducts; }, [finishedProducts]);
  useEffect(() => { overtimeHistoryRef.current = overtimeHistory; }, [overtimeHistory]);
  useEffect(() => { materialPricesRef.current = materialPrices; }, [materialPrices]);
  useEffect(() => { salesRepsRef.current = salesReps; }, [salesReps]);
  useEffect(() => { quotationsRef.current = quotations; }, [quotations]);
  useEffect(() => { usersRef.current = users; }, [users]);
  useEffect(() => { maintenanceRequestsRef.current = maintenanceRequests; }, [maintenanceRequests]);
  useEffect(() => { documentTemplatesRef.current = documentTemplates; }, [documentTemplates]);
  useEffect(() => { machinesRef.current = (sections || []).flatMap(s => s.machines || []); }, [sections]);

  // Refresh Logic Helper
  const createRefresher = (key: string, fetchFn: () => Promise<any>, setter: (data: any) => void) => {
    return async () => {
      if (versionsRef.current[key] === dbService.getCollectionVersion(key)) return;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const versionBeforeRead = dbService.getCollectionVersion(key);
        const data = await fetchFn();
        const versionAfterRead = dbService.getCollectionVersion(key);
        if (versionBeforeRead !== versionAfterRead) continue;
        setter(data);
        versionsRef.current[key] = versionAfterRead;
        return;
      }
      throw new Error(`Collection ${key} changed repeatedly while it was being refreshed.`);
    };
  };

  const refreshProducts = useCallback(createRefresher('products', () => dbService.getProducts(), setProducts), []);
  const refreshOperationOrders = useCallback(createRefresher('operationOrders', () => dbService.getOperationOrders(), setOperationOrders), []);
  const refreshClients = useCallback(createRefresher('clients', () => dbService.getClients(), setClients), []);
  const refreshEmployees = useCallback(createRefresher('employees', () => dbService.getEmployees(), setEmployees), []);
  const refreshOrders = useCallback(createRefresher('orders', () => dbService.getOrders(), setOrders), []);
  const refreshAttendance = useCallback(createRefresher('attendance', () => dbService.getAttendance(), setAttendance), []);
  const refreshSections = useCallback(createRefresher('sections', () => dbService.getSections(), setSections), []);
  const refreshPurchaseOrders = useCallback(createRefresher('purchaseOrders', () => dbService.getPurchaseOrders(), setPurchaseOrders), []);
  const refreshFinishedProducts = useCallback(createRefresher('finishedProducts', () => dbService.getFinishedProducts(), setFinishedProducts), []);
  const refreshOvertimeHistory = useCallback(createRefresher('overtimeHistory', () => dbService.getOvertimeHistory(), setOvertimeHistory), []);
  const refreshMaterialPrices = useCallback(createRefresher('materialPrices', () => dbService.getMaterialPrices(), setMaterialPrices), []);
  const refreshSalesReps = useCallback(createRefresher('salesReps', () => dbService.getSalesReps(), setSalesReps), []);
  const refreshQuotations = useCallback(createRefresher('quotations', () => dbService.getQuotations(), setQuotations), []);
  const refreshUsers = useCallback(createRefresher('users', () => dbService.getUsers(), setUsers), []);
  const refreshPurchaseRequests = useCallback(createRefresher('purchaseRequests', () => dbService.getPurchaseRequests(), setPurchaseRequests), []);
  const refreshMaintenanceRequests = useCallback(createRefresher('maintenanceRequests', () => dbService.getMaintenanceRequests(), setMaintenanceRequests), []);
  const refreshCostSheets = useCallback(createRefresher('costSheets', () => dbService.getCostSheets(), setCostSheets), []);
  const refreshDocumentTemplates = useCallback(createRefresher('documentTemplates', () => dbService.getDocumentTemplates(), setDocumentTemplates), []);
  const refreshTemplateVersions = useCallback(createRefresher('templateVersions', () => dbService.getTemplateVersions(), setTemplateVersions), []);

  const [machines, setMachines] = useState<Machine[]>((sections || []).flatMap(s => s.machines || []));
  useEffect(() => { setMachines((sections || []).flatMap(s => s.machines || [])); }, [sections]);
  const refreshMachines = refreshSections;
  return {
    products,
    setProducts,
    orders,
    setOrders,
    operationOrders,
    setOperationOrders,
    clients,
    setClients,
    employees,
    setEmployees,
    attendance,
    setAttendance,
    sections,
    setSections,
    purchaseOrders,
    setPurchaseOrders,
    finishedProducts,
    setFinishedProducts,
    overtimeHistory,
    setOvertimeHistory,
    materialPrices,
    setMaterialPrices,
    salesReps,
    setSalesReps,
    quotations,
    setQuotations,
    users,
    setUsers,
    purchaseRequests,
    setPurchaseRequests,
    maintenanceRequests,
    setMaintenanceRequests,
    costSheets,
    setCostSheets,
    documentTemplates,
    setDocumentTemplates,
    templateVersions,
    setTemplateVersions,

    productsRef,
    ordersRef,
    operationOrdersRef,
    clientsRef,
    employeesRef,
    attendanceRef,
    sectionsRef,
    purchaseRequestsRef,
    costSheetsRef,

    refreshProducts,
    refreshOperationOrders,
    refreshClients,
    refreshEmployees,
    refreshOrders,
    refreshAttendance,
    refreshSections,
    refreshPurchaseOrders,
    refreshFinishedProducts,
    refreshOvertimeHistory,
    refreshMaterialPrices,
    refreshSalesReps,
    refreshQuotations,
    refreshUsers,
    refreshPurchaseRequests,
    refreshMaintenanceRequests,
    refreshCostSheets,
    refreshDocumentTemplates,
    refreshTemplateVersions,

    machines,
    refreshMachines,
    setMachines,
    versionsRef,
    invalidateLoadedVersions
    ,
    purchaseOrdersRef,
    finishedProductsRef,
    overtimeHistoryRef,
    materialPricesRef,
    salesRepsRef,
    quotationsRef,
    usersRef,
    maintenanceRequestsRef,
    machinesRef
  };
};