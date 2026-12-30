import React from 'react';
import { useApp } from '../AppContext';

interface ZLogoProps {
  className?: string;
  size?: number;
  hideText?: boolean;
}

/**
 * ZLogo - Developer Logo (Zanoun Systems)
 * This logo is for the developer and can be updated via developer settings.
 */
const ZLogo: React.FC<ZLogoProps> = ({ className = '', size = 120, hideText = false }) => {
  const { settings } = useApp();

  const DEFAULT_LOGO = './logo.png';

  const resolveLogo = (logo?: string) => {
    const finalLogo = logo || DEFAULT_LOGO;
    if (finalLogo.startsWith('http') || finalLogo.startsWith('data:')) {
      return finalLogo;
    }
    return new URL(finalLogo, window.location.href).href;
  };

  const isCustomLogo = settings.developerLogo && settings.developerLogo !== '/logo.png' && settings.developerLogo !== 'logo.png' && settings.developerLogo !== '/logo.ico' && settings.developerLogo !== 'logo.ico' && settings.developerLogo !== '/logo.svg' && settings.developerLogo !== 'logo.svg' && settings.developerLogo !== '/LOGO system.png' && settings.developerLogo !== 'LOGO system.png';
  const logoSource = resolveLogo(isCustomLogo ? settings.developerLogo : DEFAULT_LOGO);

  return (
    <div 
      className={`flex flex-col items-center justify-center select-none overflow-hidden rounded-xl bg-white p-1 shadow-sm ring-1 ring-[#702638]/10 ${className}`}
      style={{ width: size, aspectRatio: '3 / 2' }}
    >
      <img 
        src={logoSource} 
        alt="Zanoun" 
        data-brand-logo={!isCustomLogo ? 'true' : undefined}
        className="h-full w-full object-contain"
        referrerPolicy="no-referrer" 
        onError={(e) => {
          e.currentTarget.src = resolveLogo(DEFAULT_LOGO);
        }}
      />
    </div>
  );
};

export default ZLogo;
