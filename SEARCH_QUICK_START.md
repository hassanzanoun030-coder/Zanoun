# Quick-Start Implementation Guide

## Step-by-Step Implementation

### Step 1: Create Search Service (pageSearchService.ts)

**File**: `src/services/pageSearchService.ts`

```typescript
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
      title: `Q-${q.quotationNumber}`,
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
export function getResultTypeIcon(type: string): JSX.Element {
  const iconMap: Record<string, any> = {
    quotation: '📄',
    order: '📦',
    product: '📊',
    client: '👤',
    employee: '👨‍💼',
    vehicle: '🚗',
    transport: '🚚'
  };
  return <span>{iconMap[type] || '📋'}</span>;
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
```

---

### Step 2: Create Custom Hook (useContextAwareSearch.ts)

**File**: `src/hooks/useContextAwareSearch.ts`

```typescript
import { useCallback } from 'react';
import { useApp } from '../AppContext';
import {
  searchQuotations,
  searchOrders,
  searchTransport,
  searchInventory,
  searchClients,
  searchEmployees,
  SearchResult
} from '../services/pageSearchService';

/**
 * Context-aware search hook
 * Routes search requests to page-specific search functions
 * based on the current active tab
 */
export const useContextAwareSearch = () => {
  const {
    activeTab,
    quotations,
    operationOrders,
    products,
    clients,
    employees,
    fetchQuotationsPaginated,
    fetchOperationOrdersPaginated,
  } = useApp();

  /**
   * Get search results based on current page context
   */
  const getPageSpecificResults = useCallback(
    async (searchTerm: string): Promise<SearchResult[]> => {
      if (!searchTerm.trim()) return [];

      try {
        switch (activeTab) {
          case 'quotations':
            return await searchQuotations(searchTerm, quotations, fetchQuotationsPaginated);

          case 'orders':
            return await searchOrders(searchTerm, operationOrders, fetchOperationOrdersPaginated);

          case 'sales':
            // Sales searches both orders and quotations
            try {
              const [orderResults, quotationResults] = await Promise.all([
                searchOrders(searchTerm, operationOrders, fetchOperationOrdersPaginated),
                searchQuotations(searchTerm, quotations, fetchQuotationsPaginated)
              ]);
              // Combine and limit to 5 per type
              return [...orderResults.slice(0, 5), ...quotationResults.slice(0, 5)];
            } catch (error) {
              console.error('Sales search error:', error);
              return [];
            }

          case 'transport':
            // Note: You'll need to get vehicles data from AppContext or Transport component
            // For now, returning empty - update when transport data is available globally
            return await searchTransport(searchTerm, []);

          case 'inventory':
            return await searchInventory(searchTerm, products);

          case 'clients':
            return await searchClients(searchTerm, clients);

          case 'employees':
            return await searchEmployees(searchTerm, employees);

          default:
            // Unknown page - return empty
            return [];
        }
      } catch (error) {
        console.error(`Search error for tab "${activeTab}":`, error);
        return [];
      }
    },
    [
      activeTab,
      quotations,
      operationOrders,
      products,
      clients,
      employees,
      fetchQuotationsPaginated,
      fetchOperationOrdersPaginated
    ]
  );

  /**
   * Get the page to navigate to based on result type
   */
  const getPageForResultType = useCallback((resultType: string): string => {
    const typeToPageMap: Record<string, string> = {
      quotation: 'quotations',
      order: 'orders',
      product: 'inventory',
      client: 'clients',
      employee: 'employees',
      vehicle: 'transport',
      transport: 'transport'
    };
    return typeToPageMap[resultType] || activeTab;
  }, [activeTab]);

  return {
    getPageSpecificResults,
    getPageForResultType,
    currentPage: activeTab
  };
};
```

---

### Step 3: Update TopBar.tsx

**File**: `components/TopBar.tsx` (around line 1500)

