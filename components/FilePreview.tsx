
import React from 'react';
import { motion } from 'framer-motion';

interface FilePreviewProps {
  children: React.ReactNode;
  isAr: boolean;
}

export const FilePreview: React.FC<FilePreviewProps> = ({
  children,
  isAr
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="flex flex-col min-h-full"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Content Area */}
      <div className="flex-1 overflow-hidden">
        <div id="printable-content" className="a4-container h-full custom-scrollbar">
          {children}
        </div>
      </div>
    </motion.div>
  );
};
