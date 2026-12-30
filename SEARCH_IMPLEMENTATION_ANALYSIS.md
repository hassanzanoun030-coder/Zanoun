# Context-Aware Page-Specific Search Implementation Plan

## Executive Summary

This document provides a comprehensive analysis of the current search implementation across the application and a clear implementation strategy for enabling page-specific, context-aware search. The quick search icon in TopBar.tsx will become page-context-aware, searching only data relevant to the currently active page.

---

## Part 1: Current Implementation Analysis

### 1.1 Global Search in TopBar.tsx

#### Search Data Structures
```typescript
// State Management
const [searchTerm, setSearchTerm] = useState('');
const [showSearchResults, setShowSearchResults] = useState(false);
const [isSearchExpanded, setIsSearchExpanded] = useState(false);
const [isListening, setIsListening] = useState(false);

// Search Results Computation (line ~700)
const searchResults = useMemo(() => {
  if (!searchTerm.trim()) return { products: [], clients: [], orders: [] };
  
  const term = searchTerm.toLowerCase();
  
  return {
    products: products.filter(p => p.name.toLowerCase().includes(term)).slice(0, 3),
    clients: uniqueByKey(clients.filter(c => c.name.toLowerCase().includes(term)), c => c.name).slice(0, 3),
    orders: operationOrders.filter(o => o.id.includes(term) || o.clientName.toLowerCase().includes(term)).slice(0, 3)
  };
}, [searchTerm, products, clients, operationOrders]);
```

#### Search Result Rendering
- **Location**: TopBar lines ~1500+
- **Categories Shown**:
  - **Products**: Max 3 results, navigates to `inventory` tab
  - **Clients**: Max 3 unique results, navigates to `clients` tab
  - **Orders**: Max 3 results, navigates to `orders` tab
- **Navigation Flow**: Clicking result → `navigateTo(tab)` → `setActiveTab(tab)` → closes search

#### Current Limitations
- ❌ Searches same data regardless of active page
- ❌ Limited to products, clients, orders (no quotations, transport, etc.)
- ❌ No context awareness - always shows mixed results
- ❌ Results don't reflect page-specific filters
- ❌ Can't search within page-specific data types

### 1.2 Page-Specific Search Implementations

#### Quotations.tsx Search
**Location**: pages/Quotations.tsx, lines ~130-170

**Implementation Type**: Local + Server Pagination
```typescript
const [searchTerm, setSearchTerm] = useState('');
const [isSearchExpanded, setIsSearchExpanded] = useState(false);

// Filters applied
const filters = {
  searchTerm,
  statusFilter,      // pending, in_factory, produced, expired, etc.
  repFilter,         // representative filter
  dateRange,         // custom date range
  sortBy,            // date, total, number
  sortOrder          // asc, desc
};

const result = await fetchQuotationsPaginated(currentPage, 20, filters);
```

**Data Searched**: Quotation numbers, client names, representative names
**Result Count**: 20 per page (paginated)
**Available Filters**: Status, Representative, Date Range, Sort options

#### Orders.tsx Search
**Location**: pages/Orders.tsx, lines ~1-100

**Implementation Type**: Server Pagination with complex filters
```typescript
// Uses shared global filters from AppContext
fetchOperationOrdersPaginated(currentPage, limit, {
  repFilter: selectedRep,
  searchTerm,
  dateRange,
  statusFilter,
  sortBy,
  sortOrder
})
```

**Data Searched**: Order ID, client name, status
**Filters**: Status, Date Range, Client, Rep, Section, Sort options
**Page Size**: Varies (10 for rep orders, 20 for main list)

#### Sales.tsx Search
**Location**: pages/Sales.tsx, lines ~50-100

**Implementation Type**: Tab-based with pagination
- **Monitoring Tab**: Lists all orders with search
- **Internal Tab**: Division/section specific orders
- **Dashboard Tab**: Analytics and summaries

**Data Available**: Orders, quotations, sales reps, employees, attendance
**Search Scope**: Uses same `fetchOperationOrdersPaginated()` as Orders

#### Transport.tsx Search
**Location**: pages/Transport.tsx, lines ~50-100

