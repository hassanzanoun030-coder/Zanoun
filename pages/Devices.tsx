import React, { useEffect } from 'react';
import { useApp } from '../AppContext';
import { useTranslation } from 'react-i18next';
import { Wrench } from 'lucide-react';
import Reports from './Reports';

const Devices: React.FC = () => {
  const { setPageTitleContent, setSubHeaderContent, settings } = useApp();
  const { t } = useTranslation();
  const isAr = settings.language === 'ar';

  useEffect(() => {
    setPageTitleContent(
      <div className="flex items-center justify-between gap-3 w-full">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 neu-button rounded-2xl flex items-center justify-center text-blue-600">
            <Wrench size={24} />
          </div>
          <div className="flex flex-col">
            <h1 className="text-xl font-black text-gray-700">{isAr ? 'الأجهزة والمعدات' : 'Devices & Equipment'}</h1>
            <p className="text-[10px] text-gray-400 font-bold">{isAr ? 'صفحة إدارة تقارير وتشغيل الأجهزة' : 'Manage machine & equipment reports'}</p>
          </div>
        </div>
      </div>
    );

    return () => {
      setPageTitleContent(null);
    };
  }, [isAr, setPageTitleContent]);

  return (
    <div className="w-full h-full m-0 p-0">
      <Reports
        initialTab="machines"
        showMachineReportsTab={true}
        showTabs={false}
        hidePageTitleContent={true}
        fullWidth={true}
        openImageInPreview={true}
        imagePreviewPreviousTab="devices"
      />
    </div>
  );
};

export default Devices;
