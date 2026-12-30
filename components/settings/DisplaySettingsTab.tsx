import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import AppearanceSettings from './AppearanceSettings';
import GraphicsSettings from './GraphicsSettings';

const DisplaySettingsTab: React.FC = () => {
  const { t } = useTranslation();

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AppearanceSettings />
        <GraphicsSettings />
      </div>
    </motion.div>
  );
};

export default DisplaySettingsTab;
