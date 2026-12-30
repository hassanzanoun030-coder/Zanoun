import { toast } from 'sonner';
import { AppSettings } from '../../types';
import { fetchApi } from './api';

export const emailService = {
  verifyEmail: async (settings: AppSettings, isAr: boolean) => {
    const systemEmail = settings.systemEmail || settings.developerEmail;
    const systemEmailPassword = settings.systemEmailPassword || settings.developerAppPassword;
    const smtpHost = settings.smtpHost || 'smtp.gmail.com';
    const smtpPort = settings.smtpPort || 587;
    const isLocalMode = systemEmailPassword === 'local-mode' || smtpHost === 'localhost' || smtpHost === '127.0.0.1';

    if (!systemEmail) {
      toast.error(isAr ? 'يرجى ملء البريد الإلكتروني' : 'Please fill in email address');
      return false;
    }

    if (!isLocalMode && !systemEmailPassword) {
      toast.error(isAr ? 'يرجى ملء كلمة المرور للنمط البعيد' : 'Please fill in password for remote mode');
      return false;
    }

    try {
      const logInfo = {
        smtpHost: smtpHost,
        smtpPort: smtpPort,
        systemEmail: systemEmail,
        mode: isLocalMode ? 'LOCAL (Mailhog)' : 'REMOTE',
        companyName: settings.companyName
      };
      console.log('Verifying email settings with:', logInfo);

      const response = await fetchApi('/api/email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          smtpHost: smtpHost,
          smtpPort: smtpPort,
          systemEmail: systemEmail,
          systemEmailPassword: systemEmailPassword,
          companyName: settings.companyName,
          to: systemEmail,
          subject: isAr ? 'اختبار بريد النظام' : 'System Email Test',
          text: isAr ? 'هذا بريد إلكتروني تجريبي للتأكد من صحة الإعدادات.' : 'This is a test email to verify the settings.',
          html: `<h3>${isAr ? 'اختبار بريد النظام' : 'System Email Test'}</h3><p>${isAr ? 'هذا بريد إلكتروني تجريبي للتأكد من صحة الإعدادات.' : 'This is a test email to verify the settings.'}</p>`,
          category: 'test'
        }),
      });

      let data;
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.indexOf("application/json") !== -1) {
        data = await response.json();
      } else {
        const text = await response.text();
        console.error('Non-JSON response from server:', text);
        throw new Error(isAr ? `استجابة غير صالحة من الخادم (Status: ${response.status})` : `Invalid response from server (Status: ${response.status})`);
      }

      if (response.ok) {
        const successMsg = isLocalMode 
          ? (isAr 
            ? 'تم تفعيل وضع البريد المحلي بنجاح! لا حاجة لأي خادم خارجي.' 
            : 'Local email mode activated successfully! No external server is required.')
          : (isAr 
            ? 'تم إرسال بريد الاختبار بنجاح! يرجى التحقق من بريدك الوارد.' 
            : 'Test email sent successfully! Please check your inbox.');
        
        toast.success(successMsg);
        return true;
      } else {
        console.error('Email verification failed:', data);
        const errorMsg = data.error || data.message || 'Unknown error';
        
        toast.error(
          <div className="flex flex-col gap-1">
            <span className="font-bold">{isAr ? 'فشل التحقق:' : 'Verification failed:'} {errorMsg}</span>
            {data.details && <span className="text-[10px] opacity-80 whitespace-pre-wrap">{data.details}</span>}
          </div>,
          { duration: 10000 }
        );
        return false;
      }
    } catch (error: any) {
      console.error('Error verifying email:', error);
      
      if (error instanceof TypeError && error.message === 'Failed to fetch') {
        toast.error(isAr 
          ? 'فشل الاتصال بالخادم. يرجى التأكد من تشغيل البرنامج بشكل صحيح (Backend Server not reachable).' 
          : 'Failed to connect to server. Please ensure the application is running correctly (Backend Server not reachable).');
      } else if (error instanceof SyntaxError) {
        toast.error(isAr ? 'خطأ في معالجة البيانات من الخادم (Invalid JSON)' : 'Error parsing data from server (Invalid JSON)');
      } else {
        const msg = error instanceof Error ? error.message : String(error);
        toast.error(isAr ? `حدث خطأ أثناء الاتصال بالخادم: ${msg}` : `An error occurred while connecting to the server: ${msg}`);
      }
      return false;
    }
  }
};
