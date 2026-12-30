const ExcelJS = require('exceljs');
const path = require('path');

(async () => {
  try {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Machine Status');

    const headers = ['Machine Image','Machine Name','Section','Status','Total Work Hours','Technical Specs','Common Usages'];
    ws.addRow(headers);

    const rows = [
      ['','Demo Press A1','Assembly','Working','120.50','Power: 5kW\nVoltage: 220V','Spare parts: Available\nDaily use: Yes'],
      ['','Cutting Unit B2','Cutting','Maintenance','45.00','Power: 3kW\nSpeed: 300rpm','Sample cutting\nLow volume runs']
    ];

    rows.forEach(r => ws.addRow(r));

    // Auto width
    ws.columns.forEach((col) => {
      let max = 10;
      col.eachCell({ includeEmpty: true }, (cell) => {
        const v = cell.value ? cell.value.toString() : '';
        max = Math.max(max, Math.min(40, v.length + 2));
      });
      col.width = max;
    });

    const out = path.join(__dirname, `Test_Machine_Export_Simple_${new Date().toISOString().split('T')[0]}.xlsx`);
    console.log('Writing file to', out);
    await wb.xlsx.writeFile(out);
    console.log('Wrote excel to', out);
  } catch (err) {
    console.error('Error generating excel', err);
    process.exit(1);
  }
})();
