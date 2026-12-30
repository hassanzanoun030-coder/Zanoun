
import React, { useState, useEffect, useMemo } from 'react';
import SubHeaderAddButton from '../components/common/SubHeaderAddButton';
import { useApp, useAppData } from '../AppContext';
import ManagerEmailToggle from '../components/ManagerEmailToggle';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  UserPlus, 
  Plus,
  Shield, 
  ShieldCheck, 
  Trash2, 
  UserCheck, 
  DollarSign,
  Lock, 
  Settings,
  Eye,
  ShoppingCart,
  Package,
  ShoppingBag,
  ClipboardList,
  ArrowRight,
  LayoutDashboard,
  LayoutGrid,
  Coins,
  Contact2,
  Users,
  BarChart3,
  Wrench,
  Settings as SettingsIcon,
  Mail,
  PenTool,
  FileText
} from 'lucide-react';
import { User, UserRole, UserPermissions, PermissionLevel } from '../types';
import { dbService } from '../dbService';
import { generateId } from '../utils';
import { toast } from 'sonner';

const UsersManager: React.FC = () => {
  const { user: currentUser, settings, refreshUsers, setActiveTab, setSubHeaderContent, confirm, saveUser, deleteUser, updateSettings } = useApp();
  const { users, sections } = useAppData();
  const isAr = settings.language === 'ar';
  const isServerRuntime = typeof window !== 'undefined' && (
    window.location.pathname === '/server' ||
    new URLSearchParams(window.location.search).get('mode') === 'server'
  );
  const hideClientSettings = Boolean(settings.isServerLinked && !isServerRuntime);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<Partial<User> | null>(null);

  const defaultPermissions: UserPermissions = {
    pos: 'full',
    orders: 'full',
    purchases: 'full',
    purchasing: 'full',
    inventory: 'full',
    finishedProducts: 'full',
    costs: 'full',
    employees: 'full',
    clients: 'full',
    customers: 'full',
    reports: 'full',
    maintenance: 'full',
    settings: 'full',
    sales: 'full',
    salesReps: 'full',
    invoices: 'full',
    signatures: 'full',
    messages: 'full',
    quotations: 'full',
    sectionPermissions: {}
  };

  const modules = [
    { id: 'sales', labelAr: 'قائمة المتابعة', labelEn: 'Dashboard', icon: LayoutDashboard },
    { id: 'pos', labelAr: 'أقسام الإنتاج', labelEn: 'Production Sections', icon: LayoutGrid },
    { id: 'orders', labelAr: 'أوامر التشغيل', labelEn: 'Production Orders', icon: ClipboardList },
    { id: 'quotations', labelAr: 'عروض اسعار', labelEn: 'Quotations', icon: PenTool },
    { id: 'purchases', labelAr: 'توريد خامات', labelEn: 'Raw Material Supply', icon: ShoppingBag },
    { id: 'purchasing', labelAr: 'إدارة المشتريات', labelEn: 'Purchasing Management', icon: ShoppingCart },
    { id: 'inventory', labelAr: 'مخزن الخامات', labelEn: 'Raw Materials Store', icon: Package },
    { id: 'finishedProducts', labelAr: 'مخزن المنتجات', labelEn: 'Products Store', icon: Package },
    { id: 'costs', labelAr: 'التكاليف', labelEn: 'Costs', icon: Coins },
    { id: 'employees', labelAr: 'الموظفين', labelEn: 'Staff', icon: Contact2 },
    { id: 'salesReps', labelAr: 'مناديب المبيعات', labelEn: 'Sales Representatives', icon: UserPlus },
    { id: 'clients', labelAr: 'الموردين', labelEn: 'Suppliers', icon: Users },
    { id: 'customers', labelAr: 'العملاء', labelEn: 'Customers', icon: UserCheck },
    { id: 'reports', labelAr: 'تقارير الإنتاج', labelEn: 'Production Reports', icon: BarChart3 },
    { id: 'invoices', labelAr: 'الفواتير', labelEn: 'Invoices', icon: FileText },
    { id: 'maintenance', labelAr: 'الصيانة', labelEn: 'Maintenance', icon: Wrench },
    { id: 'signatures', labelAr: 'التواقيع', labelEn: 'Signatures', icon: PenTool },
    { id: 'messages', labelAr: 'الرسائل', labelEn: 'Messages', icon: Mail },
    { id: 'settings', labelAr: 'الإعدادات', labelEn: 'Settings', icon: SettingsIcon },
  ];

  const jobTitles = useMemo(() => {
    const fixedRoles = [
      { id: 'fixed-general', labelAr: 'المدير العام', labelEn: 'General Manager' },
      { id: 'fixed-executive', labelAr: 'المدير التنفيذي', labelEn: 'Executive Manager' },
      { id: 'fixed-planning', labelAr: 'مدير التخطيط', labelEn: 'Planning Manager' },
      { id: 'fixed-financial', labelAr: 'المدير المالي', labelEn: 'Financial Manager' },
      { id: 'fixed-accounts', labelAr: 'مدير الحسابات', labelEn: 'Accounts Manager' },
      { id: 'fixed-cost', labelAr: 'محاسب التكاليف', labelEn: 'Cost Accountant' },
      { id: 'fixed-purchasing', labelAr: 'مدير المشتريات', labelEn: 'Purchasing Manager' },
      { id: 'fixed-warehouse', labelAr: 'مدير المخزن', labelEn: 'Warehouse Manager' },
      { id: 'fixed-sales', labelAr: 'مدير المبيعات', labelEn: 'Sales Manager' },
      { id: 'fixed-maintenance', labelAr: 'مدير الصيانة', labelEn: 'Maintenance Manager' },
      { id: 'fixed-hr', labelAr: 'مدير الموارد البشرية', labelEn: 'HR Manager' },
      { id: 'fixed-production', labelAr: 'مدير الإنتاج', labelEn: 'Production Manager' },
    ];

    const customRoles = (settings.customManagers || []).map(m => ({
      id: m.id,
      labelAr: m.role,
      labelEn: m.role
    }));

    return [...fixedRoles, ...customRoles];
  }, [settings.customManagers]);

  useEffect(() => {
    if (currentUser?.role === 'hassan') {
      setSubHeaderContent(
        <div className="flex flex-wrap items-center justify-between gap-4 flex-1">
          {!hideClientSettings && (
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setActiveTab('settings')}
                className="neu-button p-2 rounded-xl text-blue-500 hover:scale-110 active:scale-95 transition-all"
                title={isAr ? 'العودة للإعدادات' : 'Back to Settings'}
              >
                <ArrowRight size={16} className={isAr ? "" : "rotate-180"} />
              </button>
            </div>
          )}
          <SubHeaderAddButton
            type="button"
            onClick={() => {
              setEditingUser({ 
                role: 'manager', 
                permissions: { ...defaultPermissions } 
              });
              setShowModal(true);
            }}
            className="fc-filter-add-button neu-button rounded-xl text-blue-600 font-black"
            title={isAr ? 'إضافة مستخدم' : 'Add User'}
            aria-label={isAr ? 'إضافة مستخدم' : 'Add User'}
          >
            <Plus size={14} />
          </SubHeaderAddButton>
        </div>
      );
    }
    return () => setSubHeaderContent(null);
  }, [isAr, currentUser, setSubHeaderContent, setActiveTab, hideClientSettings]);

  if (currentUser?.role !== 'hassan') {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="neu-flat p-12 rounded-[40px] text-center space-y-4">
          <Shield className="mx-auto text-red-500" size={64} />
          <h1 className="text-2xl font-black text-gray-700">{isAr ? 'وصول مرفوض' : 'Access Denied'}</h1>
          <p className="text-gray-400">{isAr ? 'هذه الصفحة مخصصة للمدير العام فقط' : 'This page is for Super User only'}</p>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser?.username) return;

    let permissions = editingUser.permissions || { ...defaultPermissions };

    // فرض صلاحيات معينة لمدير توريد الخامات
    if (editingUser.role === 'purchases_manager') {
      permissions = {
        ...defaultPermissions,
        pos: 'none',
        orders: 'none',
        purchases: 'full',
        purchasing: 'none',
        inventory: 'none',
        finishedProducts: 'none',
        costs: 'none',
        employees: 'none',
        clients: 'none',
        customers: 'none',
        reports: 'none',
        maintenance: 'none',
        settings: 'none',
        sales: 'none',
        salesReps: 'none',
        invoices: 'none',
        signatures: 'none',
        messages: 'none',
        quotations: 'none'
      };
    }

    const jobTitle = editingUser.jobTitle || '';
    
    // Inherit signature if jobTitle matches a manager card
    let signature = editingUser.signature;
    if (!signature && jobTitle) {
      // Check fixed managers
      const fixedManagers = [
        { role: isAr ? 'المدير العام' : 'General Manager', sig: settings.generalManagerSignature },
        { role: isAr ? 'المدير التنفيذي' : 'Executive Manager', sig: settings.executiveManagerSignature },
        { role: isAr ? 'مدير التخطيط' : 'Planning Manager', sig: settings.planningManagerSignature },
        { role: isAr ? 'المدير المالي' : 'Financial Manager', sig: settings.financialManagerSignature },
        { role: isAr ? 'مدير الحسابات' : 'Accounts Manager', sig: settings.accountsManagerSignature },
        { role: isAr ? 'محاسب التكاليف' : 'Cost Accountant', sig: settings.costAccountantSignature },
        { role: isAr ? 'مدير المشتريات' : 'Purchasing Manager', sig: settings.purchasingManagerSignature },
        { role: isAr ? 'مدير المخزن' : 'Warehouse Manager', sig: settings.warehouseManagerSignature },
        { role: isAr ? 'مدير المبيعات' : 'Sales Manager', sig: settings.salesManagerSignature },
        { role: isAr ? 'مدير الصيانة' : 'Maintenance Manager', sig: settings.maintenanceManagerSignature },
        { role: isAr ? 'مدير الموارد البشرية' : 'HR Manager', sig: settings.hrManagerSignature },
        { role: isAr ? 'مدير الإنتاج' : 'Production Manager', sig: settings.productionManagerSignature },
      ];

      const matchingFixed = fixedManagers.find(m => m.role === jobTitle);
      if (matchingFixed?.sig) {
        signature = matchingFixed.sig;
      } else {
        // Check custom managers
        const matchingCustom = (settings.customManagers || []).find(m => m.role === jobTitle);
        if (matchingCustom?.signature) {
          signature = matchingCustom.signature;
        }
      }
    }

    const userToSave: User = {
      id: editingUser.id || `u-${generateId()}`,
      username: editingUser.username!,
      password: editingUser.password,
      passwordHash: editingUser.passwordHash,
      role: (editingUser.role as UserRole) || 'manager',
      jobTitle: jobTitle,
      permissions: permissions,
      canExport: editingUser.canExport !== false,
      canPrint: editingUser.canPrint !== false,
      signature: signature
    };

    await saveUser(userToSave);
    await refreshUsers();
    setShowModal(false);
    setEditingUser(null);
    toast.success(isAr ? 'تم حفظ بيانات المستخدم بنجاح' : 'User data saved successfully');
  };

  const setPermission = (key: keyof UserPermissions, level: PermissionLevel) => {
    if (!editingUser) return;
    const currentPermissions = editingUser.permissions || { ...defaultPermissions };

    setEditingUser({
      ...editingUser,
      permissions: {
        ...currentPermissions,
        [key]: level
      }
    });
  };

  const PermissionSelector = ({ icon: Icon, label, pKey }: any) => {
    const currentLevel = editingUser?.permissions?.[pKey as keyof UserPermissions] || 'none';
    
    return (
      <div className="neu-flat p-4 rounded-3xl space-y-3">
        <div className="flex items-center gap-3 text-gray-700">
          <div className="p-2 neu-button rounded-xl text-blue-500">
            <Icon size={16} />
          </div>
          <span className="text-xs font-black uppercase tracking-tight">{label}</span>
        </div>
        
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'full', labelAr: 'كاملة', labelEn: 'Full', color: 'text-emerald-600 bg-emerald-50' },
            { id: 'view', labelAr: 'عرض', labelEn: 'View', color: 'text-blue-600 bg-blue-50' },
            { id: 'none', labelAr: 'منع', labelEn: 'None', color: 'text-gray-400 bg-gray-50' }
          ].map(level => (
            <button
              key={level.id}
              type="button"
              onClick={() => setPermission(pKey, level.id as PermissionLevel)}
              className={`py-2 rounded-xl text-[10px] font-black transition-all ${
                currentLevel === level.id 
                  ? `${level.color} neu-inset scale-95 ring-1 ring-current/20` 
                  : 'neu-button text-gray-400 opacity-60 hover:opacity-100'
              }`}
            >
              {isAr ? level.labelAr : level.labelEn}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        <AnimatePresence>
          {users.map(u => (
            <motion.div
              layout
              key={u.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="neu-flat p-8 rounded-[40px] space-y-6 relative overflow-hidden group"
            >
              <div className="flex justify-between items-start relative z-10">
                <div className="w-16 h-16 neu-button rounded-2xl flex items-center justify-center text-blue-500 shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05)]">
                  {u.role === 'hassan' ? <ShieldCheck size={32} /> : u.role === 'purchases_manager' ? <ShoppingBag size={32} /> : <UserCheck size={32} />}
                </div>
                <div className="flex gap-2">
                  {u.role !== 'hassan' && (
                    <>
                      <ManagerEmailToggle size={18} />
                      <button 
                        onClick={() => { setEditingUser(u); setShowModal(true); }}
                        className="neu-button p-2 rounded-xl text-gray-400 hover:text-blue-500"
                      >
                        <Settings size={18} />
                      </button>
                      <button 
                        onClick={async () => {
                          const confirmed = await confirm({
                            title: isAr ? 'حذف مستخدم' : 'Delete User',
                            message: isAr ? 'هل أنت متأكد من حذف هذا المستخدم؟' : 'Are you sure you want to delete this user?',
                            type: 'danger'
                          });

                          if (confirmed) {
                            await deleteUser(u.id);
                            await refreshUsers();
                            toast.success(isAr ? 'تم حذف المستخدم بنجاح' : 'User deleted successfully');
                          }
                        }}
                        className="neu-button p-2 rounded-xl text-red-500"
                      >
                        <Trash2 size={18} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-2xl font-black text-gray-700">{u.username}</h3>
                <p className="text-sm font-bold text-blue-500 uppercase tracking-widest">
                  {isAr ? (u.role === 'purchases_manager' ? 'مدير التوريد' : u.role === 'manager' ? 'مدير قسم' : u.role) : u.role}
                </p>
                {u.jobTitle && <p className="text-xs text-gray-400 font-bold">{isAr ? 'الوظيفة:' : 'Job Title:'} {u.jobTitle}</p>}
              </div>

              <div className="pt-4 border-t border-gray-200 space-y-3">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{isAr ? 'الصلاحيات النشطة' : 'Active Permissions'}</p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(u.permissions).map(([key, level]) => {
                    if (level === 'none') return null;
                    const mod = modules.find(m => m.id === key);
                    if (!mod) return null;
                    return (
                      <span 
                        key={`user-${key}`}
                        className={`px-2 py-1 rounded-lg text-[8px] font-black uppercase tracking-tighter ${
                          level === 'full' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-blue-50 text-blue-600 border border-blue-100'
                        }`}
                      >
                        {isAr ? mod.labelAr : mod.labelEn} ({level === 'full' ? (isAr ? 'كاملة' : 'FULL') : (isAr ? 'عرض' : 'VIEW')})
                      </span>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-gray-900/40 flex items-start justify-center z-[9999] p-4 overflow-y-auto pt-10">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0, y: -20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className="neu-flat w-full max-w-2xl rounded-[50px] p-12 overflow-y-auto max-h-[90vh] scrollbar-right bg-white mb-10"
          >
            <h2 className="text-3xl font-black text-gray-700 mb-10 flex items-center gap-4">
              <UserPlus className="text-blue-500" /> {isAr ? 'إعدادات المستخدم' : 'User Setup'}
            </h2>
            
            <form onSubmit={handleSave} className="space-y-10">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-3">
                  <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'اسم المستخدم' : 'Username'}</label>
                  <input
                    className="w-full p-5 neu-inset rounded-2xl outline-none text-lg font-bold text-gray-700 border-none"
                    value={editingUser?.username || ''}
                    onChange={e => setEditingUser({...editingUser, username: e.target.value})}
                    required
                  />
                </div>
                <div className="space-y-3">
                  <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'الوظيفة' : 'Job Title'}</label>
                  <select
                    className="w-full p-5 neu-inset rounded-2xl outline-none text-lg font-bold text-gray-700 appearance-none bg-transparent border-none"
                    value={editingUser?.jobTitle || ''}
                    onChange={e => setEditingUser({...editingUser, jobTitle: e.target.value})}
                  >
                    <option value="">{isAr ? 'غير محدد' : 'None'}</option>
                    {jobTitles.map(jt => (
                      <option key={jt.id} value={isAr ? jt.labelAr : jt.labelEn}>{isAr ? jt.labelAr : jt.labelEn}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-3">
                  <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'كلمة المرور المؤقتة' : 'Temp Password'}</label>
                  <div className="relative">
                    <input
                      type="text"
                      className="w-full p-5 neu-inset rounded-2xl outline-none text-lg font-bold text-gray-700 border-none"
                      value={settings.defaultTempPassword || '12345'}
                      onChange={async (e) => {
                        const newPass = e.target.value;
                        updateSettings({ ...settings, defaultTempPassword: newPass });
                      }}
                    />
                    <Lock className="absolute right-5 top-5 text-gray-300" size={20} />
                  </div>
                </div>
                <div className="space-y-3">
                  <label className="text-xs font-black text-gray-400 uppercase px-2">{isAr ? 'نوع الصلاحية' : 'Role Type'}</label>
                  <select
                    className="w-full p-5 neu-inset rounded-2xl outline-none text-lg font-bold text-blue-500 appearance-none bg-transparent border-none"
                    value={editingUser?.role || 'manager'}
                    onChange={e => {
                      const newRole = e.target.value as UserRole;
                      let newPermissions = editingUser?.permissions;
                      if (newRole === 'purchases_manager') {
                        newPermissions = {
                          ...defaultPermissions,
                          pos: 'none',
                          orders: 'none',
                          purchases: 'full',
                          purchasing: 'none',
                          inventory: 'none',
                          finishedProducts: 'none',
                          costs: 'none',
                          employees: 'none',
                          clients: 'none',
                          customers: 'none',
                          reports: 'none',
                          maintenance: 'none',
                          settings: 'none',
                          sales: 'none',
                          salesReps: 'none',
                          invoices: 'none',
                          signatures: 'none',
                          messages: 'none',
                          quotations: 'none'
                        };
                      }
                      setEditingUser({...editingUser, role: newRole, permissions: newPermissions});
                    }}
                  >
                    <option value="manager">{isAr ? 'مدير قسم' : 'Dept Manager'}</option>
                    <option value="purchases_manager">{isAr ? 'مدير التوريد' : 'Supply Manager'}</option>
                    <option value="admin">{isAr ? 'مسؤول إداري' : 'Admin Officer'}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-6">
                <h3 className="text-lg font-black text-gray-700 border-b border-gray-200 pb-2">{isAr ? 'تخصيص المهام والصلاحيات' : 'Define Tasks & Permissions'}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {modules.map(mod => (
                    <PermissionSelector 
                      key={mod.id}
                      icon={mod.icon}
                      label={isAr ? mod.labelAr : mod.labelEn}
                      pKey={mod.id}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-lg font-black text-gray-700 border-b border-gray-200 pb-2">{isAr ? 'صلاحيات الملفات' : 'File Permissions'}</h3>
                <div className="flex flex-wrap gap-6 text-sm font-bold text-gray-700">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editingUser?.canExport !== false}
                      onChange={e => setEditingUser({ ...editingUser, canExport: e.target.checked })}
                    />
                    {isAr ? 'السماح بالتصدير' : 'Allow export'}
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editingUser?.canPrint !== false}
                      onChange={e => setEditingUser({ ...editingUser, canPrint: e.target.checked })}
                    />
                    {isAr ? 'السماح بالطباعة' : 'Allow printing'}
                  </label>
                </div>
              </div>

              {/* Section Permissions */}
              {sections && sections.length > 0 && (
                <div className="space-y-6">
                  <h3 className="text-lg font-black text-gray-700 border-b border-gray-200 pb-2">{isAr ? 'صلاحيات دخول الأقسام' : 'Department Access Permissions'}</h3>
                  <p className="text-xs text-gray-400 font-bold">{isAr ? 'حدد صلاحيات الوصول لكل قسم من الأقسام' : 'Define access permissions for each department'}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {sections.map(section => {
                      const sectionPermissions = editingUser?.permissions?.sectionPermissions || {};
                      const currentLevel = sectionPermissions[section.id] || 'none';
                      
                      return (
                        <div key={section.id} className="neu-flat p-4 rounded-3xl space-y-3">
                          <div className="flex items-center gap-2 text-gray-700 text-sm font-black">
                            <span className="w-10 h-10 neu-button rounded-xl flex items-center justify-center text-blue-500 text-xs font-black">
                              {section.name.substring(0, 2).toUpperCase()}
                            </span>
                            <span className="flex-1 truncate">{isAr ? section.nameAr || section.name : section.nameEn || section.name}</span>
                          </div>
                          
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: 'full', labelAr: 'كاملة', labelEn: 'Full', color: 'text-emerald-600 bg-emerald-50' },
                              { id: 'view', labelAr: 'عرض', labelEn: 'View', color: 'text-blue-600 bg-blue-50' },
                              { id: 'none', labelAr: 'منع', labelEn: 'None', color: 'text-gray-400 bg-gray-50' }
                            ].map(level => (
                              <button
                                key={level.id}
                                type="button"
                                onClick={() => {
                                  if (!editingUser) return;
                                  const currentPerms = editingUser.permissions || { ...defaultPermissions };
                                  const sectionPerms = currentPerms.sectionPermissions || {};
                                  
                                  setEditingUser({
                                    ...editingUser,
                                    permissions: {
                                      ...currentPerms,
                                      sectionPermissions: {
                                        ...sectionPerms,
                                        [section.id]: level.id as PermissionLevel
                                      }
                                    }
                                  });
                                }}
                                className={`py-2 rounded-xl text-[10px] font-black transition-all ${
                                  currentLevel === level.id 
                                    ? `${level.color} neu-inset scale-95 ring-1 ring-current/20` 
                                    : 'neu-button text-gray-400 opacity-60 hover:opacity-100'
                                }`}
                              >
                                {isAr ? level.labelAr : level.labelEn}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex gap-6 pt-6">
                <button type="submit" className="flex-1 p-6 neu-button rounded-[24px] text-blue-600 font-black text-xl hover:scale-105 transition-transform">{isAr ? 'حفظ البيانات' : 'Save User'}</button>
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 p-6 neu-button rounded-[24px] text-gray-400 font-black text-xl hover:scale-105 transition-transform">{isAr ? 'إلغاء' : 'Cancel'}</button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default UsersManager;