**Implementation Type**: Local state, minimal integration
```typescript
const [searchTerm, setSearchTerm] = useState('');

// Used for filtering vehicles display (UI-only, no backend)
// Data: vehicles array (hardcoded mock with 2 entries)
```

**Data Available**: 
- `vehicles`: plate, internalId, brand, model, year, color, chassis, engine, category, status, km, trips, maintenance info, lastDriver
- Fleet summary stats
- Status breakdown
- Today's tasks
- Alerts

**Current Limitation**: Search is just a UI input, not actually filtering anything in the provided code

### 1.3 Data Available by Page

| Page | Main Data | Related Data | Searchable Fields |
|------|-----------|--------------|-------------------|
| **Quotations** | `quotations` | operationOrders, purchaseRequests, products, salesReps, clients | quotationNumber, clientName, representative |
| **Orders** | `operationOrders` | sections, employees, attendance, purchaseRequests, costSheets, salesReps | orderId, clientName, status |
| **Sales** | `operationOrders`, `quotations` | salesReps, employees, sections, attendance | orderId, quotationNumber, repName, clientName |
| **Transport** | `vehicles` (mock) | fleetStatus, tasks, alerts | plate, internalId, brand, model, category |
| **Inventory** | `products` | clients, materialPrices | productName, productCode |
| **Clients** | `clients` | contact info, related orders | clientName, contactPerson |
| **Employees** | `employees` | attendance, sections | employeeName, employeeId |

---

## Part 2: Implementation Strategy

### 2.1 Recommended Architecture

```
TopBar.tsx
    ↓
[Context-Aware Search Handler]
    ├─ Check activeTab (from AppContext)
    ├─ Route to page-specific search logic
    ├─ Return page-specific results
    └─ Render categorized results

Page-Specific Search Logic (New)
    ├─ Quotations Search Service
    ├─ Orders Search Service
    ├─ Sales Search Service
    ├─ Transport Search Service
    ├─ Inventory Search Service
    ├─ Clients Search Service
    └─ Employees Search Service
```

### 2.2 Implementation Approach

#### Option A: Server-Side Search Service (RECOMMENDED)
**Pros**: 
- Consistent with existing pattern (Orders, Quotations already use `fetchXxxPaginated`)
- Supports complex filtering
- Scalable to large datasets
- Reuses existing backend infrastructure

**Cons**:
- Requires backend implementation for each page type
- Slightly higher latency
- Network dependent

#### Option B: Client-Side Search Hook
**Pros**:
- Faster results
- Works offline
- Simpler to implement
- No backend changes

**Cons**:
- Limited to currently loaded data
- Performance issues with large datasets
- Must manage data in state

### 2.3 Recommended Hybrid Approach

1. **For paginated data** (Quotations, Orders, Sales): Use server-side search (existing pattern)
2. **For in-memory data** (Transport vehicles, current session): Use client-side search
3. **For combined results**: Fetch page-context data from AppContext + optional server search

---

## Part 3: Detailed Implementation Plan

### Phase 1: Create Search Service Layer

Create new file: `src/services/pageSearchService.ts`

```typescript
// Page-Specific Search Service
import { Quotation, OperationOrder, Employee, Product, Client, Vehicle } from '../types';

export interface SearchResult {
  type: 'quotation' | 'order' | 'employee' | 'product' | 'client' | 'vehicle' | 'transport';
  id: string;
  title: string;
  subtitle?: string;
  metadata?: Record<string, any>;
}

export interface PageSearchRequest {
  page: string;  // activeTab value
  searchTerm: string;
  filters?: Record<string, any>;
}

export interface PageSearchResponse {
  results: SearchResult[];
  total: number;
  page: string;
}

// Export functions for each page type
export async function searchQuotations(
  searchTerm: string, 
  quotations: Quotation[], 
  fetchMethod: Function
): Promise<SearchResult[]> {
  // Implementation: Use fetchQuotationsPaginated or filter local array
}

export async function searchOrders(
  searchTerm: string,
  operationOrders: OperationOrder[],
  fetchMethod: Function
): Promise<SearchResult[]> {
  // Implementation: Use fetchOperationOrdersPaginated or filter local array
}

export async function searchTransport(
  searchTerm: string,
  vehicles: any[]
): Promise<SearchResult[]> {
  // Implementation: Filter vehicles locally
}

export async function searchInventory(
  searchTerm: string,
  products: Product[]
): Promise<SearchResult[]> {
  // Implementation: Filter products locally
}

export async function searchClients(
  searchTerm: string,
  clients: Client[]
): Promise<SearchResult[]> {
  // Implementation: Filter clients locally
}

export async function searchEmployees(
  searchTerm: string,
  employees: Employee[]
): Promise<SearchResult[]> {
  // Implementation: Filter employees locally
}
```

