# Context-Aware Search Architecture & Data Flow

## High-Level Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        TopBar.tsx                            │
│  ┌──────────────────────────────────────────────────────────┤
│  │  Global Search Component                                 │
│  │  ├─ searchTerm state                                     │
│  │  ├─ showSearchResults state                              │
│  │  └─ isSearchExpanded state                               │
│  └──────────────────────────────────────────────────────────┘
│                          ↓
│  ┌──────────────────────────────────────────────────────────┤
│  │  Context-Aware Search Handler                            │
│  │  ├─ Check: activeTab (from AppContext)                   │
│  │  ├─ Route to page-specific search service                │
│  │  └─ Return categorized results                           │
│  └──────────────────────────────────────────────────────────┘
│                          ↓
│  ┌──────────────────────────────────────────────────────────┤
│  │  Custom Hook: useContextAwareSearch()                    │
│  │  ├─ getPageSpecificResults(searchTerm)                   │
│  │  └─ Routes based on activeTab                            │
│  └──────────────────────────────────────────────────────────┘
│                          ↓
│  ┌──────────────────────────────────────────────────────────┤
│  │  Search Service Layer: pageSearchService.ts              │
│  │                                                           │
│  │  ┌──────────────────┐  ┌──────────────────┐              │
│  │  │ searchQuotations │  │  searchOrders    │              │
│  │  │ (local + server) │  │ (local + server) │              │
│  │  └──────────────────┘  └──────────────────┘              │
│  │                                                           │
│  │  ┌──────────────────┐  ┌──────────────────┐              │
│  │  │ searchTransport  │  │ searchInventory  │              │
│  │  │   (local)        │  │   (local)        │              │
│  │  └──────────────────┘  └──────────────────┘              │
│  │                                                           │
│  │  ┌──────────────────┐  ┌──────────────────┐              │
│  │  │  searchClients   │  │ searchEmployees  │              │
│  │  │   (local)        │  │   (local)        │              │
│  │  └──────────────────┘  └──────────────────┘              │
│  │                                                           │
│  └──────────────────────────────────────────────────────────┘
│                          ↓
│  ┌──────────────────────────────────────────────────────────┤
│  │  AppContext Data Sources                                 │
│  │  ├─ quotations (array)                                   │
│  │  ├─ operationOrders (array)                              │
│  │  ├─ products (array)                                     │
│  │  ├─ clients (array)                                      │
│  │  ├─ employees (array)                                    │
│  │  ├─ fetchQuotationsPaginated (function)                  │
│  │  └─ fetchOperationOrdersPaginated (function)             │
│  └──────────────────────────────────────────────────────────┘
│                          ↓
│  ┌──────────────────────────────────────────────────────────┤
│  │  Results Rendering                                       │
│  │  ├─ Group by type (quotation, order, vehicle, etc.)      │
│  │  ├─ Show max 5 results per type                          │
│  │  └─ Display with icons, title, and subtitle             │
│  └──────────────────────────────────────────────────────────┘
│                          ↓
│  ┌──────────────────────────────────────────────────────────┤
│  │  User Interaction                                        │
│  │  ├─ Click Result → Navigate to page                      │
│  │  ├─ Select Result → Highlight item in page               │
│  │  └─ Navigate → Close search panel                        │
│  └──────────────────────────────────────────────────────────┘
└─────────────────────────────────────────────────────────────┘
```

---

## Data Flow: Search from Input to Results

```
User Types in Search Box
        ↓
    [300ms debounce]
        ↓
   getPageSpecificResults(searchTerm)
        ↓
   ┌─────────────────────────┐
   │ Check activeTab Value   │
   └─────────────────────────┘
        ↓
    ┌───────────────────────────────────────────────────┐
    │ Route to Appropriate Search Function              │
    └───────────────────────────────────────────────────┘
        ↓
    ┌─────────────────────────────────────────────────────────────┐
    │ activeTab = 'quotations'   →  searchQuotations()            │
    │ activeTab = 'orders'       →  searchOrders()                │
    │ activeTab = 'sales'        →  searchOrders() + searchQuotations()
    │ activeTab = 'transport'    →  searchTransport()             │
    │ activeTab = 'inventory'    →  searchInventory()             │
    │ activeTab = 'clients'      →  searchClients()               │
    │ activeTab = 'employees'    →  searchEmployees()             │
    └─────────────────────────────────────────────────────────────┘
        ↓
   ┌─────────────────────────┐
   │ Search Function Logic   │
   │ (Filter/Query Data)     │
   └─────────────────────────┘
        ↓
   ┌──────────────────────────────────────────┐
   │ Local Array Search                       │
   │ Array.filter(item => matches(searchTerm))│
   │                     ↓                      │
   │ Server Pagination Search                │
   │ fetchXxxPaginated(term, filters)         │
   └──────────────────────────────────────────┘
        ↓
   ┌──────────────────────────┐
   │ Transform to SearchResult │
   │ {                        │
   │   type,                  │
   │   id,                    │
   │   title,                 │
   │   subtitle,              │
   │   metadata               │
   │ }                        │
   └──────────────────────────┘
        ↓
   ┌──────────────────────────┐
   │ Group Results by Type    │
   │ {                        │
   │   'quotation': [...],    │
   │   'order': [...],        │
   │   'vehicle': [...]       │
   │ }                        │
   └──────────────────────────┘
        ↓
   ┌──────────────────────────┐
   │ Render Results Panel     │
   │ - Show each group        │
   │ - Display up to 5 items  │
   │ - Add icons & formatting │
   └──────────────────────────┘
        ↓
    [User clicks result]
        ↓
   handleResultClick(result)
        ↓
   ┌───────────────────────────────────────────┐
   │ Route to Appropriate Page                 │
   │ setActiveTab(result.type.getPageTab())    │
   └───────────────────────────────────────────┘
        ↓
   [Page loads with context preserved]
