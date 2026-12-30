import React from 'react';
import { useTranslation } from 'react-i18next';
import { User, Mail, Phone } from 'lucide-react';

interface ManagerCardProps {
  title: string;
  name: string;
  email: string;
  phone: string;
  onNameChange: (val: string) => void;
  onEmailChange: (val: string) => void;
  onPhoneChange: (val: string) => void;
  iconColor?: string;
}

const ManagerCard: React.FC<ManagerCardProps> = ({
  title,
  name,
  email,
  phone,
  onNameChange,
  onEmailChange,
  onPhoneChange,
  iconColor = 'text-indigo-500'
}) => {
  const { t } = useTranslation();

  return (
    <div className="neu-flat p-5 rounded-[28px] space-y-4">
      <div className={`flex items-center gap-2 ${iconColor} border-b border-gray-100 pb-2`}>
        <User size={16} />
        <h3 className="text-[11px] font-black text-gray-700 uppercase tracking-wider">{title}</h3>
      </div>
      
      <div className="space-y-3">
        <div className="space-y-1">
          <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('name')}</label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={10} />
            <input 
              type="text"
              className="w-full p-2 pl-8 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder={t('name')}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('email')}</label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={10} />
            <input 
              type="email"
              className="w-full p-2 pl-8 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              placeholder="zanounsystems@gmail.com"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[8px] font-black text-gray-400 uppercase tracking-widest px-1">{t('phone')}</label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={10} />
            <input 
              type="text"
              className="w-full p-2 pl-8 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-[10px]"
              value={phone}
              onChange={(e) => onPhoneChange(e.target.value)}
              placeholder="+966..."
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ManagerCard;
