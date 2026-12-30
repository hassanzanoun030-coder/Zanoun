import React, { useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserPlus, Save, Camera, Phone, Mail, Plus, Trash2, FileText, Paperclip, Eye, ExternalLink, X } from 'lucide-react';
import { compressImageToDataUrl } from '../utils/imageCompression';
import { Employee, Section, WorkPeriod } from '../types';
import { useTranslation } from 'react-i18next';
import { useArrowNavigation } from '../hooks/useArrowNavigation';

interface EmployeeModalProps {
  showEmpModal: boolean;
  setShowEmpModal: (show: boolean) => void;
  editingEmp: Partial<Employee> | null;
  setEditingEmp: (emp: Partial<Employee> | null) => void;
  handleSaveEmployee: (e: React.FormEvent) => void;
  sections: Section[];
  isAr: boolean;
  onPrint?: (emp: Partial<Employee>) => void;
  isInline?: boolean;
  formViewMode?: 'modern' | 'excel';
}

const EmployeeModal: React.FC<EmployeeModalProps> = ({
  showEmpModal,
  setShowEmpModal,
  editingEmp,
  setEditingEmp,
  handleSaveEmployee,
  sections,
  isAr,
  onPrint,
  isInline = false,
  formViewMode = 'modern'
}) => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modalContainerRef = useRef<HTMLDivElement>(null);

  // Enable arrow key navigation
  useArrowNavigation(modalContainerRef);

  const handlePrint = () => {
    if (!editingEmp) return;
    if (onPrint) {
      onPrint(editingEmp);
    } else {
      window.print();
    }
  };

  const handleCancel = () => {
    if (isInline) setEditingEmp(null);
    setShowEmpModal(false);
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      compressImageToDataUrl(file, { maxSize: 600 })
        .then(photo => setEditingEmp({ ...editingEmp, photo }))
        .catch(() => undefined);
    }
  };

  const handleAttachmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      window.alert(isAr ? 'يرجى اختيار ملف PDF' : 'Please select a PDF file');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setEditingEmp({ ...editingEmp, attachmentFile: reader.result as string, attachmentName: file.name });
    };
    reader.readAsDataURL(file);
  };

  const openAttachment = () => {
    if (!editingEmp?.attachmentFile) return;
    window.open(editingEmp.attachmentFile, '_blank', 'noopener,noreferrer');
  };

  const content = (
    <motion.div 
      ref={modalContainerRef}
      initial={{ opacity: 0, y: isInline ? 20 : 0 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, y: isInline ? 20 : 0 }} 
      className={`${isInline ? 'neu-flat rounded-[40px] p-8 md:p-12 bg-white/50' : 'w-full min-h-full p-8 md:p-12 relative bg-white overflow-y-auto custom-scrollbar'} print:max-h-none print:overflow-visible print:shadow-none print:rounded-none print:w-full print:p-0 print:static`}
    >
       <div className="flex items-center justify-between mb-8">
         <h2 className="text-2xl font-black text-gray-700 flex items-center gap-4">
           <UserPlus className="text-blue-500" /> {editingEmp?.id ? t('editEmployee') : t('addEmployee')}
         </h2>
         <div className="flex items-center gap-2">
           {editingEmp?.id && (
             <></>
           )}
         </div>
       </div>

        {formViewMode === 'excel' ? (
          <form onSubmit={handleSaveEmployee} className="space-y-8">
            <div className="overflow-x-auto neu-inset rounded-2xl bg-white p-1">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-100/50">
                    <th className="border border-gray-200 p-2 text-start font-black text-gray-500 uppercase tracking-widest w-48">{t('field')}</th>
                    <th className="border border-gray-200 p-2 text-start font-black text-gray-500 uppercase tracking-widest">{t('value')}</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Basic Info */}
                  <tr className="bg-blue-50/30">
                    <td colSpan={2} className="border border-gray-200 p-2 font-black text-blue-600 uppercase tracking-widest text-[10px]">{t('basicInformation')}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('fullName')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        data-row="0"
                        data-col="value"
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-blue-50/50 transition-colors" 
                        value={editingEmp?.name || ''} 
                        onChange={e => setEditingEmp({...editingEmp, name: e.target.value})} 
                        required 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('position')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        data-row="1"
                        data-col="value"
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-blue-50/50 transition-colors" 
                        value={editingEmp?.position || ''} 
                        onChange={e => setEditingEmp({...editingEmp, position: e.target.value})} 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('nationality')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        data-row="2"
                        data-col="value"
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-blue-50/50 transition-colors" 
                        value={editingEmp?.nationality || ''} 
                        onChange={e => setEditingEmp({...editingEmp, nationality: e.target.value})} 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('idNumber')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        data-row="3"
                        data-col="value"
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-blue-50/50 transition-colors" 
                        value={editingEmp?.idNumber || ''} 
                        onChange={e => setEditingEmp({...editingEmp, idNumber: e.target.value})} 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('phoneNumber')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        type="tel"
                        data-row="4"
                        data-col="value"
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-blue-50/50 transition-colors" 
                        value={editingEmp?.phone || ''} 
                        onChange={e => setEditingEmp({...editingEmp, phone: e.target.value})} 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('email')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        type="email"
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-blue-50/50 transition-colors" 
                        value={editingEmp?.email || ''} 
                        onChange={e => setEditingEmp({...editingEmp, email: e.target.value})} 
                      />
                    </td>
                  </tr>

                  <tr className="bg-blue-50/30">
                    <td colSpan={2} className="border border-gray-200 p-2 font-black text-blue-600 uppercase tracking-widest text-[10px]">{t('personalAndIdentityDetails')}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('employeeNumber')}</td>
                    <td className="border border-gray-200 p-0">
                      <input className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs" value={editingEmp?.employeeNumber || ''} onChange={e => setEditingEmp({...editingEmp, employeeNumber: e.target.value})} />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('birthDate')}</td>
                    <td className="border border-gray-200 p-0">
                      <input type="date" className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs" value={editingEmp?.birthDate || ''} onChange={e => setEditingEmp({...editingEmp, birthDate: e.target.value})} />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('maritalStatus')}</td>
                    <td className="border border-gray-200 p-0">
                      <input className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs" value={editingEmp?.maritalStatus || ''} onChange={e => setEditingEmp({...editingEmp, maritalStatus: e.target.value})} />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('qualification')}</td>
                    <td className="border border-gray-200 p-0">
                      <input className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs" value={editingEmp?.qualification || ''} onChange={e => setEditingEmp({...editingEmp, qualification: e.target.value})} />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('passportNumber')}</td>
                    <td className="border border-gray-200 p-0">
                      <input className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs" value={editingEmp?.passportNumber || ''} onChange={e => setEditingEmp({...editingEmp, passportNumber: e.target.value})} />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('bankAccountNumber')}</td>
                    <td className="border border-gray-200 p-0">
                      <input className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs" value={editingEmp?.bankAccountNumber || ''} onChange={e => setEditingEmp({...editingEmp, bankAccountNumber: e.target.value})} />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('trialPeriod')}</td>
                    <td className="border border-gray-200 p-0">
                      <input className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs" value={editingEmp?.trialPeriod || ''} onChange={e => setEditingEmp({...editingEmp, trialPeriod: e.target.value})} />
                    </td>
                  </tr>

                  {/* Financial Info */}
                  <tr className="bg-emerald-50/30">
                    <td colSpan={2} className="border border-gray-200 p-2 font-black text-emerald-600 uppercase tracking-widest text-[10px]">{t('financialInformation')}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('monthlySalary')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        type="number" 
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs text-emerald-600 focus:bg-emerald-50/50 transition-colors" 
                        value={editingEmp?.salary || ''} 
                        onChange={e => setEditingEmp({...editingEmp, salary: Number(e.target.value)})} 
                        required 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('monthlyExpenses')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        type="number" 
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs text-orange-600 focus:bg-orange-50/50 transition-colors" 
                        value={editingEmp?.monthlyExpenses || ''} 
                        onChange={e => setEditingEmp({...editingEmp, monthlyExpenses: Number(e.target.value)})} 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('iqamaCost')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        type="number" 
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs text-purple-600 focus:bg-purple-50/50 transition-colors" 
                        value={editingEmp?.iqamaCost || ''} 
                        onChange={e => setEditingEmp({...editingEmp, iqamaCost: Number(e.target.value)})} 
                      />
                    </td>
                  </tr>

                  {/* Contract Info */}
                  <tr className="bg-purple-50/30">
                    <td colSpan={2} className="border border-gray-200 p-2 font-black text-purple-600 uppercase tracking-widest text-[10px]">{t('contractAndDepartmentDetails')}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('contractProfession')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-purple-50/50 transition-colors" 
                        value={editingEmp?.contractProfession || ''} 
                        onChange={e => setEditingEmp({...editingEmp, contractProfession: e.target.value})} 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('section')}</td>
                    <td className="border border-gray-200 p-0">
                      <select 
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-purple-50/50 transition-colors cursor-pointer" 
                        value={editingEmp?.sectionId || ''} 
                        onChange={e => setEditingEmp({...editingEmp, sectionId: e.target.value})} 
                        required
                      >
                        <option value="">{t('selectDept')}</option>
                        {sections.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                      </select>
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('contractStartDate')}</td>
                    <td className="border border-gray-200 p-0">
                      <input 
                        type="date"
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-purple-50/50 transition-colors" 
                        value={editingEmp?.contractStartDate || ''} 
                        onChange={e => setEditingEmp({...editingEmp, contractStartDate: e.target.value})} 
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('contractRenewal')}</td>
                    <td className="border border-gray-200 p-0">
                      <select 
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-purple-50/50 transition-colors cursor-pointer" 
                        value={editingEmp?.contractRenewal || ''} 
                        onChange={e => setEditingEmp({...editingEmp, contractRenewal: e.target.value as any})} 
                      >
                        <option value="">{t('selectDuration')}</option>
                        <option value="1">{`1 ${t('year')}`}</option>
                        <option value="2">{`2 ${t('years')}`}</option>
                        <option value="3">{`3 ${t('years')}`}</option>
                        <option value="4">{`4 ${t('years')}`}</option>
                        <option value="5">{`5 ${t('years')}`}</option>
                      </select>
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('noticePeriod')}</td>
                    <td className="border border-gray-200 p-0">
                      <select 
                        className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-purple-50/50 transition-colors cursor-pointer" 
                        value={editingEmp?.noticePeriod || ''} 
                        onChange={e => setEditingEmp({...editingEmp, noticePeriod: e.target.value as any})} 
                      >
                        <option value="">{t('selectDuration')}</option>
                        <option value="1">{`1 ${t('month')}`}</option>
                        <option value="2">{`2 ${t('months')}`}</option>
                        <option value="3">{`3 ${t('months')}`}</option>
                        <option value="4">{`4 ${t('months')}`}</option>
                        <option value="5">{`5 ${t('months')}`}</option>
                      </select>
                    </td>
                  </tr>
                  {([
                    ['contractEndDate', 'contractEndDate'],
                    ['trialEndDate', 'trialEndDate'],
                    ['residencyExpiryDate', 'residencyExpiryDate'],
                    ['passportExpiryDate', 'passportExpiryDate']
                  ] as const).map(([field, label]) => (
                    <tr key={field}>
                      <td className="border border-gray-200 p-2 font-bold text-gray-600">{t(label)}</td>
                      <td className="border border-gray-200 p-0">
                        <input
                          type="date"
                          className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs focus:bg-purple-50/50 transition-colors"
                          value={editingEmp?.[field] || ''}
                          onChange={e => setEditingEmp({...editingEmp, [field]: e.target.value})}
                        />
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-purple-50/30">
                    <td colSpan={2} className="border border-gray-200 p-2 font-black text-purple-600 uppercase tracking-widest text-[10px]">
                      <div className="flex items-center justify-between">
                        <span>{t('workPeriods')}</span>
                        <button
                          type="button"
                          aria-label={t('workPeriods')}
                          onClick={() => {
                            const periods = [...(editingEmp?.workPeriods || [])];
                            periods.push({ startDate: new Date().toISOString().split('T')[0] });
                            setEditingEmp({...editingEmp, workPeriods: periods});
                          }}
                          className="rounded p-1 hover:bg-white/70"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {(editingEmp?.workPeriods || []).length === 0 ? (
                    <tr>
                      <td colSpan={2} className="border border-gray-200 p-2 text-center text-gray-400">{t('noWorkPeriods')}</td>
                    </tr>
                  ) : (editingEmp?.workPeriods || []).map((period, index) => (
                    <React.Fragment key={`work-period-${index}-${period.startDate}`}>
                      <tr>
                        <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('startDate')} {index + 1}</td>
                        <td className="border border-gray-200 p-0">
                          <div className="flex items-center">
                            <input
                              type="date"
                              className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs"
                              value={period.startDate || ''}
                              onChange={e => {
                                const periods = [...(editingEmp?.workPeriods || [])];
                                periods[index] = {...periods[index], startDate: e.target.value};
                                setEditingEmp({...editingEmp, workPeriods: periods});
                              }}
                            />
                            <button
                              type="button"
                              aria-label={t('delete')}
                              onClick={() => {
                                const periods = (editingEmp?.workPeriods || []).filter((_, periodIndex) => periodIndex !== index);
                                setEditingEmp({...editingEmp, workPeriods: periods});
                              }}
                              className="px-2 text-red-600 hover:text-red-800"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('stopDate')} {index + 1}</td>
                        <td className="border border-gray-200 p-0">
                          <input
                            type="date"
                            className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs"
                            value={period.stopDate || ''}
                            onChange={e => {
                              const periods = [...(editingEmp?.workPeriods || [])];
                              periods[index] = {...periods[index], stopDate: e.target.value};
                              if (!e.target.value) delete periods[index].stopReason;
                              else if (!periods[index].stopReason) periods[index].stopReason = 'leave';
                              setEditingEmp({...editingEmp, workPeriods: periods});
                            }}
                          />
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-gray-200 p-2 font-bold text-gray-600">{t('status')} {index + 1}</td>
                        <td className="border border-gray-200 p-0">
                          <select
                            className="w-full p-2 bg-transparent outline-none font-bold border-none text-xs"
                            value={period.stopReason || 'leave'}
                            disabled={!period.stopDate}
                            onChange={e => {
                              const periods = [...(editingEmp?.workPeriods || [])];
                              periods[index] = {...periods[index], stopReason: e.target.value as WorkPeriod['stopReason']};
                              setEditingEmp({...editingEmp, workPeriods: periods});
                            }}
                          >
                            <option value="annual_leave">{t('annualLeave')}</option>
                            <option value="medical_leave">{t('medicalLeave')}</option>
                            <option value="unpaid_leave">{t('unpaidLeave')}</option>
                            <option value="emergency_leave">{t('emergencyLeave')}</option>
                            <option value="contract_terminated">{t('contractTerminated')}</option>
                            <option value="other">{t('otherLeave')}</option>
                            <option value="leave">{t('status_leave')}</option>
                            <option value="final">{t('status_not_present')}</option>
                          </select>
                        </td>
                      </tr>
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex gap-4 pt-4 print-hidden">
              <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-blue-600 font-black text-lg active:scale-95 transition-all">
                <Save size={20} className="inline mx-2" /> {t('save')}
              </button>
              <button type="button" onClick={handleCancel} className="flex-1 p-4 neu-button rounded-2xl text-[var(--zanoun-primary)] font-black text-lg active:scale-95 transition-all">
                <X size={20} className="inline mx-2" /> {t('cancel')}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSaveEmployee} className="space-y-8">
          {/* Photo Upload */}
          <div className="flex flex-col items-center gap-4 mb-2">
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="w-24 h-24 neu-button rounded-full overflow-hidden p-1 cursor-pointer relative group border-2 border-white/50"
            >
              {editingEmp?.photo ? (
                <img src={editingEmp.photo} alt="Employee" className="w-full h-full object-cover rounded-full" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-300">
                  <Camera size={32} />
                </div>
              )}
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity print-hidden">
                <Camera className="text-white" size={20} />
              </div>
            </div>
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept="image/*" 
              onChange={handlePhotoChange} 
            />
            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest print-hidden">{t('employeePhoto')}</p>
          </div>

          {/* Section 1: Basic Information */}
          <div className="space-y-4">
            <div className="flex items-center gap-3 px-2 border-l-4 border-blue-500">
              <h3 className="text-sm font-black text-gray-600 uppercase tracking-wider">{t('basicInformation')}</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('fullName')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.name || ''} 
                  onChange={e => setEditingEmp({...editingEmp, name: e.target.value})} 
                  required 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('position')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.position || ''} 
                  onChange={e => setEditingEmp({...editingEmp, position: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('employeeNumber')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.employeeNumber || ''} 
                  onChange={e => setEditingEmp({...editingEmp, employeeNumber: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('nationality')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.nationality || ''} 
                  onChange={e => setEditingEmp({...editingEmp, nationality: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('birthDate')}</label>
                <input 
                  type="date"
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.birthDate || ''} 
                  onChange={e => setEditingEmp({...editingEmp, birthDate: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('maritalStatus')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.maritalStatus || ''} 
                  onChange={e => setEditingEmp({...editingEmp, maritalStatus: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('qualification')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.qualification || ''} 
                  onChange={e => setEditingEmp({...editingEmp, qualification: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('idNumber')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.idNumber || ''} 
                  onChange={e => setEditingEmp({...editingEmp, idNumber: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('passportNumber')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.passportNumber || ''} 
                  onChange={e => setEditingEmp({...editingEmp, passportNumber: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('bankAccountNumber')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.bankAccountNumber || ''} 
                  onChange={e => setEditingEmp({...editingEmp, bankAccountNumber: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('trialPeriod')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.trialPeriod || ''} 
                  onChange={e => setEditingEmp({...editingEmp, trialPeriod: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                  <Phone size={12} className="text-gray-400" />
                  {t('phoneNumber')}
                </label>
                <input 
                  type="tel"
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.phone || ''} 
                  onChange={e => setEditingEmp({...editingEmp, phone: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                  <Mail size={12} className="text-gray-400" />
                  {t('email')}
                </label>
                <input 
                  type="email"
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.email || ''} 
                  onChange={e => setEditingEmp({...editingEmp, email: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                  <Paperclip size={12} className="text-gray-400" />
                  {t('attachmentFile')}
                </label>
                <input type="file" accept="application/pdf" className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" onChange={handleAttachmentChange} />
                {editingEmp?.attachmentName && <p className="text-[10px] font-bold text-gray-500">{editingEmp.attachmentName}</p>}
              </div>
            </div>

            {editingEmp?.attachmentFile && (
              <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-blue-600">{isAr ? 'معاينة الملف' : 'Attachment Preview'}</p>
                    {editingEmp.attachmentName && <p className="text-xs font-bold text-gray-600">{editingEmp.attachmentName}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={openAttachment}
                    className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-3 py-2 text-[11px] font-black text-blue-600 shadow-sm transition hover:scale-[1.02]"
                  >
                    <ExternalLink size={12} />
                    {isAr ? 'فتح' : 'Open'}
                  </button>
                </div>
                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                  <iframe
                    src={editingEmp.attachmentFile}
                    title={editingEmp.attachmentName || 'employee-attachment'}
                    className="h-80 w-full bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Financial Information */}
          <div className="space-y-4">
            <div className="flex items-center gap-3 px-2 border-l-4 border-emerald-500">
              <h3 className="text-sm font-black text-gray-600 uppercase tracking-wider">{t('financialInformation')}</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('monthlySalary')}</label>
                <input 
                  type="number" 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold text-emerald-600 border-none text-sm" 
                  value={editingEmp?.salary || ''} 
                  onChange={e => setEditingEmp({...editingEmp, salary: Number(e.target.value)})} 
                  required 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('monthlyExpenses')}</label>
                <input 
                  type="number" 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold text-orange-600 border-none text-sm" 
                  value={editingEmp?.monthlyExpenses || ''} 
                  onChange={e => setEditingEmp({...editingEmp, monthlyExpenses: Number(e.target.value)})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('iqamaCost')}</label>
                <input 
                  type="number" 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold text-purple-600 border-none text-sm" 
                  value={editingEmp?.iqamaCost || ''} 
                  onChange={e => setEditingEmp({...editingEmp, iqamaCost: Number(e.target.value)})} 
                />
              </div>
            </div>
          </div>

          {/* Section 3: Contract & Department */}
          <div className="space-y-4">
            <div className="flex items-center gap-3 px-2 border-l-4 border-purple-500">
              <h3 className="text-sm font-black text-gray-600 uppercase tracking-wider">{t('contractAndDepartmentDetails')}</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('contractProfession')}</label>
                <input 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.contractProfession || ''} 
                  onChange={e => setEditingEmp({...editingEmp, contractProfession: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('section')}</label>
                <select 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none bg-transparent text-sm" 
                  value={editingEmp?.sectionId || ''} 
                  onChange={e => setEditingEmp({...editingEmp, sectionId: e.target.value})} 
                  required
                >
                  <option value="">{t('selectDept')}</option>
                  {sections.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('contractStartDate')}</label>
                <input 
                  type="date"
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none text-sm" 
                  value={editingEmp?.contractStartDate || ''} 
                  onChange={e => setEditingEmp({...editingEmp, contractStartDate: e.target.value})} 
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('contractRenewal')}</label>
                <select 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none bg-transparent text-sm" 
                  value={editingEmp?.contractRenewal || ''} 
                  onChange={e => setEditingEmp({...editingEmp, contractRenewal: e.target.value as any})} 
                >
                  <option value="">{t('selectDuration')}</option>
                  <option value="1">{`1 ${t('year')}`}</option>
                  <option value="2">{`2 ${t('years')}`}</option>
                  <option value="3">{`3 ${t('years')}`}</option>
                  <option value="4">{`4 ${t('years')}`}</option>
                  <option value="5">{`5 ${t('years')}`}</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase px-2">{t('noticePeriod')}</label>
                <select 
                  className="w-full p-3 neu-inset rounded-xl outline-none font-bold border-none bg-transparent text-sm" 
                  value={editingEmp?.noticePeriod || ''} 
                  onChange={e => setEditingEmp({...editingEmp, noticePeriod: e.target.value as any})} 
                >
                  <option value="">{t('selectDuration')}</option>
                  <option value="1">{`1 ${t('month')}`}</option>
                  <option value="2">{`2 ${t('months')}`}</option>
                  <option value="3">{`3 ${t('months')}`}</option>
                  <option value="4">{`4 ${t('months')}`}</option>
                  <option value="5">{`5 ${t('months')}`}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Allowances Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <label className="text-[10px] font-black text-gray-400 uppercase">{t('allowances')}</label>
              <button 
                type="button"
                onClick={() => {
                  const allowances = [...(editingEmp?.allowances || [])];
                  allowances.push({ type: '', amount: 0 });
                  setEditingEmp({ ...editingEmp, allowances });
                }}
                className="p-1.5 neu-button rounded-lg text-blue-600 hover:scale-110 transition-transform print-hidden"
              >
                <Plus size={14} />
              </button>
            </div>
            
            <div className="space-y-3">
              {(editingEmp?.allowances || []).map((allowance, index) => (
                <div key={`allowance-${index}-${allowance.type}`} className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 neu-inset rounded-2xl relative group/allowance">
                  <div className="space-y-1">
                    <label className="text-[8px] font-black text-gray-400 uppercase px-1">{t('allowanceType')}</label>
                    <input 
                      className="w-full p-2 bg-transparent outline-none font-bold text-xs border-none" 
                      value={allowance.type || ''} 
                      onChange={e => {
                        const allowances = [...(editingEmp?.allowances || [])];
                        allowances[index] = { ...allowances[index], type: e.target.value };
                        setEditingEmp({ ...editingEmp, allowances });
                      }} 
                      placeholder={t('allowancePlaceholder')}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-black text-gray-400 uppercase px-1">{t('amount')}</label>
                    <input 
                      type="number"
                      className="w-full p-2 bg-transparent outline-none font-bold text-xs border-none text-emerald-600" 
                      value={allowance.amount || ''} 
                      onChange={e => {
                        const allowances = [...(editingEmp?.allowances || [])];
                        allowances[index] = { ...allowances[index], amount: Number(e.target.value) };
                        setEditingEmp({ ...editingEmp, allowances });
                      }} 
                    />
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      const allowances = (editingEmp?.allowances || []).filter((_, i) => i !== index);
                      setEditingEmp({ ...editingEmp, allowances });
                    }}
                    className="absolute -top-2 -right-2 p-1 bg-white neu-button rounded-full text-red-500 opacity-0 group-hover/allowance:opacity-100 transition-opacity print-hidden"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>



          <div className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <label className="text-[10px] font-black text-gray-400 uppercase">{t('workPeriods')}</label>
              <button 
                type="button"
                onClick={() => {
                  const periods = [...(editingEmp?.workPeriods || [])];
                  periods.push({ startDate: new Date().toISOString().split('T')[0] });
                  setEditingEmp({ ...editingEmp, workPeriods: periods });
                }}
                className="p-1.5 neu-button rounded-lg text-blue-600 hover:scale-110 transition-transform print-hidden"
              >
                <Plus size={14} />
              </button>
            </div>
            
            <div className="space-y-3">
              {(editingEmp?.workPeriods || []).map((period, index) => (
                <div key={`period-${index}-${period.startDate}`} className="p-4 neu-inset rounded-2xl relative group/period">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-[8px] font-black text-gray-400 uppercase px-1">{t('startDate')}</label>
                      <input 
                        type="date"
                        className="w-full p-2 bg-transparent outline-none font-bold text-xs border-none" 
                        value={period.startDate || ''} 
                        onChange={e => {
                          const periods = [...(editingEmp?.workPeriods || [])];
                          periods[index] = { ...periods[index], startDate: e.target.value };
                          setEditingEmp({ ...editingEmp, workPeriods: periods });
                        }} 
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-black text-gray-400 uppercase px-1">{t('stopDate')}</label>
                      <input 
                        type="date"
                        className="w-full p-2 bg-transparent outline-none font-bold text-xs border-none" 
                        value={period.stopDate || ''} 
                        onChange={e => {
                          const periods = [...(editingEmp?.workPeriods || [])];
                          periods[index] = { ...periods[index], stopDate: e.target.value };
                          if (!e.target.value) delete periods[index].stopReason;
                          else if (!periods[index].stopReason) periods[index].stopReason = 'leave';
                          setEditingEmp({ ...editingEmp, workPeriods: periods });
                        }} 
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[8px] font-black text-gray-400 uppercase px-1">{t('status')}</label>
                      <select
                        className="w-full p-2 bg-transparent outline-none font-bold text-[10px] border-none text-orange-600 disabled:opacity-50"
                        value={period.stopReason || 'leave'}
                        disabled={!period.stopDate}
                        onChange={e => {
                          const periods = [...(editingEmp?.workPeriods || [])];
                          periods[index] = { ...periods[index], stopReason: e.target.value as any };
                          setEditingEmp({ ...editingEmp, workPeriods: periods });
                        }}
                      >
                        <option value="annual_leave">{t('annualLeave')}</option>
                        <option value="medical_leave">{t('medicalLeave')}</option>
                        <option value="unpaid_leave">{t('unpaidLeave')}</option>
                        <option value="emergency_leave">{t('emergencyLeave')}</option>
                        <option value="contract_terminated">{t('contractTerminated')}</option>
                        <option value="other">{t('otherLeave')}</option>
                        <option value="leave">{t('status_leave')}</option>
                        <option value="final">{t('status_not_present')}</option>
                      </select>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      const periods = (editingEmp?.workPeriods || []).filter((_, i) => i !== index);
                      setEditingEmp({ ...editingEmp, workPeriods: periods });
                    }}
                    className="absolute -top-2 -right-2 p-1 bg-white neu-button rounded-full text-red-500 opacity-0 group-hover/period:opacity-100 transition-opacity print-hidden"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              {(editingEmp?.workPeriods || []).length === 0 && (
                <div className="text-center py-4 text-gray-400 text-[10px] font-bold italic opacity-60">
                  {t('noWorkPeriods')}
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-4 pt-4 print-hidden">
            <button type="submit" className="flex-1 p-4 neu-button rounded-2xl text-blue-600 font-black text-lg active:scale-95 transition-all">
              <Save size={20} className="inline mx-2" /> {t('save')}
            </button>
            <button type="button" onClick={handleCancel} className="flex-1 p-4 neu-button rounded-2xl text-[var(--zanoun-primary)] font-black text-lg active:scale-95 transition-all">
              <X size={20} className="inline mx-2" /> {t('cancel')}
            </button>
          </div>
       </form>
        )}
    </motion.div>
  );

  if (isInline) return content;

  return (
    <AnimatePresence>
      {showEmpModal && (
        <div 
          className="fixed bg-white z-[30] overflow-y-auto scrollbar-right print:bg-transparent print:p-0 print:static"
          style={{
            top: 'var(--header-height)',
            bottom: 'var(--ticker-height)',
            left: isAr ? '0' : 'var(--sidebar-width)',
            right: isAr ? 'var(--sidebar-width)' : '0',
          }}
        >
          {content}
        </div>
      )}
    </AnimatePresence>
  );
};

export default EmployeeModal;
