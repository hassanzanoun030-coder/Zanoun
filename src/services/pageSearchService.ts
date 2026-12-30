/**
 * Page-Specific Search Service
 * Handles context-aware searching across different pages
 */

// Search Result Type
export interface SearchResult {
  type: 'quotation' | 'order' | 'employee' | 'product' | 'client' | 'vehicle' | 'transport';
  id: string;
  title: string;
  subtitle?: string;
  metadata?: Record<string, any>;
  score?: number; // For ranking results
}

// ============================================
// QUOTATIONS SEARCH
// ============================================
export async function searchQuotations(
  searchTerm: string,
  quotations: any[],
  fetchMethod?: (page: number, limit: number, filters: any) => Promise<any>
): Promise<SearchResult[]> {
  if (!searchTerm.trim()) return [];

  const term = searchTerm.toLowerCase();

  // Client-side search (fast, limited data)
  const results = quotations
    .filter(q =>
      q.quotationNumber?.toLowerCase().includes(term) ||
      q.clientName?.toLowerCase().includes(term) ||
      q.representative?.toLowerCase().includes(term) ||
      q.id?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(q => ({
      type: 'quotation' as const,
      id: q.id,
      title: `Q-${q.quotationNumber || q.id}`,
      subtitle: `${q.clientName || 'N/A'} • ${q.status || 'pending'}`,
      metadata: {
        quotationNumber: q.quotationNumber,
        status: q.status,
        amount: q.total,
        date: q.date,
        representative: q.representative
      },
      score: calculateScore(q, term)
    }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));

  return results;
}

// ============================================
// ORDERS SEARCH
// ============================================
export async function searchOrders(
  searchTerm: string,
  operationOrders: any[],
  fetchMethod?: (page: number, limit: number, filters: any) => Promise<any>
): Promise<SearchResult[]> {
  if (!searchTerm.trim()) return [];

  const term = searchTerm.toLowerCase();

  // Client-side search
  const results = operationOrders
    .filter(o =>
      o.id?.toLowerCase().includes(term) ||
      o.clientName?.toLowerCase().includes(term) ||
      o.orderNumber?.toLowerCase().includes(term) ||
      o.orderType?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(o => ({
      type: 'order' as const,
      id: o.id,
      title: `#${o.id}`,
      subtitle: `${o.clientName || 'N/A'} • ${o.status || 'pending'}`,
      metadata: {
        orderId: o.id,
        status: o.status,
        clientName: o.clientName,
        orderType: o.orderType,
        createdDate: o.createdDate,
        deadline: o.deadline
      },
      score: calculateScore(o, term)
    }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));

  return results;
}

// ============================================
// TRANSPORT/VEHICLES SEARCH
// ============================================
export async function searchTransport(
  searchTerm: string,
  vehicles: any[]
): Promise<SearchResult[]> {
  if (!searchTerm.trim()) return [];

  const term = searchTerm.toLowerCase();

  const results = vehicles
    .filter(v =>
      v.plate?.toLowerCase().includes(term) ||
      v.internalId?.toLowerCase().includes(term) ||
      v.brand?.toLowerCase().includes(term) ||
      v.model?.toLowerCase().includes(term) ||
      v.category?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(v => ({
      type: 'vehicle' as const,
      id: v.internalId,
      title: `${v.brand} ${v.model}`,
      subtitle: `${v.plate} • ${v.status || 'available'}`,
      metadata: {
        plate: v.plate,
        internalId: v.internalId,
        status: v.status,
        km: v.km,
        lastMaintenance: v.lastMaintenance,
        lastDriver: v.lastDriver
      },
      score: calculateScore(v, term)
    }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));

  return results;
}

// ============================================
// INVENTORY/PRODUCTS SEARCH
// ============================================
export async function searchInventory(
  searchTerm: string,
  products: any[]
): Promise<SearchResult[]> {
  if (!searchTerm.trim()) return [];

  const term = searchTerm.toLowerCase();

  const results = products
    .filter(p =>
      p.name?.toLowerCase().includes(term) ||
      p.sku?.toLowerCase().includes(term) ||
      p.code?.toLowerCase().includes(term) ||
      p.category?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(p => ({
      type: 'product' as const,
      id: p.id,
      title: p.name,
      subtitle: `${p.sku || p.code || 'N/A'} • ${p.category || 'N/A'}`,
      metadata: {
        sku: p.sku,
        code: p.code,
        category: p.category,
        price: p.price,
        quantity: p.quantity
      },
      score: calculateScore(p, term)
    }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));

  return results;
}

// ============================================
// CLIENTS SEARCH
// ============================================
export async function searchClients(
  searchTerm: string,
  clients: any[]
): Promise<SearchResult[]> {
  if (!searchTerm.trim()) return [];

  const term = searchTerm.toLowerCase();

  const results = clients
    .filter(c =>
      c.name?.toLowerCase().includes(term) ||
      c.contactPerson?.toLowerCase().includes(term) ||
      c.email?.toLowerCase().includes(term) ||
      c.phone?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(c => ({
      type: 'client' as const,
      id: c.id,
      title: c.name,
      subtitle: `${c.contactPerson || 'N/A'} • ${c.city || 'N/A'}`,
      metadata: {
        contactPerson: c.contactPerson,
        email: c.email,
        phone: c.phone,
        city: c.city,
        address: c.address
      },
      score: calculateScore(c, term)
    }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));

  return results;
}

// ============================================
// EMPLOYEES SEARCH
// ============================================
export async function searchEmployees(
  searchTerm: string,
  employees: any[]
): Promise<SearchResult[]> {
  if (!searchTerm.trim()) return [];

  const term = searchTerm.toLowerCase();

  const results = employees
    .filter(e =>
      e.name?.toLowerCase().includes(term) ||
      e.employeeId?.toLowerCase().includes(term) ||
      e.section?.toLowerCase().includes(term) ||
      e.position?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(e => ({
      type: 'employee' as const,
      id: e.id,
      title: e.name,
      subtitle: `${e.employeeId} • ${e.position || 'N/A'}`,
      metadata: {
        employeeId: e.employeeId,
        section: e.section,
        position: e.position,
        status: e.status,
        joinDate: e.joinDate
      },
      score: calculateScore(e, term)
    }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));

  return results;
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Calculate relevance score for ranking results
 * Higher score = more relevant
 */
function calculateScore(item: any, searchTerm: string): number {
  let score = 0;
  const term = searchTerm.toLowerCase();

  // Get all string fields from the item
  const fields = Object.values(item)
    .filter(v => typeof v === 'string')
    .map(v => (v as string).toLowerCase());

  // Exact match = high score
  if (fields.some(f => f === term)) score += 100;

  // Field starts with term = medium-high score
  if (fields.some(f => f.startsWith(term))) score += 50;

  // Term in middle of field = medium score
  if (fields.some(f => f.includes(term))) score += 25;

  // Penalize longer strings (prefer shorter, more relevant matches)
  fields.forEach(f => {
    if (f.includes(term)) {
      score -= Math.max(0, (f.length - term.length - 20) / 10);
    }
  });

  return Math.max(0, score);
}

/**
 * Group results by type
 */
export function groupResultsByType(
  results: SearchResult[]
): Record<string, SearchResult[]> {
  return results.reduce((acc, result) => {
    if (!acc[result.type]) acc[result.type] = [];
    acc[result.type].push(result);
    return acc;
  }, {} as Record<string, SearchResult[]>);
}

/**
 * Get icon for result type
 */
export function getResultTypeIcon(type: string): string {
  const iconMap: Record<string, string> = {
    quotation: '📄',
    order: '📦',
    product: '📊',
    client: '👤',
    employee: '👨‍💼',
    vehicle: '🚗',
    transport: '🚚'
  };
  return iconMap[type] || '📋';
}

/**
 * Get label for result type
 */
export function getResultTypeLabel(type: string, t?: any): string {
  const labels: Record<string, string> = {
    quotation: 'Quotations',
    order: 'Orders',
    product: 'Products',
    client: 'Clients',
    employee: 'Employees',
    vehicle: 'Vehicles',
    transport: 'Transport'
  };
  return labels[type] || 'Results';
}

/**
 * Convert array to unique by key (for deduplication)
 */
export function uniqueByKey<T>(array: T[], keyFn: (item: T) => any): T[] {
  const seen = new Set();
  return array.filter(item => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