### Phase 2: Create Custom Hook for Context-Aware Search

Create new file: `src/hooks/useContextAwareSearch.ts`

```typescript
import { useCallback, useMemo } from 'react';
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

export const useContextAwareSearch = () => {
  const {
    activeTab,
    quotations,
    operationOrders,
    products,
    clients,
    employees,
    // Add getters for transport vehicles when available
    fetchQuotationsPaginated,
    fetchOperationOrdersPaginated,
  } = useApp();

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
            // Sales can search both orders and quotations
            const [orderResults, quotationResults] = await Promise.all([
              searchOrders(searchTerm, operationOrders, fetchOperationOrdersPaginated),
              searchQuotations(searchTerm, quotations, fetchQuotationsPaginated)
            ]);
            return [...orderResults, ...quotationResults];
          
          case 'transport':
            return await searchTransport(searchTerm, []);  // Pass vehicles when available
          
          case 'inventory':
            return await searchInventory(searchTerm, products);
          
          case 'clients':
            return await searchClients(searchTerm, clients);
          
          case 'employees':
            return await searchEmployees(searchTerm, employees);
          
          default:
            // Fallback to global search
            return [];
        }
      } catch (error) {
        console.error('Search error:', error);
        return [];
      }
    },
    [activeTab, quotations, operationOrders, products, clients, employees, fetchQuotationsPaginated, fetchOperationOrdersPaginated]
  );

  return { getPageSpecificResults };
};
```

### Phase 3: Update TopBar.tsx Search Component

**Location**: components/TopBar.tsx, lines ~1500+

Replace the current `searchResults` logic with:

```typescript
// Old code (REMOVE)
const searchResults = useMemo(() => {
  if (!searchTerm.trim()) return { products: [], clients: [], orders: [] };
  const term = searchTerm.toLowerCase();
  return {
    products: products.filter(p => p.name.toLowerCase().includes(term)).slice(0, 3),
    clients: uniqueByKey(clients.filter(c => c.name.toLowerCase().includes(term)), c => c.name).slice(0, 3),
    orders: operationOrders.filter(o => o.id.includes(term) || o.clientName.toLowerCase().includes(term)).slice(0, 3)
  };
}, [searchTerm, products, clients, operationOrders]);

// New code (ADD)
const { getPageSpecificResults } = useContextAwareSearch();

const [contextAwareResults, setContextAwareResults] = useState<SearchResult[]>([]);
const [isSearchLoading, setIsSearchLoading] = useState(false);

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
    } finally {
      setIsSearchLoading(false);
    }
  };

  // Debounce search to avoid excessive calls
  const timer = setTimeout(performSearch, 300);
  return () => clearTimeout(timer);
}, [searchTerm, getPageSpecificResults]);

// Group results by type
const groupedResults = useMemo(() => {
  const grouped = contextAwareResults.reduce((acc, result) => {
    if (!acc[result.type]) acc[result.type] = [];
    acc[result.type].push(result);
    return acc;
  }, {} as Record<string, SearchResult[]>);
  return grouped;
}, [contextAwareResults]);
```

**Update Result Rendering** (lines ~1550+):

