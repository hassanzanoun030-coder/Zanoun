import React, { useState, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import { useApp, useAppData } from '../AppContext';
import { Phone, Mail, Edit3, Trash2, UserCheck, Users, User, FileText } from 'lucide-react';
import { Client } from '../types';
import { dbService } from '../dbService';
import { generateId } from '../utils';
import { reportingService } from '../services/reportingService';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { GenericListHeader, GenericListContent, ViewMode, Column } from '../components/common/GenericList';
import { groupDuplicateCustomers, normalizeCustomerName, type CustomerRecordGroup } from '../src/lib/customerRecords';

const Customers: React.FC = () => {
  const { settings, refreshClients, setSubHeaderContent, setSubHeaderActions, confirm, setCustomerToViewOrders, setCustomerToViewQuotations, user } = useApp();
  const { clients, operationOrders, quotations } = useAppData();
  const [showModal, setShowModal] = useState(false);
  const [editingClient, setEditingClient] = useState<(Partial<Client> & { duplicateIds?: string[] }) | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const viewMode: ViewMode = 'icon';
  const isAr = settings.language === 'ar';

  const orderCountsByClient = useMemo(() => {
    const counts = new Map<string, number>();
    operationOrders.forEach(order => {
      const key = normalizeCustomerName(order.clientName || '');
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [operationOrders]);

  const quotationCountsByClient = useMemo(() => {
    const counts = new Map<string, number>();
    quotations.forEach(quotation => {
      const key = normalizeCustomerName(quotation.clientName || '');
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [quotations]);

  const getOrderCount = (clientName: string) => orderCountsByClient.get(normalizeCustomerName(clientName)) || 0;
  const getQuotationCount = (clientName: string) => quotationCountsByClient.get(normalizeCustomerName(clientName)) || 0;

  // Filter only customers and apply search
  const filteredCustomers = useMemo(() => groupDuplicateCustomers(clients).filter(c => {
    const searchLower = deferredSearchTerm.toLowerCase();
    return (
      c.name.toLowerCase().includes(searchLower) ||
      (c.responsiblePerson && c.responsiblePerson.toLowerCase().includes(searchLower)) ||
      (c.phone && c.phone.includes(deferredSearchTerm)) ||
      (c.email && c.email.toLowerCase().includes(searchLower))
    );
  }), [clients, deferredSearchTerm]);

  const handleExportExcel = useCallback(async () => {
    const data = filteredCustomers.map(customer => ({
      [isAr ? 'اسم العميل' : 'Customer Name']: customer.name,
      [isAr ? 'المسؤول' : 'Responsible Person']: customer.responsiblePerson || '-',
      [isAr ? 'رقم الهاتف' : 'Phone']: customer.phone || '-',
      [isAr ? 'البريد الإلكتروني' : 'Email']: customer.email || '-',
      [isAr ? 'عروض الأسعار' : 'Quotations']: quotationCountsByClient.get(normalizeCustomerName(customer.name)) || 0,
      [isAr ? 'الطلبيات' : 'Orders']: orderCountsByClient.get(normalizeCustomerName(customer.name)) || 0
    }));

    await reportingService.exportGenericToExcel(
      data,
      isAr ? 'العملاء' : 'Customers',
      `${isAr ? 'العملاء' : 'Customers'}_${new Date().toISOString().split('T')[0]}.xlsx`,
      settings.companyName,
      [30, 24, 20, 32, 16, 16],
      isAr,
      user?.username
    );
  }, [filteredCustomers, isAr, orderCountsByClient, quotationCountsByClient, settings.companyName, user?.username]);

  useEffect(() => {
    const actions = { onExportExcel: handleExportExcel };
    setSubHeaderActions(actions);
    return () => setSubHeaderActions(undefined);
  }, [handleExportExcel, setSubHeaderActions]);

  useEffect(() => {
    setSubHeaderContent(
      <GenericListHeader
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        viewMode={viewMode}
        hideViewModeControl
        totalCount={filteredCustomers.length}
        onAdd={() => { setEditingClient({ type: 'customer' }); setShowModal(true); }}
        addButtonText={isAr ? 'إضافة عميل' : 'Add Customer'}
        isAr={isAr}
      />
    );
    return () => setSubHeaderContent(null);
  }, [isAr, searchTerm, setSubHeaderContent, filteredCustomers.length]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = editingClient?.name?.trim().replace(/\s+/g, ' ');
    if (!name) return;

    const existingCustomer = clients.find(client =>
      client.type === 'customer' &&
      normalizeCustomerName(client.name || '') === normalizeCustomerName(name) &&
      !editingClient.duplicateIds?.includes(client.id) &&
      client.id !== editingClient.id
    );
    if (existingCustomer) {
      toast.error(isAr ? 'يوجد عميل مسجل بهذا الاسم بالفعل' : 'A customer with this name already exists');
      return;
    }

    const clientData: Client = {
      id: editingClient.id || generateId(),
      name,
      responsiblePerson: editingClient.responsiblePerson || '',
      phone: editingClient.phone || '',
      email: editingClient.email || '',
      type: 'customer'
    };
    await dbService.saveClient(clientData);
    
    await refreshClients();
    setShowModal(false);
    setEditingClient(null);
    toast.success(isAr ? 'تم حفظ بيانات العميل بنجاح' : 'Customer data saved successfully');
  };

  const handleDelete = async (client: CustomerRecordGroup) => {
    const confirmed = await confirm({
      title: isAr ? 'حذف عميل' : 'Delete Customer',
      message: isAr
        ? `هل أنت متأكد من حذف هذا العميل${client.duplicateIds.length > 1 ? ` وسجلاته المكررة (${client.duplicateIds.length})` : ''}؟`
        : `Are you sure you want to delete this customer${client.duplicateIds.length > 1 ? ` and its ${client.duplicateIds.length} duplicate records` : ''}?`,
      type: 'danger'
    });

    if (confirmed) {
      for (const id of client.duplicateIds) {
        await dbService.deleteClient(id);
      }
      await refreshClients();
      toast.success(isAr ? 'تم حذف العميل بنجاح' : 'Customer deleted successfully');
    }
  };

  const columns: Column<CustomerRecordGroup>[] = [
    {
      header: isAr ? 'العميل' : 'Customer',
      key: 'name',
      render: (client) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 neu-inset rounded-lg flex items-center justify-center text-emerald-500">
            <UserCheck size={14} />
          </div>
          <span className="font-bold text-gray-700">{client.name}</span>
        </div>
      )
    },
    { header: isAr ? 'المسؤول' : 'Responsible', key: 'responsiblePerson', className: "text-sm font-bold text-gray-500" },
    { header: isAr ? 'الهاتف' : 'Phone', key: 'phone', className: "text-sm font-bold text-gray-500" },
    { header: isAr ? 'البريد' : 'Email', key: 'email', className: "text-sm font-bold text-gray-500" },
    {
      header: isAr ? 'عروض الأسعار' : 'Quotations',
      key: 'quotations',
      render: (client) => (
        <div className="px-2 py-1 neu-inset rounded-lg text-[10px] font-black text-orange-600 inline-block">
          {getQuotationCount(client.name)}
        </div>
      )
    },
    {
      header: isAr ? 'الطلبيات' : 'Orders',
      key: 'orders',
      render: (client) => (
        <div className="px-2 py-1 neu-inset rounded-lg text-[10px] font-black text-blue-600 inline-block">
          {getOrderCount(client.name)}
        </div>
      )
    },
    {
      header: isAr ? 'إجراءات' : 'Actions',
      key: 'actions',
      headerClassName: isAr ? 'text-left' : 'text-right',
      render: (client) => (
        <div className={`flex gap-2 ${isAr ? 'justify-end' : 'justify-start'}`}>
          <button 
            onClick={() => setCustomerToViewOrders(client)}
            className="p-1.5 neu-button rounded-lg text-emerald-500 hover:scale-110 transition-transform"
            title={isAr ? 'تقرير الطلبيات' : 'Orders Report'}
          >
            <FileText size={12} />
          </button>
          <button 
            onClick={() => handleDelete(client)}
            className="p-1.5 neu-button rounded-lg text-red-500 hover:scale-110 transition-transform"
          >
            <Trash2 size={12} />
          </button>
        </div>
      )
    }
  ];

  const renderItem = (client: CustomerRecordGroup, mode: ViewMode) => {
    if (mode === 'list') {
      return (
        <div className="neu-flat p-4 rounded-2xl flex items-center justify-between group">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 neu-inset rounded-xl flex items-center justify-center text-emerald-500">
              <UserCheck size={20} />
            </div>
            <div>
              <h3 className="font-black text-gray-700">{client.name}</h3>
              <div className="flex flex-wrap gap-4 mt-1">
                <span className="text-[10px] font-black text-orange-600 flex items-center gap-1">
                  <FileText size={10} /> {isAr ? 'عروض الأسعار:' : 'Quotations:'} {getQuotationCount(client.name)}
                </span>
                <span className="text-[10px] font-black text-blue-600 flex items-center gap-1">
                  <FileText size={10} /> {isAr ? 'الطلبيات:' : 'Orders:'} {getOrderCount(client.name)}
                </span>
                {client.responsiblePerson && (
                  <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                    <User size={10} /> {client.responsiblePerson}
                  </span>
                )}
                <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1"><Phone size={10} /> {client.phone || '-'}</span>
                <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1"><Mail size={10} /> {client.email || '-'}</span>
              </div>
            </div>
          </div>
          <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={() => setCustomerToViewOrders(client)}
              className="p-2 neu-button rounded-lg text-emerald-500"
              title={isAr ? 'تقرير الطلبيات' : 'Orders Report'}
            >
              <FileText size={14} />
            </button>
            <button 
              onClick={() => { setEditingClient(client); setShowModal(true); }}
              className="p-2 neu-button rounded-lg text-blue-500"
            >
              <Edit3 size={14} />
            </button>
            <button 
              onClick={() => handleDelete(client)}
              className="p-2 neu-button rounded-lg text-red-500"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      );
    }

    if (mode === 'icon') {
      return (
        <div className="neu-flat min-h-36 p-4 rounded-2xl flex flex-col items-center gap-3 group relative text-center">
          <div className="w-12 h-12 neu-inset rounded-full flex items-center justify-center text-emerald-500 relative">
            <UserCheck size={24} />
          </div>
          <span className="text-[10px] font-black text-gray-700 truncate w-full">{client.name}</span>
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-1 text-[8px] font-black text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
              <FileText size={8} /> {getQuotationCount(client.name)}
            </div>
            <div className="flex items-center gap-1 text-[8px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              <FileText size={8} /> {getOrderCount(client.name)}
            </div>
          </div>
          <div className="absolute top-1 right-1 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={() => setCustomerToViewQuotations(client)}
              className="p-1 neu-button rounded-md text-orange-500"
              title={isAr ? 'تقرير عروض الأسعار' : 'Quotations Report'}
            >
              <FileText size={10} />
            </button>
            <button 
              onClick={() => setCustomerToViewOrders(client)}
              className="p-1 neu-button rounded-md text-emerald-500"
              title={isAr ? 'تقرير الطلبيات' : 'Orders Report'}
            >
              <FileText size={10} />
            </button>
            <button 
              onClick={() => { setEditingClient(client); setShowModal(true); }}
              className="p-1 neu-button rounded-md text-blue-500"
            >
              <Edit3 size={10} />
            </button>
            <button 
              onClick={() => handleDelete(client)}
              className="p-1 neu-button rounded-md text-red-500"
            >
              <Trash2 size={10} />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className={`neu-flat rounded-3xl group relative ${mode === 'compact' ? 'p-4 space-y-2' : 'p-6 space-y-4'}`}>
        <div className="flex justify-between items-start">
          <div className={`neu-button rounded-2xl text-emerald-500 ${mode === 'compact' ? 'p-2' : 'p-4'}`}>
            <UserCheck size={mode === 'compact' ? 16 : 24} />
          </div>
          <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={() => setCustomerToViewQuotations(client)}
              className="p-2 neu-button rounded-lg text-orange-500 hover:scale-110 transition-transform"
              title={isAr ? 'تقرير عروض الأسعار' : 'Quotations Report'}
            >
              <FileText size={16} />
            </button>
            <button 
              onClick={() => setCustomerToViewOrders(client)}
              className="p-2 neu-button rounded-lg text-emerald-500 hover:scale-110 transition-transform"
              title={isAr ? 'تقرير الطلبيات' : 'Orders Report'}
            >
              <FileText size={16} />
            </button>
            <button 
              onClick={() => { setEditingClient(client); setShowModal(true); }}
              className="p-2 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform"
            >
              <Edit3 size={16} />
            </button>
            <button 
              onClick={() => handleDelete(client)}
              className="p-2 neu-button rounded-lg text-red-500 hover:scale-110 transition-transform"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className={`${mode === 'compact' ? 'text-sm' : 'text-xl'} font-black text-gray-700 truncate flex-1`}>{client.name}</h3>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <div className="px-2 py-1 neu-inset rounded-lg text-[10px] font-black text-orange-600">
                {getQuotationCount(client.name)} {isAr ? 'عرض' : 'Quotes'}
              </div>
              <div className="px-2 py-1 neu-inset rounded-lg text-[10px] font-black text-blue-600">
                {getOrderCount(client.name)} {isAr ? 'طلب' : 'Orders'}
              </div>
            </div>
          </div>
          <p className="text-gray-400 text-[8px] font-bold uppercase tracking-widest">ID: {client.id}</p>
        </div>
        <div className={`space-y-3 border-t border-gray-100 ${mode === 'compact' ? 'pt-2' : 'pt-4'}`}>
          {client.responsiblePerson && (
            <div className="flex items-center gap-3 text-gray-500">
              <div className={`${mode === 'compact' ? 'w-6 h-6' : 'w-8 h-8'} neu-inset rounded-full flex items-center justify-center text-blue-400`}>
                <User size={mode === 'compact' ? 10 : 14} />
              </div>
              <span className={`${mode === 'compact' ? 'text-[10px]' : 'text-sm'} font-bold`}>{client.responsiblePerson}</span>
            </div>
          )}
          <div className="flex items-center gap-3 text-gray-500">
            <div className={`${mode === 'compact' ? 'w-6 h-6' : 'w-8 h-8'} neu-inset rounded-full flex items-center justify-center text-emerald-400`}>
              <Phone size={mode === 'compact' ? 10 : 14} />
            </div>
            <span className={`${mode === 'compact' ? 'text-[10px]' : 'text-sm'} font-bold`}>{client.phone || (isAr ? 'غير مسجل' : 'Not registered')}</span>
          </div>
          {mode !== 'compact' && (
            <div className="flex items-center gap-3 text-gray-500">
              <div className="w-8 h-8 neu-inset rounded-full flex items-center justify-center text-emerald-400">
                <Mail size={14} />
              </div>
              <span className="text-sm font-bold truncate">{client.email || (isAr ? 'غير مسجل' : 'Not registered')}</span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <GenericListContent
        data={filteredCustomers}
        columns={columns}
        renderItem={renderItem}
        viewMode={viewMode}
        isAr={isAr}
        keyExtractor={(c) => c.id}
        emptyMessage={searchTerm ? (isAr ? 'لا توجد نتائج تطابق بحثك' : 'No results matching your search') : (isAr ? 'لا يوجد عملاء مسجلين حالياً' : 'No customers registered yet')}
        containerClassName="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4"
      />

      {showModal && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-start justify-center z-50 p-4 overflow-y-auto pt-10">
          <motion.div 
        initial={{ opacity: 0, y: -20, scale: 0.95 }} role="dialog" aria-modal="true"
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="neu-flat w-full max-w-md rounded-[40px] p-10 bg-white mb-10"
          >
            <h2 className="text-2xl font-black text-gray-700 mb-8">
              {editingClient?.id ? (isAr ? 'تعديل بيانات عميل' : 'Edit Customer Data') : (isAr ? 'إضافة عميل جديد' : 'Add New Customer')}
            </h2>
            <form onSubmit={handleSave} className="space-y-6">
              <div className="space-y-2">
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingClient?.name || ''} 
                  onChange={e => setEditingClient({...editingClient, name: e.target.value})}
                  placeholder={isAr ? "أدخل اسم العميل..." : "Enter customer name..."}
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'اسم المسؤول' : 'Responsible Person'}</label>
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingClient?.responsiblePerson || ''} 
                  onChange={e => setEditingClient({...editingClient, responsiblePerson: e.target.value})}
                  placeholder={isAr ? "أدخل اسم المسؤول..." : "Enter responsible person name..."}
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'رقم الهاتف' : 'Phone Number'}</label>
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingClient?.phone || ''} 
                  onChange={e => setEditingClient({...editingClient, phone: e.target.value})}
                  placeholder="01xxxxxxxxx"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'البريد الإلكتروني' : 'Email Address'}</label>
                <input 
                  type="email"
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingClient?.email || ''} 
                  onChange={e => setEditingClient({...editingClient, email: e.target.value})}
                  placeholder="zanounsystems@gmail.com"
                />
              </div>
              
              <div className="flex gap-4 pt-6">
                <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-emerald-600 font-black text-lg active:scale-95 transition-all">
                  {isAr ? 'حفظ البيانات' : 'Save Data'}
                </button>
                <button 
                  type="button" 
                  onClick={() => { setShowModal(false); setEditingClient(null); }} 
                  className="flex-1 p-4 neu-button rounded-2xl text-gray-500 font-black text-lg active:scale-95 transition-all"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default Customers;
