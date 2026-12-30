import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Phone, Mail, MessageSquare, Globe, Info } from 'lucide-react';
import pkg from '../../package.json';

const ContactSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings } = useApp();
  const isAr = settings.language === 'ar';

  const contactItems = [
    {
      label: 'WHATSAPP',
      value: '201009228334+',
      icon: <MessageSquare size={20} className="text-emerald-500" />,
      bg: 'bg-emerald-50/50',
      type: 'flat'
    },
    {
      label: 'EMAIL',
      value: 'zanounsystems@gmail.com',
      icon: <Mail size={20} className="text-blue-500" />,
      bg: 'bg-blue-50/50',
      type: 'flat'
    },
    {
      label: 'WEBSITE',
      value: 'www.hassanzanoun.com',
      icon: <Globe size={20} className="text-purple-500" />,
      bg: 'bg-purple-50/50',
      type: 'flat'
    },
    {
      label: 'VERSION',
      value: pkg.version,
      icon: <Info size={20} className="text-amber-500" />,
      bg: 'bg-amber-50/50',
      type: 'inset'
    }
  ];

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8 pb-10"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <section className="neu-flat p-8 rounded-[40px] space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-6">
          <div className="flex items-center gap-3 text-indigo-500">
            <Phone size={24} />
            <h2 className="text-xl font-black text-gray-700">{t('contactSettings')}</h2>
          </div>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {contactItems.map((item) => (
            <div 
              key={item.label}
              className={`${item.type === 'flat' ? 'neu-flat' : 'neu-inset'} p-6 rounded-[32px] flex items-center justify-between group hover:scale-[1.02] transition-all cursor-pointer`}
              onClick={() => {
                if (item.label === 'EMAIL') window.location.href = `mailto:${item.value}`;
                if (item.label === 'WHATSAPP') window.open(`https://wa.me/${item.value.replace('+', '')}`, '_blank');
                if (item.label === 'WEBSITE') window.open(`https://${item.value}`, '_blank');
              }}
            >
              <div className={`flex flex-col ${isAr ? 'items-start' : 'items-start'} flex-1 px-4`}>
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                  {item.label}
                </span>
                <span className="text-[14px] font-black text-gray-700 break-all">
                  {item.value}
                </span>
              </div>
              
              <div className={`p-4 rounded-2xl ${item.type === 'flat' ? 'neu-inset' : 'neu-button'} ${item.bg} flex items-center justify-center`}>
                {item.icon}
              </div>
            </div>
          ))}
        </div>
      </section>
    </motion.div>
  );
};

export default ContactSettingsTab;
