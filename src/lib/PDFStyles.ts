import { StyleSheet, Font } from '@react-pdf/renderer';

// Register fonts if needed (assuming they are already registered in main entry or here)
// Font.register({ family: 'Inter', src: '...' });
// Font.register({ family: 'Tajawal', src: '...' });

export const pdfStyles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: 'Inter',
    fontSize: 10,
    color: '#302329',
  },
  arabicPage: {
    fontFamily: 'Tajawal',
    direction: 'rtl',
    textAlign: 'right',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 2,
    borderBottomColor: '#702638',
    paddingBottom: 20,
    marginBottom: 30,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#702638',
    marginBottom: 8,
  },
  date: {
    fontSize: 10,
    color: '#786a6a',
  },
  companyInfo: {
    alignItems: 'flex-end',
  },
  logo: {
    height: 40,
    width: 'auto',
    marginBottom: 5,
  },
  arabicCompanyInfo: {
    alignItems: 'flex-start',
  },
  companyName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#702638',
  },
  summaryBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#faf8f5',
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5dad2',
    marginBottom: 30,
  },
  summaryColumn: {
    flex: 1,
  },
  summaryItem: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  summaryLabel: {
    fontWeight: 'bold',
    width: 100,
  },
  summaryValue: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#702638',
    borderBottomWidth: 1,
    borderBottomColor: '#702638',
    paddingBottom: 8,
    marginBottom: 15,
    marginTop: 20,
  },
  table: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#e5dad2',
    marginBottom: 20,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#702638',
    color: 'white',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e5dad2',
    minHeight: 24,
  },
  tableRowAlternate: {
    backgroundColor: '#faf8f5',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 40,
  },
  signatureSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 40,
    borderTopWidth: 1,
    borderTopColor: '#e5dad2',
    paddingTop: 20,
  },
  signatureBox: {
    width: 180,
    alignItems: 'center',
  },
  signatureLine: {
    borderTopWidth: 1,
    borderTopColor: '#5a4b4d',
    width: '100%',
    marginTop: 10,
    marginBottom: 5,
  },
  signatureLabel: {
    fontWeight: 'bold',
    fontSize: 10,
    color: '#702638',
  },
  signatureImage: {
    maxHeight: 50,
    maxWidth: 120,
    marginBottom: 5,
  },
  managerName: {
    fontSize: 9,
    color: '#786a6a',
    marginTop: 2,
  },
  usernameFooter: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 7,
    color: '#b5a7a0',
  },
  mainTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#302329',
    marginBottom: 10,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#302329',
    backgroundColor: '#f4f1ec',
    padding: 8,
    marginTop: 20,
    marginBottom: 10,
    borderRadius: 4,
  },
  infoGrid: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 20,
  },
  infoBox: {
    flex: 1,
    padding: 10,
    backgroundColor: '#faf8f5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5dad2',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
    paddingBottom: 2,
    borderBottomWidth: 1,
    borderBottomColor: '#e9e1de',
  },
  infoLabel: {
    fontSize: 8,
    color: '#786a6a',
    fontWeight: 'bold',
  },
  infoValue: {
    fontSize: 9,
    color: '#302329',
    fontWeight: 'bold',
  },
  tableCol: {
    padding: 8,
    borderRightWidth: 1,
    borderRightColor: '#e5dad2',
  },
  tableCell: {
    padding: 8,
    borderRightWidth: 1,
    borderRightColor: '#e5dad2',
  },
  tableHeaderLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#302329',
  },
  tableHeaderCell: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#302329',
  },
  summarySection: {
    padding: 15,
    backgroundColor: '#faf8f5',
    borderRadius: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 2,
    borderTopColor: '#e5dad2',
  },
  totalLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#302329',
  },
  totalValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#702638',
  },
  signatureTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#786a6a',
    marginTop: 5,
  },
  footerDate: {
    fontSize: 8,
    color: '#b5a7a0',
  },
  id: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#786a6a',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#302329',
  },
  headerSubtitle: {
    fontSize: 10,
    color: '#786a6a',
    marginTop: 4,
  },
  subtitle: {
    fontSize: 10,
    color: '#786a6a',
    marginTop: 4,
  },
  tableColLast: {
    padding: 8,
  },
  tableCellLast: {
    padding: 8,
  },
});
