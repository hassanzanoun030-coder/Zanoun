import React from 'react';
import { Document, Page, Text, View, Font, Image } from '@react-pdf/renderer';
import { OperationOrder, AppSettings, User } from '../../../types';
import { pdfStyles as styles } from '../../lib/PDFStyles';

interface OrderPDFProps {
  order: OperationOrder;
  settings: AppSettings;
  isAr: boolean;
  user?: User;
}

export const OrderPDF: React.FC<OrderPDFProps> = ({ order, settings, isAr, user }) => {
  const title = isAr ? 'أمر تشغيل' : 'Operation Order';
  const id = order.orderNumber || order.quotationId || order.id;

  return (
    <Document>
      <Page size="A4" style={[styles.page, isAr && styles.arabicPage]}>
        <View style={styles.header}>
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
              <Text style={styles.infoLabel}>{isAr ? 'رقم أمر التشغيل' : 'Order Number'}</Text>
              <Text style={styles.infoValue}>{order.orderNumber || '-'}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'رقم عرض السعر' : 'Quotation Number'}</Text>
              <Text style={styles.infoValue}>{order.quotationId || '-'}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'اسم العميل' : 'Client Name'}</Text>
              <Text style={styles.infoValue}>{order.clientName}</Text>
            </View>
          </View>
          <View style={styles.infoBox}>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'تاريخ التسليم' : 'Delivery Date'}</Text>
              <Text style={styles.infoValue}>{order.deadline}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'اسم المندوب' : 'Representative'}</Text>
              <Text style={styles.infoValue}>{order.representative}</Text>
            </View>
            <View style={[styles.infoRow, isAr && { flexDirection: 'row-reverse' }]}>
              <Text style={styles.infoLabel}>{isAr ? 'تاريخ أمر التشغيل' : 'Order Date'}</Text>
              <Text style={styles.infoValue}>{order.registrationDate}</Text>
            </View>
          </View>
        </View>

        <View style={styles.table}>
          <View style={[styles.tableHeader, isAr && { flexDirection: 'row-reverse' }]}>
            <View style={[styles.tableCol, { width: '10%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'م' : 'No.'}</Text></View>
            <View style={[styles.tableCol, { width: '15%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'الكمية' : 'Qty'}</Text></View>
            <View style={[styles.tableCol, { width: '15%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'الوحدة' : 'Unit'}</Text></View>
            <View style={[styles.tableCol, { width: '30%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'اسم المنتج' : 'Product Name'}</Text></View>
            <View style={[styles.tableColLast, { width: '30%' }]}><Text style={styles.tableHeaderLabel}>{isAr ? 'المواصفات الفنية' : 'Technical Specs'}</Text></View>
          </View>
          {order.items.map((item, idx) => (
            <View key={item.id || `order-pdf-row-${idx}`} style={[styles.tableRow, isAr && { flexDirection: 'row-reverse' }]}>
              <View style={[styles.tableCol, { width: '10%', textAlign: 'center' }]}><Text>{idx + 1}</Text></View>
              <View style={[styles.tableCol, { width: '15%', textAlign: 'center' }]}><Text>{item.quantity}</Text></View>
              <View style={[styles.tableCol, { width: '15%', textAlign: 'center' }]}><Text>{item.unit || '-'}</Text></View>
              <View style={[styles.tableCol, { width: '30%', textAlign: isAr ? 'right' : 'left' }]}><Text>{item.itemName}</Text></View>
              <View style={[styles.tableColLast, { width: '30%', textAlign: isAr ? 'right' : 'left' }]}><Text>{item.technicalSpecs}</Text></View>
            </View>
          ))}
        </View>

        <View style={[styles.signatureSection, isAr && { flexDirection: 'row-reverse' }]}>
          <View style={styles.signatureBox}>
            {user?.signature ? (
              <Image src={user.signature} style={styles.signatureImage} />
            ) : settings.productionManagerSignature ? (
              <Image src={settings.productionManagerSignature} style={styles.signatureImage} />
            ) : null}
            <View style={styles.signatureLine} />
            <Text style={styles.signatureLabel}>{isAr ? 'توقيع المستخدم' : 'User Signature'}</Text>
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