```typescript
// ADD IMPORTS
import { useContextAwareSearch } from '../hooks/useContextAwareSearch';
import { SearchResult, groupResultsByType, getResultTypeIcon, getResultTypeLabel } from '../services/pageSearchService';

// INSIDE TopBar COMPONENT, replace the old searchResults logic:

// Add after existing state declarations (around line 190)
const { getPageSpecificResults, getPageForResultType } = useContextAwareSearch();
const [contextAwareResults, setContextAwareResults] = useState<SearchResult[]>([]);
const [isSearchLoading, setIsSearchLoading] = useState(false);

// Replace old searchResults useMemo with this:
useEffect(() => {
  if (!searchTerm.trim()) {
    setContextAwareResults([]);
    return;
  }

  const performSearch = async () => {
    setIsSearchLoading(true);
    try {
      const results = await getPageSpecificResults(searchTerm);
      setContextAwareResults(results);
    } catch (error) {
      console.error('Search failed:', error);
      setContextAwareResults([]);
    } finally {
      setIsSearchLoading(false);
    }
  };

  // Debounce search to 300ms to avoid excessive calls
  const timer = setTimeout(performSearch, 300);
  return () => clearTimeout(timer);
}, [searchTerm, getPageSpecificResults]);

// Add new function to handle result clicks:
const handleResultClick = useCallback((result: SearchResult) => {
  const targetPage = getPageForResultType(result.type);
  
  setShowSearchResults(false);
  setSearchTerm('');
  
  if (targetPage !== activeTab) {
    setActiveTab(targetPage);
  }

  // Optional: Navigate to specific result within page
  // You can store result metadata in AppContext if needed
  if (result.metadata) {
    // Example: setSelectedQuotationId(result.metadata.quotationNumber)
    console.log('Selected result:', result);
  }

  soundService.playActive();
}, [activeTab, setActiveTab, getPageForResultType]);

// REPLACE search results rendering (around line 1550)
// OLD CODE:
{isSearchExpanded && showSearchResults && searchTerm.trim() && (
  <div className="absolute top-12 left-0 w-80 neu-flat bg-white/95 backdrop-blur-lg rounded-2xl p-4 shadow-2xl border border-white/40 overflow-hidden z-[9999]"
  >
    <div className="space-y-4">
      {/* Products, Clients, Orders sections... */}
    </div>
  </div>
)}

// NEW CODE:
{isSearchExpanded && showSearchResults && searchTerm.trim() && (
  <div className="absolute top-12 left-0 w-80 neu-flat bg-white/95 backdrop-blur-lg rounded-2xl p-4 shadow-2xl border border-white/40 overflow-hidden z-[9999] max-h-96 overflow-y-auto">
    {isSearchLoading && (
      <div className="text-center py-6">
        <div className="inline-block animate-spin text-blue-500">
          <RefreshCw size={20} />
        </div>
        <p className="text-xs text-gray-400 mt-2">{t('searching')}...</p>
      </div>
    )}

    {!isSearchLoading && contextAwareResults.length === 0 && (
      <div className="text-center py-6 opacity-40">
        <Search size={24} className="mx-auto mb-2 text-gray-300" />
        <p className="text-xs text-gray-500 italic">{t('noResults')}</p>
        <p className="text-[9px] text-gray-400 mt-1">
          {isAr ? 'لا توجد نتائج مطابقة في هذه الصفحة' : 'No matching results on this page'}
        </p>
      </div>
    )}

    {!isSearchLoading && contextAwareResults.length > 0 && (
      <div className="space-y-4">
        <div className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-2">
          {isAr ? `${contextAwareResults.length} نتائج` : `${contextAwareResults.length} results`}
        </div>
        {contextAwareResults.map(result => (
          <div
            key={`${result.type}-${result.id}`}
            onClick={() => handleResultClick(result)}
            className="flex items-center justify-between p-3 hover:bg-blue-50 rounded-lg cursor-pointer group transition-colors"
          >
            <div className="flex flex-col flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm">{getResultTypeIcon(result.type)}</span>
                <span className="text-xs font-bold text-gray-700 truncate">{result.title}</span>
              </div>
              {result.subtitle && (
                <span className="text-[9px] text-gray-400 mt-0.5 truncate">{result.subtitle}</span>
              )}
            </div>
            <ArrowRight size={12} className="text-blue-400 opacity-0 group-hover:opacity-100 flex-shrink-0 ml-2" />
          </div>
        ))}
      </div>
    )}
  </div>
)}
```

---

### Step 4: Add SearchResult Type to Types

**File**: `src/types/index.ts` (add this)

