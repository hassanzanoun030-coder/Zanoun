import React from 'react';
import { Document, Page, Text, View, Font, Image } from '@react-pdf/renderer';
import { AppSettings, User } from '../../../types';
import { pdfStyles as styles } from '../../lib/PDFStyles';

interface QuotationPDFProps {
  quotation: any;
  settings: AppSettings;
  isAr: boolean;
  user?: User;
}

export const QuotationPDF: React.FC<QuotationPDFProps> = ({ quotation, settings, isAr, user }) => {
  const title = isAr ? 'فاتورة مبدئية' : 'Proforma Invoice';
  const id = quotation.invoiceNumber || quotation.quotationNumber || quotation.id;

  return (
    <Document>
      <Page size="A4" style={[styles.page, isAr && styles.arabicPage]}>
        <View style={styles.header} fixed>
          <View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.id}>#{id}</Text>
          </View>
          <View style={[styles.companyInfo, isAr && styles.arabicCompanyInfo]}>
            {settings.logo && (
              <Image src={settings.logo} style={styles.logo} />
            )}
            <Text style={styles.companyName}>{settings.companyName || 'Zanoun zanoun systems'}</Text>
          </View>
        </View>

        <View style={[styles.infoGrid, isAr && { flexDirection: 'row-reverse' }]}>
          <View style={styles.infoBox}>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'اسم العميل' : 'Client Name'}</Text>
              <Text style={styles.infoValue}>{quotation.clientName}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'رقم العرض' : 'Quotation #'}</Text>
              <Text style={styles.infoValue}>{quotation.quotationNumber || '-'}</Text>
            </View>
          </View>
          <View style={styles.infoBox}>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'التاريخ' : 'Date'}</Text>
              <Text style={styles.infoValue}>{quotation.date}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'رقم الفاتورة' : 'Invoice #'}</Text>
              <Text style={styles.infoValue}>{quotation.invoiceNumber || '-'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.table}>
          <View style={[styles.tableHeader, isAr && { flexDirection: 'row-reverse' }]} fixed>
            <View style={[styles.tableCol, { width: '10%' }]}><Text style={styles.tableHeaderLabel}>#</Text></View>
            <View style={[styles.tableCol, { width: '40%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'المنتج' : 'Product'}</Text></View>
            <View style={[styles.tableCol, { width: '15%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'الكمية' : 'Qty'}</Text></View>
            <View style={[styles.tableCol, { width: '15%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'السعر' : 'Price'}</Text></View>
            <View style={[styles.tableColLast, { width: '20%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'الإجمالي' : 'Total'}</Text></View>
          </View>
          {quotation.items?.map((item: any, idx: number) => (
            <View key={item.id || `item-${idx}`} style={[styles.tableRow, isAr && { flexDirection: 'row-reverse' }]} wrap={false}>
              <View style={[styles.tableCol, { width: '10%' }]}><Text style={styles.tableCell}>{idx + 1}</Text></View>
              <View style={[styles.tableCol, { width: '40%', textAlign: isAr ? 'right' : 'left' }]}><Text style={styles.tableCell}>{item.itemName}</Text></View>
              <View style={[styles.tableCol, { width: '15%' }]}><Text style={styles.tableCell}>{item.quantity} {item.unit}</Text></View>
              <View style={[styles.tableCol, { width: '15%' }]}><Text style={styles.tableCell}>{(item.price || 0).toLocaleString()}</Text></View>
              <View style={[styles.tableColLast, { width: '20%' }]}><Text style={styles.tableCell}>{(item.total || 0).toLocaleString()}</Text></View>
            </View>
          ))}
        </View>

        <View style={[styles.summarySection, isAr && { flexDirection: 'row-reverse' }]} wrap={false}>
          <View style={styles.summaryBox}>
            <View style={[styles.summaryRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={{ fontSize: 9 }}>{isAr ? 'المجموع الفرعي:' : 'Subtotal:'}</Text>
              <Text style={{ fontSize: 9, fontWeight: 'bold' }}>{(quotation.subtotal || 0).toLocaleString()}</Text>
            </View>
            <View style={[styles.summaryRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={{ fontSize: 9 }}>{isAr ? 'الضريبة:' : 'Tax:'}</Text>
              <Text style={{ fontSize: 9, fontWeight: 'bold' }}>{(quotation.tax || 0).toLocaleString()}</Text>
            </View>
            <View style={[styles.totalRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.totalLabel}>{isAr ? 'الإجمالي:' : 'Total:'}</Text>
              <Text style={styles.totalValue}>{(quotation.total || 0).toLocaleString()}</Text>
            </View>
          </View>
        </View>

        <View style={styles.usernameFooter} fixed>
          <Text render={({ pageNumber, totalPages }) => (
            `${isAr ? 'صفحة' : 'Page'} ${pageNumber} / ${totalPages}`
          )} />
          <Text>
            {isAr ? 'تم الإنشاء بواسطة:' : 'Generated by:'} {user?.username || 'System'} | {isAr ? 'تاريخ التصدير:' : 'Exported:'} {new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US')}
          </Text>
        </View>
      </Page>
    </Document>
  );
};
