import React, { useRef, useEffect } from 'react';
import { useArrowNavigation } from '../hooks/useArrowNavigation';
import { motion } from 'framer-motion';
import { X, FileSpreadsheet, Download } from 'lucide-react';
import { FullPageModal } from './common/FullPageModal';

interface ExcelSheetViewProps {
  isAr: boolean;
  title: string;
  id: string;
  data: {
    headers: string[];
    rows: (string | number | boolean | null | undefined)[][];
  };
  onClose: () => void;
  onExport?: () => void;
  onPrint?: () => void;
  metadata?: { label: string; value: string }[];
}

export const ExcelSheetView: React.FC<ExcelSheetViewProps> = ({
  isAr,
  title,
  id,
  data,
  onClose,
  onExport,
  onPrint,
  metadata = []
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  useArrowNavigation(containerRef);

  return (
    <FullPageModal isOpen={true} onClose={onClose} contentClassName="max-w-7xl overflow-hidden">
      <motion.div
        ref={containerRef}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="w-full h-full flex items-center justify-center overflow-hidden font-['Tajawal']"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="w-full h-full bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="bg-[#10b981] p-4 flex justify-between items-center text-white">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/20 rounded-lg">
              <FileSpreadsheet size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold leading-tight">{title}</h2>
              <p className="text-xs opacity-80 font-mono tracking-wider">#{id}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onExport && (
              <button
                onClick={onExport}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                title={isAr ? 'تصدير' : 'Export'}
              >
                <Download size={20} />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <X size={24} />
            </button>
          </div>
        </div>

        {/* Toolbar/Metadata */}
        {metadata.length > 0 && (
          <div className="bg-gray-50 border-b border-gray-200 p-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {metadata.map((item, idx) => (
              <div key={`meta-${idx}-${item.label}`} className="flex flex-col">
                <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{item.label}</span>
                <span className="text-sm font-black text-gray-700 truncate">{item.value || '-'}</span>
              </div>
            ))}
          </div>
        )}

        {/* Excel Body */}
        <div className="flex-1 overflow-auto p-6 bg-gray-100">
          <div className="bg-white shadow-sm border border-gray-200 rounded-sm inline-block min-w-full">
            <table className="table-sticky w-full border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50">
                  <th className="w-10 border border-gray-300 bg-gray-100"></th>
                  {data.headers.map((header, idx) => (
                    <th
                      key={`hdr-${idx}-${header}`}
                      className="border border-gray-300 px-4 py-2 text-center font-bold text-gray-600 bg-gray-100 min-w-[120px]"
                    >
                      {String.fromCharCode(65 + idx)}
                    </th>
                  ))}
                </tr>
                <tr className="bg-gray-50">
                  <th className="border border-gray-300 bg-gray-100 text-[10px] text-gray-400">1</th>
                  {data.headers.map((header, idx) => (
                    <th
                      key={`hdrlabel-${idx}-${header}`}
                      className="border border-gray-300 px-4 py-2 text-center font-black text-[#10b981] bg-[#ecfdf5]"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, rowIdx) => (
                  <tr key={`row-${rowIdx}`} className="hover:bg-blue-50/30 transition-colors">
                    <td className="border border-gray-300 bg-gray-100 text-[10px] text-gray-400 text-center font-bold">
                      {rowIdx + 2}
                    </td>
                    {row.map((cell, cellIdx) => {
                      let cellColor = 'text-gray-700';
                      let bgColor = 'transparent';
                      
                      // Add some logic for coloring based on content or position
                      if (typeof cell === 'number') cellColor = 'text-blue-600 font-mono';
                      if (cell === true || cell === 'تم' || cell === 'Done') {
                        cellColor = 'text-emerald-600 font-bold';
                        bgColor = 'bg-emerald-50/50';
                      }
                      if (cell === false || cell === 'منتظر' || cell === 'Wait') {
                        cellColor = 'text-orange-600 font-bold';
                        bgColor = 'bg-orange-50/50';
                      }

                      return (
                        <td
                          key={`cell-${rowIdx}-${cellIdx}`}
                          className={`border border-gray-200 px-4 py-2 text-center relative ${cellColor} ${bgColor} group/cell overflow-hidden transition-all duration-200 hover:z-10`}
                        >
                          <motion.div 
                            whileHover={{ scale: 1.05 }}
                            className="w-full h-full flex items-center justify-center pointer-events-none"
                          >
                            {cell === true ? (isAr ? 'نعم' : 'Yes') : cell === false ? (isAr ? 'لا' : 'No') : cell ?? '-'}
                          </motion.div>
                          <div className="absolute inset-0 border-2 border-blue-500 opacity-0 group-hover/cell:opacity-100 pointer-events-none transition-opacity" />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 border-t border-gray-200 p-2 flex justify-between items-center text-[10px] text-gray-400 font-bold uppercase tracking-widest">
          <div>{isAr ? 'جاهز' : 'Ready'}</div>
          <div className="flex gap-4">
            <span>{data.rows.length} {isAr ? 'صفوف' : 'Rows'}</span>
            <span>{data.headers.length} {isAr ? 'أعمدة' : 'Columns'}</span>
          </div>
        </div>
      </div>
    </motion.div>
    </FullPageModal>  );
};

export default ExcelSheetView;