import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useApp, useAppData } from '../AppContext';
import { useTranslation } from 'react-i18next';
import { 
  Globe, 
  User as UserIcon, 
  LayoutGrid, 
  Plus, 
  ShieldCheck, 
  Database, 
  RefreshCw,
  Users,
  Fingerprint,
  Volume2,
  Palette,
  Phone,
  Save,
  Code,
  Monitor,
  ChevronLeft,
  ChevronRight,
  FileText
} from 'lucide-react';
import { Section } from '../types';
import { soundService } from '../soundService';
import { reportingService } from '../services/reportingService';
import { pdfService } from '../services/pdfService';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
// removed unused xlsx import — exports use reportingService

// Tab Components
import GeneralSettingsTab from '../components/settings/GeneralSettingsTab';
import DisplaySettingsTab from '../components/settings/DisplaySettingsTab';
import PrintSettingsTab from '../components/settings/PrintSettingsTab';
import SecuritySettingsTab from '../components/settings/SecuritySettingsTab';
import CloudSettingsTab from '../components/settings/CloudSettingsTab';
import AccountsSettingsTab from '../components/settings/AccountsSettingsTab';
import BackupSettingsTab from '../components/settings/BackupSettingsTab';
import SoundsSettingsTab from '../components/settings/SoundsSettingsTab';
import SignaturesSettingsTab from '../components/settings/SignaturesSettingsTab';
import ContactSettingsTab from '../components/settings/ContactSettingsTab';
import ManagersSettingsTab from '../components/settings/ManagersSettingsTab';
import WebAppSettingsTab from '../components/settings/WebAppSettingsTab';
import ServerDatabaseConnectionSettings from '../src/components/ServerDatabaseConnectionSettings';
import DeveloperTile from '../components/Admin/DeveloperTile';

// Modals
import SectionModal from '../components/settings/SectionModal';
import SectionInfoModal from '../components/settings/SectionInfoModal';
import AnnualHolidayModal from '../components/settings/AnnualHolidayModal';

type SettingsTabId = 'general' | 'display' | 'print' | 'security' | 'cloud' | 'accounts' | 'backup' | 'sounds' | 'signatures' | 'contact' | 'managers' | 'webapp' | 'database';

interface SettingsProps {
  allowedTabs?: SettingsTabId[];
  hideDeveloperTile?: boolean;
}