```

---

## Page-Specific Search Capabilities

### 1. Quotations Page Search
```
Active Tab: 'quotations'
          ↓
   searchQuotations()
          ↓
   Filter from: quotations array
          ↓
   Search Fields:
   ├─ quotationNumber (Q-0001, Q-0002, etc.)
   ├─ clientName
   └─ representative
          ↓
   Results Format:
   ├─ type: 'quotation'
   ├─ id: quotation.id
   ├─ title: 'Q-0001'
   ├─ subtitle: 'Client Name • Status'
   └─ metadata: { status, amount, date }
          ↓
   Max Results: 5 per type
```

### 2. Orders Page Search
```
Active Tab: 'orders'
          ↓
   searchOrders()
          ↓
   Filter from: operationOrders array
          ↓
   Search Fields:
   ├─ orderId
   ├─ clientName
   ├─ orderNumber
   └─ status
          ↓
   Results Format:
   ├─ type: 'order'
   ├─ id: order.id
   ├─ title: '#ORDER-001'
   ├─ subtitle: 'Client Name • In Progress'
   └─ metadata: { status, priority, section }
          ↓
   Max Results: 5 per type
```

### 3. Sales Page Search
```
Active Tab: 'sales'
          ↓
   Combined Search:
   ├─ searchOrders() → Returns order results
   └─ searchQuotations() → Returns quotation results
          ↓
   Search Fields:
   ├─ Orders: orderId, clientName, status
   └─ Quotations: quotationNumber, clientName, representative
          ↓
   Results Format:
   ├─ type: 'order' or 'quotation'
   └─ Maintains all fields from respective searches
          ↓
   Max Results: 5 per type (up to 10 total)
```

### 4. Transport Page Search
```
Active Tab: 'transport'
          ↓
   searchTransport()
          ↓
   Filter from: vehicles array (from Transport.tsx)
          ↓
   Search Fields:
   ├─ plate (ب 1234 ص)
   ├─ internalId (TR-001)
   ├─ brand (هيونداي, تويوتا)
   ├─ model (هايلكس, دينا)
   └─ category
          ↓
   Results Format:
   ├─ type: 'vehicle'
   ├─ id: vehicle.internalId
   ├─ title: 'Brand Model'
   ├─ subtitle: 'Plate • Status'
   └─ metadata: { status, km, lastMaintenance }
          ↓
   Max Results: 5 per type
