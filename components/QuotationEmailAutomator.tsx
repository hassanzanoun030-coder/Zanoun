
import React, { useEffect, useRef, useState } from 'react';
import { useApp, useAppData } from '../AppContext';
import { PrintView } from './PrintViews';
import { pdfService } from '../services/pdfService';
import { toast } from 'sonner';

export const QuotationEmailAutomator: React.FC = () => {
  const { quotationToEmail, setQuotationToEmail, sendAutomatedEmail, isAr, settings, user } = useApp();
  const { salesReps } = useAppData();
  
  const [isProcessing, setIsProcessing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (quotationToEmail && !isProcessing) {
      handleAutomatedEmail(quotationToEmail);
    }
  }, [quotationToEmail, isProcessing]);

  const handleAutomatedEmail = async (q: any) => {
    setIsProcessing(true);
    
    try {
      // 1. Find the representative's email
      const rep = salesReps.find(r => r.name === q.representative);
      if (!rep?.email) {
        console.warn('No email found for representative:', q.representative);
        setQuotationToEmail(null);
        setIsProcessing(false);
        return;
      }

      // 2. Wait for the hidden container to render the quotation
      await new Promise(resolve => setTimeout(resolve, 1000));

      if (!containerRef.current) {
        throw new Error('Container not found');
      }

      // 3. Generate PDF
      const fileName = `${isAr ? 'عرض_سعر' : 'Quotation'}_${q.quotationNumber}.pdf`;
      const pdfBlob = await pdfService.generateFromElement(containerRef.current, fileName, true, user?.username);
      
      // 4. Convert Blob to base64 for email attachment
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onloadend = () => {
          const base64 = reader.result as string;
          // Remove the data:application/pdf;base64, prefix
          resolve(base64.split(',')[1]);
        };
      });
      reader.readAsDataURL(pdfBlob);
      const base64Data = await base64Promise;

      // 5. Send Email
      const result = await sendAutomatedEmail({
        to: rep.email,
        subject: `${isAr ? 'عرض سعر جديد' : 'New Quotation'} #${q.quotationNumber} - ${q.clientName}`,
        html: `
          <div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px;">
            <h2 style="color: #702638;">${isAr ? 'عرض سعر جديد' : 'New Quotation'}</h2>
            <p>${isAr ? 'تم إنشاء عرض سعر جديد للعميل:' : 'A new quotation has been created for client:'} <strong>${q.clientName}</strong></p>
            <p><strong>${isAr ? 'رقم العرض:' : 'Quotation #:'}</strong> ${q.quotationNumber}</p>
            <p><strong>${isAr ? 'التاريخ:' : 'Date:'}</strong> ${q.date}</p>
            <p><strong>${isAr ? 'الإجمالي:' : 'Total:'}</strong> ${q.total.toLocaleString()} ${settings.currency || ''}</p>
            <p style="margin-top: 20px;">${isAr ? 'تجدون مرفقاً ملف عرض السعر بصيغة PDF.' : 'Please find the quotation PDF attached.'}</p>
          </div>
        `,
        attachments: [
          {
            filename: fileName,
            content: base64Data,
            encoding: 'base64'
          }
        ],
        category: 'sales_reps'
      });

      if (result.success) {
        toast.success(isAr ? 'تم إرسال عرض السعر للمندوب تلقائياً' : 'Quotation sent to representative automatically');
      } else {
        console.error('Failed to send automated quotation email:', result.error);
      }
    } catch (error) {
      console.error('Error in QuotationEmailAutomator:', error);
    } finally {
      setQuotationToEmail(null);
      setIsProcessing(false);
    }
  };

  if (!quotationToEmail) return null;

  return (
    <div className="fixed top-[-9999px] left-[-9999px] opacity-0 pointer-events-none">
      <div ref={containerRef} id="automated-quotation-container">
        <PrintView type="quotation" data={quotationToEmail} isAr={isAr} />
      </div>
    </div>
  );
};