```typescript
{isSearchExpanded && showSearchResults && searchTerm.trim() && (
  <div className="absolute top-12 left-0 w-80 neu-flat bg-white/95 backdrop-blur-lg rounded-2xl p-4 shadow-2xl border border-white/40 overflow-hidden z-[9999]"
  >
    {isSearchLoading && (
      <div className="text-center py-4">
        <p className="text-xs text-gray-400">{t('searching')}...</p>
      </div>
    )}

    {!isSearchLoading && contextAwareResults.length === 0 && (
      <div className="text-center py-4 opacity-40 italic text-xs">
        {t('noResults')}
      </div>
    )}

    {!isSearchLoading && contextAwareResults.length > 0 && (
      <div className="space-y-4">
        {Object.entries(groupedResults).map(([type, results]) => (
          <div key={type}>
            <h4 className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1">
              {getResultTypeIcon(type)} {getResultTypeLabel(type)}
            </h4>
            <div className="space-y-1">
              {results.map(result => (
                <div
                  key={result.id}
                  onClick={() => handleResultClick(result)}
                  className="flex items-center justify-between p-2 hover:bg-blue-50 rounded-lg cursor-pointer group"
                >
                  <div className="flex flex-col flex-1">
                    <span className="text-xs font-bold text-gray-700">{result.title}</span>
                    {result.subtitle && (
                      <span className="text-[9px] text-gray-400">{result.subtitle}</span>
                    )}
                  </div>
                  <ArrowRight size={12} className="text-blue-400 opacity-0 group-hover:opacity-100" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
)}
```

### Phase 4: Implement Page-Specific Search Logic

#### For Quotations:
```typescript
export async function searchQuotations(
  searchTerm: string,
  quotations: Quotation[],
  fetchMethod: Function
): Promise<SearchResult[]> {
  const term = searchTerm.toLowerCase();
  
  return quotations
    .filter(q =>
      q.quotationNumber.toLowerCase().includes(term) ||
      q.clientName?.toLowerCase().includes(term) ||
      q.representative?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(q => ({
      type: 'quotation',
      id: q.id,
      title: `Q-${q.quotationNumber}`,
      subtitle: `${q.clientName} • ${q.status}`,
      metadata: { quotationId: q.id, status: q.status }
    }));
}
```

#### For Orders:
```typescript
export async function searchOrders(
  searchTerm: string,
  operationOrders: OperationOrder[],
  fetchMethod: Function
): Promise<SearchResult[]> {
  const term = searchTerm.toLowerCase();
  
  return operationOrders
    .filter(o =>
      o.id.toLowerCase().includes(term) ||
      o.clientName?.toLowerCase().includes(term) ||
      o.orderNumber?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(o => ({
      type: 'order',
      id: o.id,
      title: `#${o.id}`,
      subtitle: `${o.clientName} • ${o.status}`,
      metadata: { orderId: o.id, status: o.status }
    }));
}
```

#### For Transport:
```typescript
export async function searchTransport(
  searchTerm: string,
  vehicles: any[]
): Promise<SearchResult[]> {
  const term = searchTerm.toLowerCase();
  
  return vehicles
    .filter(v =>
      v.plate?.toLowerCase().includes(term) ||
      v.internalId?.toLowerCase().includes(term) ||
      v.brand?.toLowerCase().includes(term) ||
      v.model?.toLowerCase().includes(term)
    )
    .slice(0, 5)
    .map(v => ({
      type: 'vehicle',
      id: v.internalId,
      title: `${v.brand} ${v.model}`,
      subtitle: `${v.plate} • ${v.status}`,
      metadata: { vehicleId: v.internalId, status: v.status }
    }));
}
```

---

## Part 4: Result Handling Strategy

### Navigation After Search Result Selection

```typescript
const handleResultClick = (result: SearchResult) => {
  setShowSearchResults(false);
  setSearchTerm('');

  switch (result.type) {
    case 'quotation':
      setActiveTab('quotations');
      // Optional: Scroll to or highlight specific quotation
      break;
    
    case 'order':
      setActiveTab('orders');
      // Optional: Filter orders or highlight specific order
      break;
    
    case 'vehicle':
      setActiveTab('transport');
      // Optional: Scroll to vehicle in list
      break;
    
    case 'product':
      setActiveTab('inventory');
      break;
    
    case 'client':
      setActiveTab('clients');
      break;
    
    case 'employee':
      setActiveTab('employees');
      break;
    
    default:
      break;
  }

  soundService.playActive();
};
```

---

## Part 5: Implementation Timeline & Checklist

### Week 1: Foundation
- [ ] Create `src/services/pageSearchService.ts`
- [ ] Create `src/hooks/useContextAwareSearch.ts`
- [ ] Add SearchResult and related types to `src/types/`
- [ ] Test service functions in isolation

### Week 2: TopBar Integration
- [ ] Update TopBar.tsx search state management
- [ ] Integrate useContextAwareSearch hook
- [ ] Update search result rendering UI
- [ ] Add result type icons and labels
- [ ] Test with each page type

### Week 3: Page-Specific Implementations
- [ ] Implement quotations search
- [ ] Implement orders search
- [ ] Implement sales search (combined)
- [ ] Implement transport search
- [ ] Test each page's search functionality

### Week 4: Enhancement & Polish
- [ ] Add debouncing/throttling for performance
- [ ] Implement result highlights/focus
- [ ] Add keyboard navigation (arrow keys, enter)
- [ ] Performance optimization
- [ ] User testing and bug fixes

---

## Part 6: Key Features to Add

### 1. Keyboard Navigation
```typescript
const handleSearchKeyDown = (e: React.KeyboardEvent) => {
  if (e.key === 'ArrowDown') {
    // Move focus to next result
  } else if (e.key === 'ArrowUp') {
    // Move focus to previous result
  } else if (e.key === 'Enter') {
    // Select focused result
  } else if (e.key === 'Escape') {
    setIsSearchExpanded(false);
  }
};
```

### 2. Search Highlighting
- Highlight matching text in results
- Show match context (surrounding text)

### 3. Recent Searches
```typescript
const [recentSearches, setRecentSearches] = useState<string[]>([]);

