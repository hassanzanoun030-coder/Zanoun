
import ExpandableSearch from '../components/common/ExpandableSearch';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useTranslation } from 'react-i18next';
import { useApp, useAppData } from '../AppContext';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, 
  Wrench, 
  Clock, 
  CheckCircle, 
  Hammer,
  CheckCircle2,
  XCircle,
  User,
  Calendar,
  FileText,
  UserCheck,
  AlertCircle,
  Save,
  X,
  LayoutGrid,
  Grid2X2,
  List as ListIcon,
  Table as TableIcon,
  Square,
  Filter,
  Search,
  Mail,
  RefreshCw
} from 'lucide-react';
import { MaintenanceRequest } from '../types';
import { DateRangeFilter } from '../components/common/DateRangeFilter';
import { useTableToolbar } from '../components/common/TableToolbar';
import { dbService } from '../dbService';
import { generateId } from '../utils';
import { soundService } from '../soundService';
import { pdfService } from '../services/pdfService';
import EmailModal from '../components/EmailModal';
import { toast } from 'sonner';
import DisplayFilterSelect from '../components/common/DisplayFilterSelect';
import { getStatusColorClass } from '../utils/statusColors';

const Maintenance: React.FC = () => {
  const { t } = useTranslation();
  const { settings, user, refreshMaintenanceRequests, setHasUnseenMaintenance, setSubHeaderContent, setSubHeaderActions, setPageTitleContent, addNotification, emitDataUpdated, sendAutomatedEmail, saveMaintenanceRequest } = useApp();
  const { maintenanceRequests } = useAppData();
  const isAr = settings.language === 'ar';
  const isDept = user?.role === 'department';
  const isAdmin = user?.role === 'hassan' || user?.role === 'admin';

  const pageTitle = useMemo(() => null, []);

  const lastSentTitle = useRef<any>(null);
  const lastSentSubHeader = useRef<any>(null);
  const lastSentActions = useRef<any>(null);

  useEffect(() => {
    setPageTitleContent(pageTitle);
    return () => setPageTitleContent(null);
  }, [pageTitle, setPageTitleContent]);

  useEffect(() => {
    setHasUnseenMaintenance(false);
  }, [setHasUnseenMaintenance]);

  const [showModal, setShowModal] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<MaintenanceRequest | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'rejected' | 'fixed'>('all');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [viewMode, setViewMode] = useState<'standard' | 'compact' | 'list' | 'table' | 'icon'>('standard');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchExpandedLocal, setIsSearchExpandedLocal] = useState<boolean>(!!searchTerm);
  const statusFilterCounts = useMemo(() => {
    const visibleRequests = maintenanceRequests.filter(request =>
      !isDept || request.department === user?.jobTitle
    );
    return {
      all: visibleRequests.length,
      pending: visibleRequests.filter(request => request.status === 'pending').length,
      rejected: visibleRequests.filter(request => request.status === 'rejected').length,
      fixed: visibleRequests.filter(request => request.status === 'fixed').length
    };
  }, [maintenanceRequests, isDept, user?.jobTitle]);

  // Email States
  const [showEmailSelection, setShowEmailSelection] = useState(false);
  const [emailSelectionType, setEmailSelectionType] = useState<'registered' | 'new'>('registered');
  const [customEmail, setCustomEmail] = useState('');
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailTargetRequest, setEmailTargetRequest] = useState<MaintenanceRequest | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState<string | null>(null);

  const subHeaderActions = useMemo(() => ({
    onExportExcel: () => {
      // Implement excel export if needed, or just a placeholder
      console.log('Export Excel');
    },
    onExportPDF: () => {
      // Implement PDF export if needed
      console.log('Export PDF');
    }
  }), []);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
  }, [subHeaderActions, setSubHeaderActions]);

  const subHeaderContent = useMemo(() => (
    <div className="flex flex-nowrap items-center justify-between gap-1.5 md:gap-4 flex-1 w-full overflow-hidden">
      <div className="flex items-center gap-1 md:gap-4 flex-1 min-w-0 overflow-hidden">
        <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={isAr ? 'بحث في طلبات الصيانة...' : 'Search maintenance requests...'} />
        <DateRangeFilter customDateRange={dateRange} setCustomDateRange={setDateRange} />

        <DisplayFilterSelect
          value={statusFilter}
          onChange={(value) => setStatusFilter(value as typeof statusFilter)}
          ariaLabel={isAr ? 'فلتر حالة الصيانة' : 'Maintenance status filter'}
          isAr={isAr}
          widthClassName="w-[175px]"
          options={[
            { value: 'all', label: t('maintenance.all'), icon: <Filter size={14} />, count: statusFilterCounts.all },
            { value: 'pending', label: t('maintenance.pending'), icon: <Clock size={14} />, count: statusFilterCounts.pending },
            { value: 'rejected', label: t('maintenance.rejected'), icon: <XCircle size={14} />, count: statusFilterCounts.rejected },
            { value: 'fixed', label: t('maintenance.fixed'), icon: <CheckCircle size={14} />, count: statusFilterCounts.fixed }
          ]}
        />

        {/* View Mode Filters */}
        <div className="flex items-center gap-1 p-1.5 neu-inset rounded-xl">
          <ViewButton 
            active={viewMode === 'standard'} 
            onClick={() => setViewMode('standard')} 
            icon={<LayoutGrid size={12} />} 
            label={t('maintenance.standard')} 
          />
          <ViewButton 
            active={viewMode === 'compact'} 
            onClick={() => setViewMode('compact')} 
            icon={<Grid2X2 size={12} />} 
            label={t('maintenance.compact')} 
          />
          <ViewButton 
            active={viewMode === 'list'} 
            onClick={() => setViewMode('list')} 
            icon={<ListIcon size={12} />} 
            label={t('maintenance.list')} 
          />
          <ViewButton 
            active={viewMode === 'table'} 
            onClick={() => setViewMode('table')} 
            icon={<TableIcon size={12} />} 
            label={t('maintenance.table')} 
          />
          <ViewButton 
            active={viewMode === 'icon'} 
            onClick={() => setViewMode('icon')} 
            icon={<Square size={12} />} 
            label={t('maintenance.icon')} 
          />
        </div>
      </div>

      {isDept && (
        <SubHeaderAddButton
          type="button"
          onClick={() => setShowModal(true)}
          className="fc-filter-add-button neu-button rounded-xl text-orange-600 font-black"
          title={t('maintenance.newRequest')}
          aria-label={t('maintenance.newRequest')}
        >
          <Plus size={14} />
        </SubHeaderAddButton>
      )}
    </div>
  ), [isAr, isDept, statusFilter, viewMode, searchTerm, statusFilterCounts]);

  useEffect(() => {
    setSubHeaderContent(subHeaderContent);
    return () => setSubHeaderContent(null);
  }, [subHeaderContent, setSubHeaderContent]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
    return () => setSubHeaderActions(undefined);
  }, [subHeaderActions, setSubHeaderActions]);

  const [newRequest, setNewRequest] = useState<Partial<MaintenanceRequest>>({
    machineName: '',
    issue: '',
    priority: 'medium'
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRequest.machineName || !newRequest.issue) return;

    const request: MaintenanceRequest = {
      id: `M-${generateId().substring(0, 4)}`,
      department: user?.jobTitle || 'General',
      machineName: newRequest.machineName!,
      issue: newRequest.issue!,
      priority: newRequest.priority as any,
      status: 'pending',
      date: new Date().toLocaleString(isAr ? 'ar-EG' : 'en-US'),
      isNew: true,
      isSeenBySection: true,
    };

    await saveMaintenanceRequest(request);
    soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);

    setShowModal(false);
    setNewRequest({ machineName: '', issue: '', priority: 'medium' });
  };

  const handleUpdateDetails = async (updatedRequest: MaintenanceRequest) => {
    const isNowCompleted = updatedRequest.isCompleted && selectedRequest?.status !== 'fixed';
    
    const finalRequest = {
      ...updatedRequest,
      status: updatedRequest.isCompleted ? 'fixed' : updatedRequest.status,
      isSeenBySection: updatedRequest.isCompleted ? false : updatedRequest.isSeenBySection
    };

    await saveMaintenanceRequest(finalRequest);
    
    if (isNowCompleted) {
      addNotification({
        commandId: 'maintenance_completed',
        title: { ar: 'تم الانتهاء من الصيانة', en: 'Maintenance Completed' },
        message: { 
          ar: `تم الانتهاء من صيانة ${finalRequest.machineName} في قسم ${finalRequest.department}`, 
          en: `Maintenance completed for ${finalRequest.machineName} in ${finalRequest.department}` 
        },
        type: 'success'
      });
    } else {
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    }
    
    setSelectedRequest(null);
  };

  const handleSelectRequest = async (request: MaintenanceRequest) => {
    const selectedRequest = request.isNew
      ? { ...request, isNew: false }
      : request;
    if (request.isNew) {
      try {
        await dbService.saveMaintenanceRequest(selectedRequest);
        emitDataUpdated('maintenanceRequests', selectedRequest);
        await refreshMaintenanceRequests();
      } catch (error) {
        console.error('Failed to mark maintenance request as seen:', error);
        toast.error(isAr ? 'تعذر تحديث علامة طلب الصيانة الجديد' : 'Could not update the new maintenance request indicator');
        return;
      }
    }
    setSelectedRequest(selectedRequest);
  };

  const getPriorityColor = (p: string) => {
    switch(p) {
      case 'high': return 'bg-red-100 text-red-600';
      case 'medium': return 'bg-orange-100 text-orange-600';
      default: return 'bg-blue-100 text-blue-600';
    }
  };

  const handleEmailRequest = (req: MaintenanceRequest) => {
    setEmailTargetRequest(req);
    setShowEmailSelection(true);
    setCustomEmail('');
    setEmailSelectionType('registered');
  };

  const proceedToEmailModal = () => {
    if (emailSelectionType === 'new' && !customEmail) {
      toast.error(isAr ? 'يرجى إدخال البريد الإلكتروني' : 'Please enter email address');
      return;
    }
    setShowEmailSelection(false);
    setShowEmailModal(true);
  };

  const confirmSendEmail = async (recipient: string, subject: string, body: string) => {
    if (!emailTargetRequest) return;
    
    setIsSendingEmail(emailTargetRequest.id);
    soundService.playActive();
    setShowEmailModal(false);

    const toastId = toast.loading(isAr ? 'جاري إرسال البريد الإلكتروني...' : 'Sending email...');

    try {
      const result = await sendAutomatedEmail({
        to: recipient,
        subject: subject,
        html: `<div dir="${isAr ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif;">${body.replace(/\n/g, '<br/>')}</div>`,
        category: 'maintenance'
      });

      if (result && result.success) {
        toast.success(isAr ? 'تم إرسال البريد الإلكتروني بنجاح' : 'Email sent successfully', { id: toastId });
      } else {
        toast.error(isAr ? 'فشل إرسال البريد الإلكتروني' : 'Failed to send email', { id: toastId });
      }
    } catch (error) {
      console.error('Error sending maintenance email:', error);
      toast.error(isAr ? 'حدث خطأ أثناء الإرسال' : 'Error occurred during sending', { id: toastId });
    } finally {
      setIsSendingEmail(null);
      setEmailTargetRequest(null);
    }
  };

  const allFilteredRequests = useMemo(() => maintenanceRequests.filter(r => {
    const deptMatch = isDept ? r.department === user.jobTitle : true;
    const statusMatch = statusFilter === 'all' ? true : r.status === statusFilter;
    const searchMatch = !searchTerm ? true : (
      r.machineName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.issue.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.department.toLowerCase().includes(searchTerm.toLowerCase())
    );
    const dateMatch = (!dateRange.from || r.date >= dateRange.from) && 
                      (!dateRange.to || r.date <= dateRange.to);
    return deptMatch && statusMatch && searchMatch && dateMatch;
  }), [maintenanceRequests, isDept, user.jobTitle, statusFilter, searchTerm, dateRange]);

  const maintenanceTableRef = useRef<HTMLDivElement>(null);
  const maintenanceToolbar = useTableToolbar({
    storageKey: 'maintenance',
    total: allFilteredRequests.length,
    tableRef: viewMode === 'table' ? maintenanceTableRef : undefined,
    enabled: !selectedRequest,
    resetKey: `${viewMode}-${statusFilter}-${searchTerm}`
  });
  const filteredRequests = maintenanceToolbar.slice(allFilteredRequests);

  const renderRequests = () => {
    if (filteredRequests.length === 0) {
      return (
        <div className="col-span-full py-24 text-center neu-flat rounded-[60px] border-4 border-dashed border-gray-300">
          <Hammer size={80} className="mx-auto text-gray-300 mb-6" />
          <h3 className="text-2xl font-black text-gray-400 uppercase tracking-tighter">{t('maintenance.noRequests')}</h3>
        </div>
      );
    }

    switch (viewMode) {
      case 'list':
        return (
          <div className="space-y-4 w-full">
            <AnimatePresence>
              {filteredRequests.map((req) => (
                <motion.div
                  layout
                  key={req.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  onClick={() => { void handleSelectRequest(req); }}
                  className="neu-flat p-4 rounded-2xl flex items-center justify-between gap-4 border border-white/40 cursor-pointer hover:scale-[1.01] transition-transform"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 neu-button rounded-xl flex items-center justify-center text-orange-500">
                      <Wrench size={18} />
                    </div>
                    <div>
                      <h3 className="font-black text-gray-700">{req.machineName}</h3>
                      <p className="text-[10px] text-gray-400 font-bold uppercase">{req.department}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <span className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest ${getPriorityColor(req.priority)}`}>
                      {t(`maintenance.${req.priority}`)}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-black uppercase ${
                        req.status === 'fixed' ? 'text-green-600' : 
                        req.status === 'rejected' ? 'text-red-600' : 'text-orange-600'
                      }`}>
                        {t(`maintenance.${req.status}`)}
                      </span>
                    </div>
                    <div className="text-[10px] text-gray-400 font-bold">{req.date}</div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        );

      case 'table':
        return (
          <div className="w-full overflow-x-auto neu-flat rounded-[30px] p-4">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('maintenance.id')}</th>
                  <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('maintenance.machine')}</th>
                  <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('maintenance.dept')}</th>
                  <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('maintenance.priority')}</th>
                  <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('maintenance.status')}</th>
                  <th className="p-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('maintenance.date')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((req) => (
                  <tr 
                    key={req.id} 
                    onClick={() => { void handleSelectRequest(req); }}
                    className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="p-4 text-xs font-black text-gray-500">{req.id}</td>
                    <td className="p-4 text-sm font-black text-gray-700">{req.machineName}</td>
                    <td className="p-4 text-xs font-bold text-gray-500">{req.department}</td>
                    <td className="p-4">
                      <span className={`px-2 py-1 rounded-full text-[8px] font-black uppercase ${getPriorityColor(req.priority)}`}>
                        {t(`maintenance.${req.priority}`)}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`text-[10px] font-black uppercase ${
                        req.status === 'fixed' ? 'text-green-600' : 
                        req.status === 'rejected' ? 'text-red-600' : 'text-orange-600'
                      }`}>
                        {t(`maintenance.${req.status}`)}
                      </span>
                    </td>
                    <td className="p-4 text-[10px] text-gray-400 font-bold">{req.date}</td>
                    <td className="p-4">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEmailRequest(req);
                        }}
                        className={`p-2 rounded-xl transition-all ${
                          isSendingEmail === req.id ? 'animate-spin text-blue-500' : 'neu-button text-blue-600 hover:scale-110'
                        }`}
                        title={isAr ? 'إرسال بالايميل' : 'Send by Email'}
                      >
                        {isSendingEmail === req.id ? <RefreshCw size={14} /> : <Mail size={14} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'icon':
        return (
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-4">
            {filteredRequests.map((req) => (
              <motion.div
                layout
                key={req.id}
                whileHover={{ scale: 1.1 }}
                onClick={() => { void handleSelectRequest(req); }}
                className={`neu-flat aspect-square rounded-2xl flex items-center justify-center cursor-pointer border border-white/40 relative ${
                  req.status === 'fixed' ? 'text-green-500' : 
                  req.status === 'rejected' ? 'text-red-500' : 'text-orange-500'
                }`}
                title={`${req.machineName} - ${req.issue}`}
              >
                <Wrench size={24} />
                {req.isNew && <div className="absolute top-1 right-1 w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />}
              </motion.div>
            ))}
          </div>
        );

      case 'compact':
        return (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filteredRequests.map((req) => (
              <motion.div
                layout
                key={req.id}
                onClick={() => { void handleSelectRequest(req); }}
                className="neu-flat p-4 rounded-3xl space-y-3 cursor-pointer border border-white/40 hover:scale-[1.02] transition-transform"
              >
                <div className="flex justify-between items-start">
                  <div className="w-8 h-8 neu-button rounded-xl flex items-center justify-center text-orange-500">
                    <Wrench size={16} />
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[7px] font-black uppercase ${getPriorityColor(req.priority)}`}>
                    {t(`maintenance.${req.priority}`)}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-black text-gray-700 truncate">{req.machineName}</h3>
                  <p className="text-[8px] text-gray-400 font-bold truncate">{req.department}</p>
                </div>
                <div className={`text-[8px] font-black uppercase text-center py-1 rounded-lg ${getStatusColorClass(req.status)}`}>
                  {t(`maintenance.${req.status}`)}
                </div>
              </motion.div>
            ))}
          </div>
        );

      default: // standard
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <AnimatePresence>
              {filteredRequests.map((req) => (
                <motion.div 
                  layout
                  key={req.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  onClick={() => { void handleSelectRequest(req); }}
                  className="neu-flat p-8 rounded-[40px] space-y-6 relative overflow-hidden group border border-white/40 cursor-pointer"
                >
                  {req.isNew && (
                    <div className="absolute top-0 right-0 bg-emerald-500 text-white text-[10px] font-black px-4 py-1 rounded-bl-2xl shadow-lg z-10 animate-pulse">
                      {t('maintenance.new')}
                    </div>
                  )}
                  <div className="flex justify-between items-start">
                    <div className="w-14 h-14 neu-button rounded-2xl flex items-center justify-center text-orange-500 shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)]">
                      <Wrench size={28} />
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <span className={`px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${getPriorityColor(req.priority)} shadow-sm`}>
                        {t(`maintenance.${req.priority}`)}
                      </span>
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-tighter">{req.department}</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xl font-black text-gray-700 leading-tight">{req.machineName}</h3>
                    <div className="neu-inset p-4 rounded-2xl bg-white/30">
                      <p className="text-xs font-bold text-gray-600 leading-relaxed italic">
                        "{req.issue}"
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                    <div className="flex items-center gap-2 text-gray-400 font-bold text-[10px]">
                      <Clock size={14} />
                      <span>{req.date}</span>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEmailRequest(req);
                        }}
                        className={`p-2 rounded-xl transition-all ${
                          isSendingEmail === req.id ? 'animate-spin text-blue-500' : 'neu-button text-blue-600 hover:scale-110'
                        }`}
                        title={isAr ? 'إرسال بالايميل' : 'Send by Email'}
                      >
                        {isSendingEmail === req.id ? <RefreshCw size={14} /> : <Mail size={14} />}
                      </button>
                      <span className={`text-[10px] font-black uppercase tracking-widest ${
                        req.status === 'fixed' ? 'text-green-600' : 
                        req.status === 'rejected' ? 'text-red-600' : 'text-orange-600 animate-pulse'
                      }`}>
                        {t(`maintenance.${req.status}`)}
                      </span>
                      {req.status === 'fixed' ? <CheckCircle size={16} className="text-green-500" /> : <Clock size={16} className="text-orange-500" />}
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        );
    }
  };

  return (
    <div className="space-y-8">
      <div ref={maintenanceTableRef} className="min-h-[400px]">
        {renderRequests()}
      </div>

      {/* New Request Modal */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-50 p-4 backdrop-blur-sm overflow-y-auto pt-10">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: -20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: -20 }}
              className="neu-flat w-full max-w-lg rounded-[50px] p-12 bg-white mb-10"
            >
              <h2 className="text-3xl font-black text-gray-700 mb-10 flex items-center gap-4">
                <Plus className="text-orange-500" /> {t('maintenance.title')}
              </h2>
              <form onSubmit={handleSave} className="space-y-8">
                <div className="space-y-4">
                  <label className="text-xs font-black text-gray-400 px-2 uppercase tracking-widest">{t('maintenance.machineName')}</label>
                  <input
                    autoFocus
                    className="w-full p-5 neu-inset rounded-2xl outline-none text-lg font-bold text-gray-700 border-none"
                    value={newRequest.machineName || ''}
                    onChange={e => setNewRequest({...newRequest, machineName: e.target.value})}
                    required
                  />
                </div>

                <div className="space-y-4">
                  <label className="text-xs font-black text-gray-400 px-2 uppercase tracking-widest">{t('maintenance.issue')}</label>
                  <textarea
                    rows={3}
                    className="w-full p-5 neu-inset rounded-2xl outline-none text-lg font-bold text-gray-700 border-none resize-none"
                    value={newRequest.issue || ''}
                    onChange={e => setNewRequest({...newRequest, issue: e.target.value})}
                    required
                  />
                </div>

                <div className="space-y-4">
                  <label className="text-xs font-black text-gray-400 px-2 uppercase tracking-widest">{t('maintenance.priority')}</label>
                  <div className="flex gap-4">
                    {(['low', 'medium', 'high'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setNewRequest({...newRequest, priority: p})}
                        className={`flex-1 p-4 rounded-2xl text-[10px] font-black uppercase transition-all ${
                          newRequest.priority === p 
                            ? 'neu-inset text-orange-600 scale-95 border-2 border-orange-200' 
                            : 'neu-button text-gray-400'
                        }`}
                      >
                        {t(`maintenance.${p}`)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-6 pt-6">
                  <button type="submit" className="flex-1 p-6 neu-button rounded-[24px] text-orange-600 font-black text-xl active:scale-95 transition-all">
                    {t('maintenance.submit')}
                  </button>
                  <button type="button" onClick={() => setShowModal(false)} className="flex-1 p-6 neu-button rounded-[24px] text-gray-400 font-black text-xl active:scale-95 transition-all">
                    {t('maintenance.cancel')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Detailed Request Modal */}
      <AnimatePresence>
        {selectedRequest && (
          <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-50 p-4 backdrop-blur-sm overflow-y-auto pt-10">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: -20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: -20 }}
              className="neu-flat w-full max-w-2xl rounded-[50px] p-10 bg-white mb-10"
            >
              <div className="flex justify-between items-center mb-8">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 neu-button rounded-2xl flex items-center justify-center text-orange-500">
                    <Wrench size={24} />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black text-gray-700 leading-none">{t('maintenance.details')}</h2>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-1">{selectedRequest.id}</p>
                  </div>
                </div>
                <button onClick={() => setSelectedRequest(null)} className="neu-button p-3 rounded-2xl text-gray-400 hover:text-red-500">
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <DetailItem icon={<Hammer size={16} />} label={t('maintenance.department')} value={selectedRequest.department} />
                <DetailItem icon={<Calendar size={16} />} label={t('maintenance.requestDate')} value={selectedRequest.date} />
                <DetailItem icon={<Wrench size={16} />} label={t('maintenance.machine')} value={selectedRequest.machineName} />
                <DetailItem icon={<AlertCircle size={16} />} label={t('maintenance.issue')} value={selectedRequest.issue} />
              </div>

              <div className="mt-10 pt-10 border-t border-gray-200 space-y-8">
                <h3 className="text-lg font-black text-gray-600 flex items-center gap-2">
                  <FileText className="text-blue-500" /> {t('maintenance.log')}
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 px-2 uppercase tracking-widest">{t('maintenance.endDate')}</label>
                    <input 
                      type="date"
                      className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700"
                      value={selectedRequest.endDate || ''}
                      onChange={e => setSelectedRequest({...selectedRequest, endDate: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 px-2 uppercase tracking-widest">{t('maintenance.performedBy')}</label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        className="w-full p-4 pl-12 neu-inset rounded-2xl outline-none font-bold text-gray-700"
                        value={selectedRequest.performedBy || ''}
                        onChange={e => setSelectedRequest({...selectedRequest, performedBy: e.target.value})}
                        placeholder={t('maintenance.technicianName')}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 px-2 uppercase tracking-widest">{t('maintenance.issueCause')}</label>
                  <textarea 
                    rows={2}
                    className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 resize-none"
                    value={selectedRequest.issueCause || ''}
                    onChange={e => setSelectedRequest({...selectedRequest, issueCause: e.target.value})}
                    placeholder={t('maintenance.causePlaceholder')}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 px-2 uppercase tracking-widest">{t('maintenance.materialsUsed')}</label>
                  <textarea 
                    rows={2}
                    className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 resize-none"
                    value={selectedRequest.materialsUsed || ''}
                    onChange={e => setSelectedRequest({...selectedRequest, materialsUsed: e.target.value})}
                    placeholder={t('maintenance.partsPlaceholder')}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 px-2 uppercase tracking-widest">{t('maintenance.receivedBy')}</label>
                    <div className="relative">
                      <UserCheck className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        className="w-full p-4 pl-12 neu-inset rounded-2xl outline-none font-bold text-gray-700"
                        value={selectedRequest.receivedBy || ''}
                        onChange={e => setSelectedRequest({...selectedRequest, receivedBy: e.target.value})}
                        placeholder={t('maintenance.receiverPlaceholder')}
                      />
                    </div>
                  </div>
                  <div className="flex items-end">
                    <button 
                      onClick={() => setSelectedRequest({...selectedRequest, isCompleted: !selectedRequest.isCompleted})}
                      className={`w-full p-4 rounded-2xl flex items-center justify-center gap-3 font-black transition-all ${
                        selectedRequest.isCompleted 
                          ? 'bg-green-500 text-white shadow-lg shadow-green-200' 
                          : 'neu-button text-gray-400'
                      }`}
                    >
                      <CheckCircle2 size={20} />
                      {t('maintenance.completed')}
                    </button>
                  </div>
                </div>

                <div className="flex gap-6 pt-6">
                  <button 
                    onClick={() => handleUpdateDetails(selectedRequest)}
                    className="flex-1 p-6 bg-blue-600 text-white rounded-[24px] font-black text-xl shadow-xl shadow-blue-200 flex items-center justify-center gap-3 active:scale-95 transition-all"
                  >
                    <Save size={24} />
                    {t('maintenance.saveDetails')}
                  </button>
                  {isAdmin && selectedRequest.status === 'pending' && (
                    <button 
                      onClick={() => handleUpdateDetails({...selectedRequest, status: 'rejected'})}
                      className="p-6 neu-button rounded-[24px] text-red-500 font-black text-xl active:scale-95 transition-all"
                    >
                      {t('maintenance.reject')}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Email Selection Modal */}
      <AnimatePresence>
        {showEmailSelection && (
          <div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[60] p-4 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="neu-flat w-full max-w-md rounded-[40px] p-8 bg-white space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black text-gray-700">
                  {isAr ? 'إرسال طلب الصيانة' : 'Send Maintenance Request'}
                </h3>
                <button onClick={() => setShowEmailSelection(false)} className="p-2 neu-button rounded-xl text-gray-400">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4">
                <button
                  onClick={() => setEmailSelectionType('registered')}
                  className={`w-full p-4 rounded-2xl flex items-center justify-between transition-all ${
                    emailSelectionType === 'registered' ? 'neu-inset text-blue-600' : 'neu-button text-gray-500'
                  }`}
                >
                  <div className="flex flex-col items-start">
                    <span className="font-black text-xs">{isAr ? 'المدير المسجل' : 'Registered Manager'}</span>
                    <span className="text-[10px] opacity-60 font-bold">{settings.maintenanceManagerEmail || t('noEmailSet')}</span>
                  </div>
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${emailSelectionType === 'registered' ? 'border-blue-600' : 'border-gray-300'}`}>
                    {emailSelectionType === 'registered' && <div className="w-2 h-2 bg-blue-600 rounded-full" />}
                  </div>
                </button>

                <button
                  onClick={() => setEmailSelectionType('new')}
                  className={`w-full p-4 rounded-2xl flex items-center justify-between transition-all ${
                    emailSelectionType === 'new' ? 'neu-inset text-blue-600' : 'neu-button text-gray-500'
                  }`}
                >
                  <div className="flex flex-col items-start">
                    <span className="font-black text-xs">{isAr ? 'بريد إلكتروني جديد' : 'New Email Address'}</span>
                  </div>
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${emailSelectionType === 'new' ? 'border-blue-600' : 'border-gray-300'}`}>
                    {emailSelectionType === 'new' && <div className="w-2 h-2 bg-blue-600 rounded-full" />}
                  </div>
                </button>

                {emailSelectionType === 'new' && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                    <input
                      type="email"
                      value={customEmail}
                      onChange={(e) => setCustomEmail(e.target.value)}
                      placeholder={isAr ? 'أدخل البريد الإلكتروني...' : 'Enter email address...'}
                      className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700 text-xs"
                    />
                  </motion.div>
                )}
              </div>

              <button
                onClick={proceedToEmailModal}
                className="w-full py-4 neu-button rounded-2xl text-blue-600 font-black text-xs flex items-center justify-center gap-2"
              >
                <Mail size={16} /> {isAr ? 'متابعة' : 'Continue'}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Email Modal */}
      {showEmailModal && emailTargetRequest && (
        <EmailModal
          isOpen={showEmailModal}
          onClose={() => setShowEmailModal(false)}
          onSend={confirmSendEmail}
          initialRecipient={emailSelectionType === 'registered' ? settings.maintenanceManagerEmail : customEmail}
          subject={isAr ? `طلب صيانة #${emailTargetRequest.id}` : `Maintenance Request #${emailTargetRequest.id}`}
          attachmentName={`maintenance_request_${emailTargetRequest.id}.pdf`}
        />
      )}
    </div>
  );
};

const DetailItem: React.FC<{ icon: React.ReactNode, label: string, value: string }> = ({ icon, label, value }) => (
  <div className="flex items-center gap-4 p-4 neu-inset rounded-2xl">
    <div className="text-gray-400">{icon}</div>
    <div>
      <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1">{label}</p>
      <p className="text-sm font-black text-gray-700 leading-none">{value}</p>
    </div>
  </div>
);

const ViewButton: React.FC<{ active: boolean, onClick: () => void, icon: React.ReactNode, label: string }> = ({ active, onClick, icon, label }) => (
  <button
    onClick={onClick}
    title={label}
    className={`p-2 rounded-xl transition-all ${
      active ? 'neu-button text-orange-600' : 'text-gray-400 hover:text-gray-600'
    }`}
  >
    {icon}
  </button>
);

export default Maintenance;
