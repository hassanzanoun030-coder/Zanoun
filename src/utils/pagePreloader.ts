const routeLoaders: Record<string, () => Promise<unknown>> = {
  sales: () => import('../../pages/Dashboard'),
  quotations: () => import('../../pages/Quotations'),
  orders: () => import('../../pages/Orders'),
  pos: () => import('../../pages/POS'),
  devices: () => import('../../pages/Devices'),
  purchases: () => import('../../pages/Purchases'),
  purchasing: () => import('../../pages/Purchasing'),
  inventory: () => import('../../pages/Inventory'),
  'finished-products': () => import('../../pages/FinishedProducts'),
  catalog: () => import('../../pages/Catalog'),
  reports: () => import('../../pages/Reports'),
  costs: () => import('../../pages/Costs'),
  transport: () => import('../../pages/Transport'),
  employees: () => import('../../pages/Employees'),
  'sales-reps': () => import('../../pages/SalesReps'),
  clients: () => import('../../pages/Clients'),
  customers: () => import('../../pages/Customers'),
  messages: () => import('../../pages/Messages'),
  invoices: () => import('../../pages/Invoices'),
  maintenance: () => import('../../pages/Maintenance'),
  'users-manager': () => import('../../pages/UsersManager'),
};

const preloadedRoutes = new Map<string, Promise<void>>();

export const preloadPage = (route: string) => {
  const load = routeLoaders[route];
  if (!load || preloadedRoutes.has(route)) return;

  const preload = load()
    .then(() => undefined)
    .catch(error => {
      preloadedRoutes.delete(route);
      console.error(`Failed to preload page "${route}":`, error);
    });
  preloadedRoutes.set(route, preload);
};