```typescript
export interface SearchResult {
  type: 'quotation' | 'order' | 'employee' | 'product' | 'client' | 'vehicle' | 'transport';
  id: string;
  title: string;
  subtitle?: string;
  metadata?: Record<string, any>;
  score?: number;
}
```

---

## Testing Your Implementation

### Test 1: Search on Quotations Page
```typescript
// Test case
1. Navigate to Quotations page
2. Type "Q-" in search (if you have quotations starting with Q-)
3. Verify only quotations appear
4. Verify results show quotation numbers (Q-0001, Q-0002, etc.)
5. Click a result and verify you stay on Quotations page
```

### Test 2: Search on Orders Page
```typescript
1. Navigate to Orders page
2. Type an order ID (like "OP-" if that's your format)
3. Verify only orders appear
4. Verify results show order IDs and client names
5. Click result and verify page doesn't navigate
```

### Test 3: Search Term Consistency
```typescript
1. On Orders page, search for term "ABC"
2. Note the results shown
3. Navigate to Quotations page
4. Search for same term "ABC"
5. Verify different results (quotations vs orders)
```

### Test 4: Debouncing
```typescript
1. Click search icon
2. Type a search term one character at a time slowly
3. Verify search doesn't execute on every keystroke
4. Verify results appear after you stop typing (300ms delay)
```

---

## Debugging Tips

### Common Issues & Solutions

**Issue**: Search results not appearing
```typescript
// Debug:
1. Check browser console for errors
2. Verify activeTab is correct
3. Verify data arrays (quotations, operationOrders, etc.) are populated
4. Add console.log in getPageSpecificResults to trace execution

// Solution:
console.log('activeTab:', activeTab);
console.log('searchTerm:', searchTerm);
console.log('results:', contextAwareResults);
```

**Issue**: Wrong results appearing
```typescript
// Debug:
1. Verify correct search function is being called
2. Check filter logic in search function
3. Verify data format matches expected structure

// Solution:
// In pageSearchService.ts, add debugging:
export async function searchQuotations(searchTerm, quotations, fetchMethod) {
  console.log('Searching quotations:', { searchTerm, count: quotations.length });
  const results = quotations.filter(q => {
    console.log('Checking:', q.quotationNumber, 'matches?', q.quotationNumber?.includes(searchTerm));
    return q.quotationNumber?.includes(searchTerm);
  });
  console.log('Results:', results);
  return results.map(...);
}
```

**Issue**: Performance degradation
```typescript
// Debug:
1. Check how many items are in data arrays
2. Verify debounce is working (300ms)
3. Check for unnecessary re-renders

// Solution:
// Increase debounce time if needed:
const timer = setTimeout(performSearch, 500); // 500ms instead of 300ms

// Or limit search to first 100 items:
const results = quotations.slice(0, 100).filter(q => ...);
```

---

## Quick Checklist for Implementation

**Phase 1: Setup**
- [ ] Create `src/services/pageSearchService.ts`
- [ ] Create `src/hooks/useContextAwareSearch.ts`
- [ ] Add `SearchResult` type to `src/types/index.ts`
- [ ] Import new services/hooks in TopBar.tsx

**Phase 2: Integration**
- [ ] Replace old `searchResults` logic in TopBar
- [ ] Add `contextAwareResults` state
- [ ] Add `isSearchLoading` state
- [ ] Update search rendering JSX
- [ ] Add `handleResultClick` function

**Phase 3: Testing**
- [ ] Test on each page type (Quotations, Orders, Sales, Transport, etc.)
- [ ] Test search debouncing (type fast, verify waits)
- [ ] Test navigation (click result, verify page)
- [ ] Test with empty search term
- [ ] Test with no matching results

**Phase 4: Polish**
- [ ] Test on mobile devices
- [ ] Test with RTL (Arabic) if needed
- [ ] Test keyboard navigation (if implementing)
- [ ] Add error boundaries
- [ ] Performance check

---

## Deployment Notes

1. **Backward Compatibility**: This change only affects TopBar search; existing page-level searches remain unchanged
2. **No Breaking Changes**: AppContext and other components are unchanged
3. **Gradual Rollout**: Can be tested on one page type at a time
4. **Rollback Plan**: If issues occur, simply revert TopBar.tsx to use old `searchResults` logic

