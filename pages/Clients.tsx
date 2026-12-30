
import React, { useState, useEffect, useMemo, useCallback, useDeferredValue } from 'react';
import { useApp, useAppData } from '../AppContext';
import { Phone, Mail, Edit3, Trash2, UserCheck, Users, FileSpreadsheet, FileText } from 'lucide-react';
import { Client } from '../types';
import { dbService } from '../dbService';
import { generateId } from '../utils';
import { reportingService } from '../services/reportingService';
import { motion } from 'framer-motion';
import { pdfService } from '../services/pdfService';
import { GenericListHeader, GenericListContent, ViewMode, Column } from '../components/common/GenericList';

const Clients: React.FC = () => {
  const { settings, refreshClients, confirm, emitDataUpdated, user, setSubHeaderContent, setSubHeaderActions } = useApp();
  const { clients } = useAppData();
  const [showModal, setShowModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Partial<Client> | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const viewMode: ViewMode = 'icon';
  const isAr = settings.language === 'ar';

  // Filter only suppliers as requested and apply search
  const filteredSuppliers = useMemo(() => clients.filter(c => {
    const isSupplier = c.type === 'supplier';
    if (!isSupplier) return false;
    
    const searchLower = deferredSearchTerm.toLowerCase();
    return (
      c.name.toLowerCase().includes(searchLower) ||
      (c.phone && c.phone.includes(deferredSearchTerm)) ||
      (c.email && c.email.toLowerCase().includes(searchLower))
    );
  }), [clients, deferredSearchTerm]);

  const handleExportExcel = useCallback(() => {
    const data = filteredSuppliers.map(c => ({
      [isAr ? 'اسم المورد' : 'Supplier Name']: c.name,
      [isAr ? 'رقم الهاتف' : 'Phone']: c.phone || '-',
      [isAr ? 'البريد الإلكتروني' : 'Email']: c.email || '-'
    }));

    reportingService.exportGenericToExcel(
      data, 
      "Suppliers", 
      `Suppliers_${new Date().toISOString().split('T')[0]}.xlsx`, 
      settings.companyName, 
      [30, 20, 30], 
      isAr,
      user?.username
    );
  }, [filteredSuppliers, isAr, settings.companyName, user?.username]);

  const handleExportPDF = useCallback(async () => {
    const element = document.getElementById('suppliers-content');
    if (element) {
      await pdfService.generateFromElement(element, isAr ? 'المورديين' : 'Suppliers', false, user?.username);
    }
  }, [isAr, user?.username]);

  const subHeaderActions = useMemo(() => ({
    onExportExcel: handleExportExcel,
    onExportPDF: handleExportPDF
  }), [handleExportExcel, handleExportPDF]);

  useEffect(() => {
    setSubHeaderActions(subHeaderActions);
    return () => setSubHeaderActions(undefined);
  }, [subHeaderActions, setSubHeaderActions]);

  useEffect(() => {
    setSubHeaderContent(
      <GenericListHeader
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        viewMode={viewMode}
        hideViewModeControl
        totalCount={filteredSuppliers.length}
        onAdd={() => { setEditingClient({ type: 'supplier' }); setShowModal(true); }}
        addButtonText={isAr ? 'إضافة مورد' : 'Add Supplier'}
        isAr={isAr}
      />
    );
    return () => setSubHeaderContent(null);
  }, [isAr, searchTerm, setSubHeaderContent, filteredSuppliers.length]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient?.name) return;

    await dbService.saveClient({
      id: editingClient.id || generateId(),
      name: editingClient.name!,
      phone: editingClient.phone || '',
      email: editingClient.email || '',
      type: 'supplier' // Force type to supplier
    });
    
    await refreshClients();
    emitDataUpdated('clients');
    setShowModal(false);
    setEditingClient(null);
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: isAr ? 'حذف مورد' : 'Delete Supplier',
      message: isAr ? 'هل أنت متأكد من حذف هذا المورد؟' : 'Are you sure you want to delete this supplier?',
      type: 'danger'
    });

    if (confirmed) {
      await dbService.deleteClient(id);
      await refreshClients();
      emitDataUpdated('clients');
    }
  };

  const columns: Column<Client>[] = [
    {
      header: isAr ? 'المورد' : 'Supplier',
      key: 'name',
      render: (client) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 neu-inset rounded-lg flex items-center justify-center text-blue-500">
            <UserCheck size={14} />
          </div>
          <span className="font-bold text-gray-700">{client.name}</span>
        </div>
      )
    },
    { header: isAr ? 'الهاتف' : 'Phone', key: 'phone', className: "text-sm font-bold text-gray-500" },
    { header: isAr ? 'البريد' : 'Email', key: 'email', className: "text-sm font-bold text-gray-500" },
    {
      header: isAr ? 'إجراءات' : 'Actions',
      key: 'actions',
      headerClassName: isAr ? 'text-left' : 'text-right',
      render: (client) => (
        <div className={`flex gap-2 ${isAr ? 'justify-end' : 'justify-start'}`}>
          <button 
            onClick={() => { setEditingClient(client); setShowModal(true); }}
            className="p-1.5 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform"
          >
            <Edit3 size={12} />
          </button>
          <button 
            onClick={() => handleDelete(client.id)}
            className="p-1.5 neu-button rounded-lg text-red-500 hover:scale-110 transition-transform"
          >
            <Trash2 size={12} />
          </button>
        </div>
      )
    }
  ];

  const renderItem = (client: Client, mode: ViewMode) => {
    if (mode === 'list') {
      return (
        <div className="neu-flat p-4 rounded-2xl flex items-center justify-between group">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 neu-inset rounded-xl flex items-center justify-center text-blue-500">
              <UserCheck size={20} />
            </div>
            <div>
              <h3 className="font-black text-gray-700">{client.name}</h3>
              <div className="flex gap-4 mt-1">
                <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1"><Phone size={10} /> {client.phone || '-'}</span>
                <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1"><Mail size={10} /> {client.email || '-'}</span>
              </div>
            </div>
          </div>
          <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={() => { setEditingClient(client); setShowModal(true); }}
              className="p-2 neu-button rounded-lg text-blue-500"
            >
              <Edit3 size={14} />
            </button>
            <button 
              onClick={() => handleDelete(client.id)}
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
          <div className="w-12 h-12 neu-inset rounded-full flex items-center justify-center text-blue-500 overflow-hidden">
            <UserCheck size={24} />
          </div>
          <span className="text-[10px] font-black text-gray-700 truncate w-full">{client.name}</span>
          <div className="flex max-w-full flex-col items-center gap-1 text-[8px] font-bold text-gray-400">
            {client.phone && <span className="flex items-center gap-1 truncate"><Phone size={9} />{client.phone}</span>}
            {client.email && <span className="flex items-center gap-1 truncate"><Mail size={9} />{client.email}</span>}
          </div>
          <div className="absolute top-1 right-1 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={() => { setEditingClient(client); setShowModal(true); }}
              className="p-1 neu-button rounded-md text-blue-500"
            >
              <Edit3 size={10} />
            </button>
            <button 
              onClick={() => handleDelete(client.id)}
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
          <div className={`neu-button rounded-2xl text-blue-500 ${mode === 'compact' ? 'p-2' : 'p-4'}`}>
            <UserCheck size={mode === 'compact' ? 16 : 24} />
          </div>
          <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <button 
              onClick={() => { setEditingClient(client); setShowModal(true); }}
              className="p-2 neu-button rounded-lg text-blue-500 hover:scale-110 transition-transform"
            >
              <Edit3 size={16} />
            </button>
            <button 
              onClick={() => handleDelete(client.id)}
              className="p-2 neu-button rounded-lg text-red-500 hover:scale-110 transition-transform"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
        <div>
          <h3 className={`${mode === 'compact' ? 'text-sm' : 'text-xl'} font-black text-gray-700 truncate`}>{client.name}</h3>
          <p className="text-gray-400 text-[8px] font-bold uppercase tracking-widest">ID: {client.id}</p>
        </div>
        <div className={`space-y-3 border-t border-gray-100 ${mode === 'compact' ? 'pt-2' : 'pt-4'}`}>
          <div className="flex items-center gap-3 text-gray-500">
            <div className={`${mode === 'compact' ? 'w-6 h-6' : 'w-8 h-8'} neu-inset rounded-full flex items-center justify-center text-blue-400`}>
              <UserCheck size={mode === 'compact' ? 10 : 14} />
            </div>
            <span className={`${mode === 'compact' ? 'text-[10px]' : 'text-sm'} font-bold`}>{client.responsiblePerson || (isAr ? 'غير مسجل' : 'Not registered')}</span>
          </div>
          <div className="flex items-center gap-3 text-gray-500">
            <div className={`${mode === 'compact' ? 'w-6 h-6' : 'w-8 h-8'} neu-inset rounded-full flex items-center justify-center text-blue-400`}>
              <Phone size={mode === 'compact' ? 10 : 14} />
            </div>
            <span className={`${mode === 'compact' ? 'text-[10px]' : 'text-sm'} font-bold`}>{client.phone || (isAr ? 'غير مسجل' : 'Not registered')}</span>
          </div>
          {mode !== 'compact' && (
            <div className="flex items-center gap-3 text-gray-500">
              <div className="w-8 h-8 neu-inset rounded-full flex items-center justify-center text-blue-400">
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
    <div className="space-y-8" id="suppliers-content">
      <GenericListContent
        data={filteredSuppliers}
        columns={columns}
        renderItem={renderItem}
        viewMode={viewMode}
        isAr={isAr}
        keyExtractor={(c) => c.id}
        emptyMessage={searchTerm ? (isAr ? 'لا توجد نتائج تطابق بحثك' : 'No results matching your search') : (isAr ? 'لا يوجد موردين مسجلين حالياً' : 'No suppliers registered yet')}
        containerClassName="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4"
      />

      {showModal && (
        <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-start justify-center z-[9999] p-4 overflow-y-auto pt-10">
          <motion.div 
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="neu-flat w-full max-w-md rounded-[40px] p-10 bg-white mb-10"
          >
            <h2 className="text-2xl font-black text-gray-700 mb-8">
              {editingClient?.id ? (isAr ? 'تعديل بيانات مورد' : 'Edit Supplier Data') : (isAr ? 'إضافة مورد جديد' : 'Add New Supplier')}
            </h2>
            <form onSubmit={handleSave} className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">{isAr ? 'اسم المورد' : 'Supplier Name'}</label>
                <input 
                  className="w-full p-4 neu-inset rounded-2xl outline-none border-none font-bold text-gray-700" 
                  value={editingClient?.name || ''} 
                  onChange={e => setEditingClient({...editingClient, name: e.target.value})}
                  placeholder={isAr ? "أدخل اسم المورد..." : "Enter supplier name..."}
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
                <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-blue-600 font-black text-lg active:scale-95 transition-all">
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

export default Clients;