const addRecentSearch = (term: string) => {
  const updated = [term, ...recentSearches.filter(s => s !== term)].slice(0, 5);
  setRecentSearches(updated);
  localStorage.setItem('recentSearches', JSON.stringify(updated));
};
```

### 4. Search Analytics
- Track which pages users search most
- Track successful vs. unsuccessful searches
- Identify missing search features

---

## Part 7: Testing Strategy

### Unit Tests (pageSearchService.ts)
```typescript
describe('pageSearchService', () => {
  test('searchQuotations filters by quotation number', () => {
    // Test implementation
  });
  
  test('searchOrders filters by client name', () => {
    // Test implementation
  });
  
  test('searchTransport filters by vehicle plate', () => {
    // Test implementation
  });
});
```

### Integration Tests (TopBar.tsx)
```typescript
describe('TopBar Search', () => {
  test('displays quotations when on quotations page', () => {
    // Mock activeTab = 'quotations'
    // Type search term
    // Assert quotations are shown
  });
  
  test('displays orders when on orders page', () => {
    // Mock activeTab = 'orders'
    // Type search term
    // Assert orders are shown
  });
  
  test('navigates to correct page on result click', () => {
    // Click result
    // Assert activeTab changed
  });
});
```

---

## Part 8: Performance Considerations

### Optimization Strategies

1. **Debouncing**: Wait 300ms after user stops typing
2. **Lazy Loading**: Load only top results initially
3. **Caching**: Cache recent search results
4. **Pagination**: Use server-side pagination for large datasets
5. **Index**: Create database indexes on searchable fields

### Estimated Performance Impact
- Search latency: ~300-500ms (with debounce)
- UI responsiveness: Maintained (async search)
- Memory footprint: +5-10KB per page search service

---

## Part 9: Future Enhancements

1. **Advanced Filters**: Show filter options based on page context
2. **Saved Searches**: Let users save frequently used searches
3. **Search Shortcuts**: Keyboard shortcuts for quick access (e.g., Ctrl+K)
4. **Full-Text Search**: ElasticSearch integration for advanced searching
5. **Cross-Page Search**: Optional mode to search all pages simultaneously
6. **AI-Powered Search**: Natural language search suggestions

---

## Summary

The proposed implementation:
✅ Makes search context-aware based on active page
✅ Reuses existing backend infrastructure (fetchXxxPaginated)
✅ Maintains backward compatibility
✅ Improves search relevance and UX
✅ Follows current codebase patterns
✅ Scalable and maintainable

**Estimated Implementation Time**: 3-4 weeks for full implementation with testing and polish
**Complexity**: Medium (leverages existing patterns, no major architectural changes)
**Impact**: High (significantly improves user search experience)