const Settings: React.FC<SettingsProps> = ({ allowedTabs, hideDeveloperTile = false }) => {
  const { t } = useTranslation();
  const { settings, refreshSections, setSubHeaderContent, setSubHeaderActions, settingsInitialTab, setSettingsInitialTab, setShowDateFilter, setDateRange, user } = useApp();
  const { sections } = useAppData();
  
  const isAr = settings.language === 'ar';
  const { prompt } = useApp();
  const allSettingsTabs = useMemo(() => ([
    { id: 'general', label: t('generalSettings'), icon: <Globe size={16} /> },
    { id: 'display', label: t('displaySettings'), icon: <Palette size={16} /> },
    { id: 'print', label: t('printSettings'), icon: <FileText size={16} /> },
    { id: 'security', label: t('securitySettings'), icon: <ShieldCheck size={16} /> },
    { id: 'sounds', label: t('soundsSettings'), icon: <Volume2 size={16} /> },
    { id: 'signatures', label: isAr ? 'التوقيع' : 'Signatures', icon: <Fingerprint size={16} /> },
    { id: 'managers', label: isAr ? 'المديرين' : 'Managers', icon: <UserIcon size={16} /> },
    { id: 'database', label: isAr ? 'قاعدة البيانات' : 'Database', icon: <Database size={16} /> },
    { id: 'cloud', label: t('cloudControl'), icon: <RefreshCw size={16} /> },
    { id: 'accounts', label: t('accountsSettings'), icon: <Users size={16} /> },
    { id: 'backup', label: t('backup'), icon: <Database size={16} /> },
    { id: 'contact', label: t('contact'), icon: <Phone size={16} /> },
    { id: 'webapp', label: isAr ? 'تطبيق الويب' : 'Web App', icon: <Monitor size={16} /> }
  ] as const), [isAr, t]);

  const settingsTabs = useMemo(() => {
    if (!allowedTabs || allowedTabs.length === 0) {
      return allSettingsTabs;
    }
    const allowed = new Set<SettingsTabId>(allowedTabs);
    return allSettingsTabs.filter(tab => allowed.has(tab.id as SettingsTabId));
  }, [allSettingsTabs, allowedTabs]);

  const fallbackTab: SettingsTabId = settingsTabs[0]?.id as SettingsTabId || 'general';

  const [activeSettingsTab, setActiveSettingsTab] = useState<SettingsTabId>(fallbackTab);
  const [sidebarCompact, setSidebarCompact] = useState(false);

  const handleTabClick = async (tabId: string) => {
    // Developer tab moved to a dedicated admin tile/modal.
    // Access to developer features is now via the Developer tile in the admin center.
    setActiveSettingsTab(tabId as SettingsTabId);
  };

  // Modal States
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [showSectionInfoModal, setShowSectionInfoModal] = useState(false);
  const [showAnnualHolidayModal, setShowAnnualHolidayModal] = useState(false);
  const [selectedSectionForInfo, setSelectedSectionForInfo] = useState<Section | null>(null);
  const [editingSection, setEditingSection] = useState<Partial<Section> | null>(null);

  useEffect(() => {
    if (settingsInitialTab) {
      const nextTab = settingsInitialTab as SettingsTabId;
      const isAllowed = settingsTabs.some(tab => tab.id === nextTab);
      if (isAllowed) {
        setActiveSettingsTab(nextTab);
      }
      setSettingsInitialTab(null);
    }
  }, [settingsInitialTab, setSettingsInitialTab, settingsTabs]);

  useEffect(() => {
    const isAllowed = settingsTabs.some(tab => tab.id === activeSettingsTab);
    if (!isAllowed) {
      setActiveSettingsTab(fallbackTab);
    }
  }, [activeSettingsTab, fallbackTab, settingsTabs]);

  useEffect(() => {
    setShowDateFilter(false);
    setDateRange({ from: '', to: '' });
  }, [setShowDateFilter, setDateRange]);

  // Listen for modal events from tabs
  useEffect(() => {
    const handleOpenSectionModal = (e: any) => {
      setEditingSection(e.detail || null);
      setShowSectionModal(true);
    };
    const handleOpenSectionInfoModal = (e: any) => {
      setSelectedSectionForInfo(e.detail);
      setShowSectionInfoModal(true);
    };
    const handleOpenAnnualHolidayModal = () => {
      setShowAnnualHolidayModal(true);
    };

    window.addEventListener('openSectionModal', handleOpenSectionModal);
    window.addEventListener('openSectionInfoModal', handleOpenSectionInfoModal);
    window.addEventListener('openAnnualHolidayModal', handleOpenAnnualHolidayModal);

    return () => {
      window.removeEventListener('openSectionModal', handleOpenSectionModal);
      window.removeEventListener('openSectionInfoModal', handleOpenSectionInfoModal);
      window.removeEventListener('openAnnualHolidayModal', handleOpenAnnualHolidayModal);
    };
  }, []);

  const handleExportExcel = useCallback(() => {
    const data = sections.map(s => ({
      [t('sectionName')]: s.name,
      [t('operatingCost')]: s.operatingCostPerHour,
      [t('machinesCount')]: s.machines?.length || 0
    }));

    reportingService.exportGenericToExcel(
      data, 
      "Sections", 
      `Sections_Settings_${new Date().toISOString().split('T')[0]}.xlsx`, 
      settings.companyName, 
      [30, 20, 20], 
      isAr,
      user?.username
    );
  }, [sections, t, settings.companyName, isAr, user?.username]);

  const handleExportPDF = useCallback(async () => {
    const element = document.getElementById('settings-content');
    if (element) {
      await pdfService.generateFromElement(element, t('settings'), false, user?.username);
    }
  }, [t, user?.username]);

  const subHeaderActions = useMemo(() => ({
    onExportExcel: handleExportExcel,
    onExportPDF: handleExportPDF
  }), [handleExportExcel, handleExportPDF]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
    return () => setSubHeaderActions(null);
  }, [subHeaderActions, setSubHeaderActions]);

  const subHeaderContent = useMemo(() => (
    <div className="flex flex-wrap items-center justify-end gap-4 flex-1">
      <button 
        onClick={() => {
          soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
          toast.success(t('allSettingsSaved'));
        }}
        className="neu-button p-2.5 rounded-xl text-emerald-600 flex items-center gap-2 font-black text-[10px]"
      >
        <Save size={14} /> {t('saveChanges')}
      </button>
    </div>
  ), [t, settings.notificationSound, settings.customNotificationSound]);

  useEffect(() => {
    setSubHeaderContent(subHeaderContent);
    return () => setSubHeaderContent(null);
  }, [subHeaderContent, setSubHeaderContent]);

  const renderTabContent = () => {
    switch (activeSettingsTab) {
      case 'general': return <GeneralSettingsTab />;
      case 'display': return <DisplaySettingsTab />;
      case 'print': return <PrintSettingsTab />;
      case 'security': return <SecuritySettingsTab />;
      case 'database': return <ServerDatabaseConnectionSettings />;
      case 'cloud': return <CloudSettingsTab />;
      case 'accounts': return <AccountsSettingsTab />;
      case 'backup': return <BackupSettingsTab />;
      case 'sounds': return <SoundsSettingsTab />;
      case 'signatures': return <SignaturesSettingsTab />;
      case 'managers': return <ManagersSettingsTab />;
      case 'contact': return <ContactSettingsTab />;
      case 'webapp': return <WebAppSettingsTab />;
      default: return <GeneralSettingsTab />;
    }
  };

  return (
    <div className="space-y-6 w-full pb-20 px-4" id="settings-content">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar Tabs */}
        <div className={`${sidebarCompact ? 'lg:w-[96px]' : 'lg:w-64'} flex-shrink-0 relative`}>
          <div className="neu-flat p-4 rounded-[32px] space-y-2 sticky top-24">
            <button
              type="button"
              onClick={() => setSidebarCompact(prev => !prev)}
              title={sidebarCompact ? 'تبديل إلى القوائم الكاملة' : 'تبديل إلى عرض الأيقونات فقط'}
              className="absolute top-4 right-4 neu-button px-4 py-3 rounded-[16px] text-blue-600 hover:bg-blue-50 min-w-[72px] flex items-center justify-center"
            >
              {sidebarCompact ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            </button>
            {!hideDeveloperTile && (
              <div className="mb-3">
                <DeveloperTile />
              </div>
            )}
            {settingsTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id)}
                style={{ height: 'var(--list-item-height)' }}
                className={`w-full flex items-center ${sidebarCompact ? 'justify-center gap-0 px-3.5' : 'gap-3 px-3.5'} rounded-2xl font-black text-xs transition-all ${
                  activeSettingsTab === tab.id 
                    ? 'neu-inset text-blue-600 scale-[0.98] border-2 border-blue-400 bg-blue-50/70 shadow-[0_0_0_1px_rgba(112,38,56,0.3)]' 
                    : 'neu-button text-gray-500 border border-transparent hover:border-blue-300 hover:text-blue-600 hover:bg-blue-50'
                }`}
              >
                <span className={`${activeSettingsTab === tab.id ? 'text-blue-600' : 'text-gray-400'}`}>
                  {tab.icon}
                </span>
                {!sidebarCompact && (
                  <span className={`${activeSettingsTab === tab.id ? 'text-blue-600' : 'text-gray-500'}`}>
                    {tab.label}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <div className="flex-1 min-w-0">
          <AnimatePresence mode="wait">
            <motion.div 
              key={activeSettingsTab}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2 }}
            >
              {renderTabContent()}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showAnnualHolidayModal && (
          <AnnualHolidayModal 
            isOpen={showAnnualHolidayModal} 
            onClose={() => setShowAnnualHolidayModal(false)} 
          />
        )}

        {showSectionModal && (
          <SectionModal 
            isOpen={showSectionModal}
            onClose={() => setShowSectionModal(false)}
            editingSection={editingSection}
            setEditingSection={setEditingSection}
            refreshSections={refreshSections}
          />
        )}

        {showSectionInfoModal && selectedSectionForInfo && (
          <SectionInfoModal 
            isOpen={showSectionInfoModal}
            onClose={() => setShowSectionInfoModal(false)}
            section={selectedSectionForInfo}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Settings;
