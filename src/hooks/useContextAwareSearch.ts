import { useCallback } from 'react';
import { useApp, useAppData } from '../AppContext';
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
  const { activeTab, fetchQuotationsPaginated, fetchOperationOrdersPaginated } = useApp();
  const { quotations, operationOrders, products, clients, employees } = useAppData();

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

          case 'costs':
            // Costs page might search cost sheets and related items
            return [];

          case 'purchasing':
            // Purchasing page search
            return [];

          case 'purchases':
            // Purchases page search
            return [];

          case 'pos':
            // POS search for products
            return await searchInventory(searchTerm, products);

          case 'finished-products':
            // Finished products search
            return await searchInventory(searchTerm, products);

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
