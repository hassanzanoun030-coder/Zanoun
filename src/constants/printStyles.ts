export const DEFAULT_PRINT_STYLES = `
  @page {
    size: A4 portrait;
    margin: 0 !important;
  }
  @media print {
    body { margin: 0 !important; padding: 0 !important; background: white; }
    .a4-container { 
      background: none !important; 
      padding: 0 !important; 
      margin: 0 !important;
      display: block !important; 
      overflow: visible !important;
      width: 100% !important;
    }
    .a4-page:not(.custom-template-page) { 
      width: 210mm !important; 
      height: 297mm !important; 
      padding: 0 !important; 
      margin: 0 !important; 
      box-shadow: none !important; 
      page-break-after: always;
      display: block !important;
    }
    .no-print { display: none !important; }
  }
`;
