import React from 'react';
import { Document, Page, Text, View, Image, Font } from '@react-pdf/renderer';
import { OperationOrder, PurchaseRequest, CostSheet, Section, AppSettings, User } from '../../../types';
import { pdfStyles as styles } from '../../lib/PDFStyles';

interface CostReportPDFProps {
  order: OperationOrder;
  purchaseRequests: PurchaseRequest[];
  costSheet: CostSheet;
  sections: Section[];
  settings: AppSettings;
  isAr: boolean;
  materialCost: number;
  laborCost: number;
  adjustmentsCost: number;
  totalCost: number;
  sectionCostsMap: Record<string, { minutes: number; cost: number }>;
  user?: User;
}

export const CostReportPDF: React.FC<CostReportPDFProps> = ({
  order,
  purchaseRequests,
  costSheet,
  sections,
  settings,
  isAr,
  materialCost,
  laborCost,
  adjustmentsCost,
  totalCost,
  sectionCostsMap,
  user,
}) => {
  const reportTitle = isAr ? 'تقرير تكاليف أمر التشغيل' : 'Operation Order Cost Report';
  const reportDate = new Date().toLocaleDateString(isAr ? 'ar-EG' : 'en-US');
  const supplyRequestNumbers = purchaseRequests.map(pr => pr.id).join(', ') || 'N/A';

  const fontStyle = isAr ? styles.arabicPage : {};

  return (
    <Document>
      {/* Page 1: Summary & Material Costs */}
      <Page size="A4" style={[styles.page, fontStyle]}>
        <View style={[styles.header, isAr && { flexDirection: 'row-reverse' }]}>
          <View>
            <Text style={[styles.title, isAr && { textAlign: 'right' }]}>{reportTitle}</Text>
            <Text style={[styles.date, isAr && { textAlign: 'right' }]}>{reportDate}</Text>
          </View>
          <View style={[styles.companyInfo, isAr && styles.arabicCompanyInfo]}>
            {settings.logo && (
              <Image src={settings.logo} style={styles.logo} />
            )}
            <Text style={styles.companyName}>{settings.companyName || 'Zanoun zanoun systems'}</Text>
          </View>
        </View>

        <View style={[styles.summaryBox, isAr && { flexDirection: 'row-reverse' }]}>
          <View style={[styles.summaryColumn, isAr && { textAlign: 'right' }]}>
            <View style={[styles.summaryItem, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.summaryLabel}>{isAr ? 'عرض سعر رقم:' : 'Quotation No:'}</Text>
              <Text style={styles.summaryValue}>{order.quotationId || 'N/A'}</Text>
            </View>
            <View style={[styles.summaryItem, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.summaryLabel}>{isAr ? 'أمر تشغيل رقم:' : 'Order No:'}</Text>
              <Text style={styles.summaryValue}>{order.orderNumber || order.id}</Text>
            </View>
            <View style={[styles.summaryItem, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.summaryLabel}>{isAr ? 'طلب شراء خامات رقم:' : 'Raw Material Purchase Request No:'}</Text>
              <Text style={styles.summaryValue}>{supplyRequestNumbers}</Text>
            </View>
          </View>
          <View style={[styles.summaryColumn, { textAlign: isAr ? 'left' : 'right' }]}>
            <View style={[styles.summaryItem, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.summaryLabel}>{isAr ? 'اسم العميل:' : 'Client Name:'}</Text>
              <Text style={styles.summaryValue}>{order.clientName}</Text>
            </View>
            <View style={[styles.summaryItem, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.summaryLabel}>{isAr ? 'اسم المندوب:' : 'Sales Rep:'}</Text>
              <Text style={styles.summaryValue}>{order.representative}</Text>
            </View>
            <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e9e1de' }}>
              <Text style={[{ fontSize: 14, fontWeight: 'bold', color: '#5f1f30' }, isAr && { textAlign: 'left' }]}>
                {isAr ? 'إجمالي التكاليف:' : 'Total Costs:'} {totalCost.toFixed(2)} {settings.currency}
        {isAr ? 'إجمالي التكاليف:' : 'Total Costs:'} {totalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {settings.currency}
              </Text>
            </View>
          </View>
        </View>

        {purchaseRequests.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, isAr && { textAlign: 'right' }]}>{isAr ? 'تكاليف توريد الخامات' : 'Material Supply Costs'}</Text>
            <View style={styles.table}>
              <View style={[styles.tableHeader, isAr && { flexDirection: 'row-reverse' }]}>
                <View style={[styles.tableCell, { width: '40%' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'البند' : 'Item'}</Text></View>
                <View style={[styles.tableCell, { width: '20%', textAlign: 'center' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'الكمية' : 'Qty'}</Text></View>
                <View style={[styles.tableCell, { width: '20%', textAlign: 'center' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'الوحدة' : 'Unit'}</Text></View>
                <View style={[styles.tableCellLast, { width: '20%', textAlign: 'center' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'التكلفة' : 'Cost'}</Text></View>
              </View>
              {purchaseRequests.flatMap(pr => pr.items).map((item, idx) => (
                <View key={item.id || `item-${idx}`} style={[styles.tableRow, isAr && { flexDirection: 'row-reverse' }]}>
                  <View style={[styles.tableCell, { width: '40%', textAlign: isAr ? 'right' : 'left' }]}><Text>{item.itemName}</Text></View>
                  <View style={[styles.tableCell, { width: '20%', textAlign: 'center' }]}><Text>{item.quantity}</Text></View>
                  <View style={[styles.tableCell, { width: '20%', textAlign: 'center' }]}><Text>{item.unit || '-'}</Text></View>
                  <View style={[styles.tableCellLast, { width: '20%', textAlign: 'center' }]}>
                    <Text>{(item.totalCost || (item.quantity * (item.unitPrice || 0)) + (item.tax || 0)).toFixed(2)}</Text>
                  </View>
                </View>
              ))}
              <View style={[styles.tableRow, { backgroundColor: '#f4f1ec' }, isAr && { flexDirection: 'row-reverse' }]}>
                <View style={[styles.tableCell, { width: '80%', textAlign: isAr ? 'right' : 'left' }]}><Text style={{ fontWeight: 'bold' }}>{isAr ? 'إجمالي تكلفة الخامات' : 'Total Material Cost'}</Text></View>
                <View style={[styles.tableCellLast, { width: '20%', textAlign: 'center' }]}><Text style={{ fontWeight: 'bold' }}>{materialCost.toFixed(2)}</Text></View>
              </View>
            </View>
          </>
        )}
      </Page>

      {/* Page 2: Section Operation Costs - Only if there are costs */}
      {Object.keys(sectionCostsMap).length > 0 && (
        <Page size="A4" style={[styles.page, fontStyle]}>
          <View style={[styles.header, isAr && { flexDirection: 'row-reverse' }]}>
            <View>
              <Text style={[styles.title, isAr && { textAlign: 'right' }]}>{reportTitle}</Text>
              <Text style={[styles.date, isAr && { textAlign: 'right' }]}>{reportDate}</Text>
            </View>
            <View style={[styles.companyInfo, isAr && styles.arabicCompanyInfo]}>
              {settings.logo && (
                <Image src={settings.logo} style={styles.logo} />
              )}
              <Text style={styles.companyName}>{settings.companyName || 'Zanoun zanoun systems'}</Text>
            </View>
          </View>

          <Text style={[styles.sectionTitle, isAr && { textAlign: 'right' }]}>{isAr ? 'تكاليف تشغيل الأقسام' : 'Section Operation Costs'}</Text>
          <View style={styles.table}>
            <View style={[styles.tableHeader, isAr && { flexDirection: 'row-reverse' }]}>
              <View style={[styles.tableCell, { width: '50%' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'القسم' : 'Section'}</Text></View>
              <View style={[styles.tableCell, { width: '25%', textAlign: 'center' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'دقائق العمل' : 'Work Minutes'}</Text></View>
              <View style={[styles.tableCellLast, { width: '25%', textAlign: 'center' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'التكلفة' : 'Cost'}</Text></View>
            </View>
            {Object.entries(sectionCostsMap).map(([name, data], idx) => (
              <View key={name} style={[styles.tableRow, isAr && { flexDirection: 'row-reverse' }]}>
                <View style={[styles.tableCell, { width: '50%', textAlign: isAr ? 'right' : 'left' }]}><Text>{name}</Text></View>
                <View style={[styles.tableCell, { width: '25%', textAlign: 'center' }]}><Text>{data.minutes.toFixed(0)}</Text></View>
                <View style={[styles.tableCellLast, { width: '25%', textAlign: 'center' }]}><Text>{data.cost.toFixed(2)}</Text></View>
              </View>
            ))}
            <View style={[styles.tableRow, { backgroundColor: '#f4f1ec' }, isAr && { flexDirection: 'row-reverse' }]}>
              <View style={[styles.tableCell, { width: '75%', textAlign: isAr ? 'right' : 'left' }]}><Text style={{ fontWeight: 'bold' }}>{isAr ? 'إجمالي تكلفة التشغيل' : 'Total Operation Cost'}</Text></View>
              <View style={[styles.tableCellLast, { width: '25%', textAlign: 'center' }]}><Text style={{ fontWeight: 'bold' }}>{laborCost.toFixed(2)}</Text></View>
            </View>
          </View>
        </Page>
      )}

      {/* Page 3: General Expenses & Summary */}
      <Page size="A4" style={[styles.page, fontStyle]}>
        <View style={[styles.header, isAr && { flexDirection: 'row-reverse' }]}>
          <View>
            <Text style={[styles.title, isAr && { textAlign: 'right' }]}>{reportTitle}</Text>
            <Text style={[styles.date, isAr && { textAlign: 'right' }]}>{reportDate}</Text>
          </View>
          <View style={[styles.companyInfo, isAr && styles.arabicCompanyInfo]}>
            {settings.logo && (
              <Image src={settings.logo} style={styles.logo} />
            )}
            <Text style={styles.companyName}>{settings.companyName || 'Zanoun zanoun systems'}</Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, isAr && { textAlign: 'right' }]}>{isAr ? 'النفقات العامة' : 'General Expenses'}</Text>
        <View style={styles.table}>
          <View style={[styles.tableHeader, isAr && { flexDirection: 'row-reverse' }]}>
            <View style={[styles.tableCell, { width: '70%' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'الوصف' : 'Description'}</Text></View>
            <View style={[styles.tableCellLast, { width: '30%', textAlign: 'center' }]}><Text style={styles.tableHeaderCell}>{isAr ? 'المبلغ' : 'Amount'}</Text></View>
          </View>
          <View style={[styles.tableRow, isAr && { flexDirection: 'row-reverse' }]}>
            <View style={[styles.tableCell, { width: '70%', textAlign: isAr ? 'right' : 'left' }]}><Text>{isAr ? 'المصاريف الإدارية الثابتة' : 'Fixed Overhead'}</Text></View>
            <View style={[styles.tableCellLast, { width: '30%', textAlign: 'center' }]}><Text>{costSheet.overheadFixed.toFixed(2)}</Text></View>
          </View>
          {costSheet.manualAdjustments.map((adj, idx) => (
            <View key={adj.label} style={[styles.tableRow, isAr && { flexDirection: 'row-reverse' }]}>
              <View style={[styles.tableCell, { width: '70%', textAlign: isAr ? 'right' : 'left' }]}><Text>{adj.label}</Text></View>
              <View style={[styles.tableCellLast, { width: '30%', textAlign: 'center' }]}><Text>{adj.amount.toFixed(2)}</Text></View>
            </View>
          ))}
          <View style={[styles.tableRow, { backgroundColor: '#f4f1ec' }, isAr && { flexDirection: 'row-reverse' }]}>
            <View style={[styles.tableCell, { width: '70%', textAlign: isAr ? 'right' : 'left' }]}><Text style={{ fontWeight: 'bold' }}>{isAr ? 'إجمالي النفقات العامة' : 'Total General Expenses'}</Text></View>
            <View style={[styles.tableCellLast, { width: '30%', textAlign: 'center' }]}><Text style={{ fontWeight: 'bold' }}>{(costSheet.overheadFixed + adjustmentsCost).toFixed(2)}</Text></View>
          </View>
        </View>

        <View style={{ marginTop: 30, padding: 20, backgroundColor: '#5f1f30', borderRadius: 12, alignItems: 'center' }}>
          <Text style={{ color: 'white', fontSize: 12, marginBottom: 5 }}>{isAr ? 'الملخص النهائي للتكاليف' : 'Final Cost Summary'}</Text>
          <Text style={{ color: 'white', fontSize: 20, fontWeight: 'bold' }}>
            {isAr ? 'إجمالي تكلفة أمر التشغيل:' : 'Grand Total Order Cost:'} {totalCost.toFixed(2)} {settings.currency}
          </Text>
        </View>

        <View style={[styles.signatureSection, isAr && { flexDirection: 'row-reverse' }]}>
          <View style={styles.signatureBox}>
            {settings.purchasingManagerSignature ? (
              <Image src={settings.purchasingManagerSignature} style={styles.signatureImage} />
            ) : null}
            <View style={styles.signatureLine} />
            <Text style={styles.signatureLabel}>{isAr ? 'مدير المشتريات' : 'Purchasing Manager'}</Text>
            {settings.purchasingManagerName && (
              <Text style={styles.managerName}>{settings.purchasingManagerName}</Text>
            )}
          </View>
          
          <View style={styles.signatureBox}>
            {settings.warehouseManagerSignature ? (
              <Image src={settings.warehouseManagerSignature} style={styles.signatureImage} />
            ) : null}
            <View style={styles.signatureLine} />
            <Text style={styles.signatureLabel}>{isAr ? 'مدير المخزن' : 'Store Manager'}</Text>
            {settings.warehouseManagerName && (
              <Text style={styles.managerName}>{settings.warehouseManagerName}</Text>
            )}
          </View>
        </View>

        {user?.username && (
          <Text style={styles.usernameFooter}>
            {isAr ? 'تم الإنشاء بواسطة:' : 'Generated by:'} {user.username} | {isAr ? 'تاريخ التصدير:' : 'Exported:'} {new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US')}
          </Text>
        )}
      </Page>
    </Document>
  );
};