```

### 5. Inventory Page Search
```
Active Tab: 'inventory'
          ↓
   searchInventory()
          ↓
   Filter from: products array
          ↓
   Search Fields:
   ├─ name
   ├─ sku/code
   └─ category
          ↓
   Results Format:
   ├─ type: 'product'
   ├─ id: product.id
   ├─ title: 'Product Name'
   ├─ subtitle: 'SKU • Category'
   └─ metadata: { price, quantity, category }
          ↓
   Max Results: 5 per type
```

### 6. Clients Page Search
```
Active Tab: 'clients'
          ↓
   searchClients()
          ↓
   Filter from: clients array
          ↓
   Search Fields:
   ├─ name
   ├─ contactPerson
   └─ phone/email
          ↓
   Results Format:
   ├─ type: 'client'
   ├─ id: client.id
   ├─ title: 'Client Name'
   ├─ subtitle: 'Contact • Location'
   └─ metadata: { contactPerson, email, phone }
          ↓
   Max Results: 5 per type
```

### 7. Employees Page Search
```
Active Tab: 'employees'
          ↓
   searchEmployees()
          ↓
   Filter from: employees array
          ↓
   Search Fields:
   ├─ name
   ├─ employeeId
   ├─ section
   └─ position
          ↓
   Results Format:
   ├─ type: 'employee'
   ├─ id: employee.id
   ├─ title: 'Employee Name'
   ├─ subtitle: 'Section • Position'
   └─ metadata: { section, position, status }
          ↓
   Max Results: 5 per type
