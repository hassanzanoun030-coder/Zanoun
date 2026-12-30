import { reportingService } from '../services/reportingService';

const test = async () => {
  const isAr = false;
  const companyName = 'Zanoun Test Co.';
  const fileName = `Test_Machine_Export_${new Date().toISOString().split('T')[0]}.xlsx`;
  const sheetName = 'Machine Status';

  const data = [
    {
      'Machine Image': '',
      'Machine Name': 'Demo Press A1',
      'Section': 'Assembly',
      'Status': isAr ? 'تعمل' : 'Working',
      'Total Work Hours': '120.50',
      'Technical Specs': 'Power: 5kW\nVoltage: 220V\nWeight: 120kg',
      'Common Usages': 'Spare parts: Available\nDaily use: Yes'
    },
    {
      'Machine Image': '',
      'Machine Name': 'Cutting Unit B2',
      'Section': 'Cutting',
      'Status': isAr ? 'صيانة' : 'Maintenance',
      'Total Work Hours': '45.00',
      'Technical Specs': 'Power: 3kW\nSpeed: 300rpm',
      'Common Usages': 'Sample cutting\nLow volume runs'
    }
  ];

  try {
    // empty colWidths to let reportingService auto-calculate
    await reportingService.exportGenericToExcel(data, sheetName, fileName, companyName, [], isAr, 'tester', ['Machine Image']);
    console.log('Excel export completed:', fileName);
  } catch (err) {
    console.error('Export failed', err);
  }
};

test();
