import React from 'react';
import { Document, Page, Text, View, Image, Font } from '@react-pdf/renderer';
import { PurchaseRequest, AppSettings, User } from '../../../types';
import { pdfStyles as styles } from '../../lib/PDFStyles';

interface PurchaseRequestPDFProps {
  request: PurchaseRequest;
  settings: AppSettings;
  isAr: boolean;
  user?: User;
}

export const PurchaseRequestPDF: React.FC<PurchaseRequestPDFProps> = ({ request, settings, isAr, user }) => {
  const title = isAr ? 'طلب توريد خامات من المخزن' : 'Material Supply Request from Store';
  
  return (
    <Document>
      <Page size="A4" style={[styles.page, isAr && styles.arabicPage]}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.id}>#{request.id}</Text>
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
              <Text style={styles.infoLabel}>{isAr ? 'رقم طلب التوريد' : 'Supply Request No.'}</Text>
              <Text style={styles.infoValue}>{request.id}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'رقم أمر التشغيل' : 'Production Order No.'}</Text>
              <Text style={styles.infoValue}>{request.orderNumber || '-'}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'رقم عرض السعر' : 'Quotation No.'}</Text>
              <Text style={styles.infoValue}>{request.quotationId || '-'}</Text>
            </View>
          </View>
          <View style={styles.infoBox}>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'اسم العميل' : 'Client Name'}</Text>
              <Text style={styles.infoValue}>{request.clientName || '-'}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'اسم المندوب' : 'Representative'}</Text>
              <Text style={styles.infoValue}>{request.representative || '-'}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'تاريخ الطلب' : 'Order Date'}</Text>
              <Text style={styles.infoValue}>{request.createdAt ? new Date(request.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US') : '-'}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'تاريخ تسليم الطلبية' : 'Delivery Date'}</Text>
              <Text style={styles.infoValue}>{request.date || '-'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.table}>
          <View style={[styles.tableHeader, isAr && { flexDirection: 'row-reverse' }]}>
            <View style={[styles.tableCol, { width: '10%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'م' : 'No.'}</Text></View>
            <View style={[styles.tableCol, { width: '15%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'الكمية' : 'Qty'}</Text></View>
            <View style={[styles.tableCol, { width: '15%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'الوحدة' : 'Unit'}</Text></View>
            <View style={[styles.tableCol, { width: '30%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'اسم الصنف' : 'Item Name'}</Text></View>
            <View style={[styles.tableColLast, { width: '30%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'المواصفات' : 'Specs'}</Text></View>
          </View>
          {request.items.map((item, idx) => (
            <View key={item.id || `purchase-request-row-${idx}`} style={[styles.tableRow, isAr && { flexDirection: 'row-reverse' }]}>
              <View style={[styles.tableCol, { width: '10%', textAlign: 'center' }]}><Text>{idx + 1}</Text></View>
              <View style={[styles.tableCol, { width: '15%', textAlign: 'center' }]}><Text>{item.quantity}</Text></View>
              <View style={[styles.tableCol, { width: '15%', textAlign: 'center' }]}><Text>{item.unit || '-'}</Text></View>
              <View style={[styles.tableCol, { width: '30%', textAlign: isAr ? 'right' : 'left' }]}><Text>{item.itemName}</Text></View>
              <View style={[styles.tableColLast, { width: '30%', textAlign: isAr ? 'right' : 'left' }]}><Text>{item.specs}</Text></View>
            </View>
          ))}
        </View>

        <View style={[styles.signatureSection, isAr && { flexDirection: 'row-reverse' }]}>
          <View style={styles.signatureBox}>
            {settings.productionManagerSignature ? (
              <Image src={settings.productionManagerSignature} style={styles.signatureImage} />
            ) : null}
            <View style={styles.signatureLine} />
            <Text style={styles.signatureLabel}>{isAr ? 'مدير الإنتاج' : 'Production Manager'}</Text>
            {settings.productionManagerName && (
              <Text style={styles.managerName}>{settings.productionManagerName}</Text>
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