```

---

## Search vs. No Search Comparison

### Current Global Search (TopBar)
```
┌──────────────────────────────┐
│  Always Shows:               │
├──────────────────────────────┤
│  • Products (max 3)          │
│  • Clients (max 3)           │
│  • Orders (max 3)            │
│                              │
│  REGARDLESS OF:              │
│  • Which page user is on     │
│  • What data is available    │
│  • What user is focused on   │
└──────────────────────────────┘
```

### New Context-Aware Search
```
┌──────────────────────────────┐
│  If on Quotations Page:      │
│  ├─ Show: Quotations         │
│  └─ Search: quotation data   │
├──────────────────────────────┤
│  If on Orders Page:          │
│  ├─ Show: Orders             │
│  └─ Search: order data       │
├──────────────────────────────┤
│  If on Transport Page:       │
│  ├─ Show: Vehicles           │
│  └─ Search: vehicle data     │
├──────────────────────────────┤
│  If on Inventory Page:       │
│  ├─ Show: Products           │
│  └─ Search: product data     │
├──────────────────────────────┤
│  And so on for each page...  │
│                              │
│  ALWAYS CONTEXT-AWARE        │
└──────────────────────────────┘
```

---

## Implementation Complexity Map

```
┌─────────────────────────────────────────────────────┐
│  Feature Complexity vs. Implementation Time         │
│                                                     │
│  Legend:                                            │
│  ★☆☆☆☆ = Very Easy (< 2 hours)                    │
│  ★★☆☆☆ = Easy (2-4 hours)                         │
│  ★★★☆☆ = Medium (4-8 hours)                       │
│  ★★★★☆ = Hard (8-16 hours)                        │
│  ★★★★★ = Very Hard (> 16 hours)                   │
│                                                     │
│  Core Implementation:                               │
│  ├─ Create pageSearchService.ts      [★★☆☆☆]      │
│  ├─ Create useContextAwareSearch     [★★☆☆☆]      │
│  ├─ Update TopBar search logic       [★★★☆☆]      │
│  └─ Implement search functions       [★★★☆☆]      │
│                                                     │
│  Enhancements:                                      │
│  ├─ Keyboard navigation               [★★★☆☆]      │
│  ├─ Result highlighting               [★☆☆☆☆]      │
│  ├─ Search debouncing                 [★☆☆☆☆]      │
│  ├─ Recent searches                   [★★☆☆☆]      │
│  └─ Search analytics                  [★★★☆☆]      │
│                                                     │
│  Future Features:                                   │
│  ├─ Full-text search                  [★★★★☆]      │
│  ├─ AI suggestions                    [★★★★★]      │
│  └─ Cross-page search                 [★★★☆☆]      │
│                                                     │
└─────────────────────────────────────────────────────┘
```

---

## File Structure After Implementation

```
src/
├── services/
│   ├── pageSearchService.ts          [NEW - 300-400 lines]
│   │   ├─ searchQuotations()
│   │   ├─ searchOrders()
│   │   ├─ searchSales()
│   │   ├─ searchTransport()
│   │   ├─ searchInventory()
│   │   ├─ searchClients()
│   │   ├─ searchEmployees()
│   │   └─ SearchResult types
│   │
│   └── [existing services...]
│
├── hooks/
│   ├── useContextAwareSearch.ts      [NEW - 100-150 lines]
│   │   └─ getPageSpecificResults()
│   │
│   └── [existing hooks...]
│
├── components/
│   ├── TopBar.tsx                    [MODIFIED - 50-100 lines]
│   │   ├─ Import useContextAwareSearch
│   │   ├─ Update searchResults logic
│   │   └─ Update results rendering
│   │
│   └── [existing components...]
│
├── types/
│   ├── index.ts                      [MODIFIED - Add SearchResult type]
│   │
│   └── [existing types...]
│
└── AppContext.tsx                    [MINIMAL CHANGES - If any]
```

---

## Key Metrics & Performance

### Search Performance Targets
```
Metric                 Current   Target
────────────────────────────────────────
Search Latency         ~100ms    ~300-500ms (with debounce)
Results Count          3-9       5-15 (depends on page)
UI Responsiveness      Real-time Real-time (async search)
Memory Per Search      ~1MB      ~2-3MB
Cache Hit Rate         0%        ~40-60%
Mobile Performance     Good      Good (optimized)
```

### Data Volume Considerations
```
Typical Data Sizes:
├─ quotations:        100-500
├─ operationOrders:   500-2000
├─ products:          50-200
├─ clients:           50-500
├─ employees:         20-100
└─ vehicles:          10-50
```

With these data volumes:
- Local search: < 50ms
- Server search (paginated): 300-800ms depending on filters
- Total UI latency: 300-500ms (acceptable with debounce)

---

## Testing Scenarios

### Scenario 1: Quotations Search
```
1. Navigate to Quotations page
2. Click search icon in TopBar
3. Type "Q-00"
4. Verify only quotations appear (not orders or products)
5. Verify results show quotation number, client, and status
6. Click result → Navigate to Quotations and show result
7. Verify navigation maintains page context
```

### Scenario 2: Orders Search
```
1. Navigate to Orders page
2. Click search icon
3. Type client name
4. Verify only orders appear
5. Results show order ID, client, and status
6. Click result → Scroll to order in Orders page
```

### Scenario 3: Transport Search
```
1. Navigate to Transport page
2. Click search icon
3. Type vehicle plate or ID
4. Verify only vehicles appear
5. Results show brand, model, plate, and status
6. Click result → Highlight vehicle in Transport page
```

### Scenario 4: Cross-Page Navigation
```
1. On Orders page, search for term
2. Navigate to Quotations
3. Search same term
4. Verify different results (quotations vs orders)
5. Verify context-awareness works correctly
```

---

## Success Criteria

The implementation is successful when:

✅ Search results are page-specific based on activeTab
✅ Each page shows only relevant data types
✅ Search latency is < 500ms (including debounce)
✅ Results include appropriate metadata (title, subtitle)
✅ Clicking result navigates to correct page
✅ No performance degradation on existing features
✅ Mobile search works smoothly
✅ Keyboard navigation works (if implemented)
✅ Search results are cached appropriately
✅ Error handling is robust (no console errors)

---

## Quick Reference: ActiveTab to Search Function Mapping

```javascript
const TAB_SEARCH_MAP = {
  'quotations': searchQuotations,
  'orders': searchOrders,
  'sales': (term, data, fetch) => Promise.all([
    searchOrders(term, data.operationOrders, fetch),
    searchQuotations(term, data.quotations, fetch)
  ]),
  'transport': searchTransport,
  'inventory': searchInventory,
  'clients': searchClients,
  'employees': searchEmployees,
  'default': () => []
};
```

Use this mapping in the hook to route search requests correctly.

