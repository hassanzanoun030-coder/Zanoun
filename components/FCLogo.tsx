import React from 'react';
import { useApp } from '../AppContext';

interface FCLogoProps {
  className?: string;
  size?: number;
}

const FCLogo: React.FC<FCLogoProps> = ({ className = '', size = 40 }) => {
  const { settings } = useApp();
  const DEFAULT_LOGO = './logo.png';

  const resolveLogo = (logo?: string) => {
    const finalLogo = logo || DEFAULT_LOGO;
    if (finalLogo.startsWith('http') || finalLogo.startsWith('data:')) {
      return finalLogo;
    }
    return new URL(finalLogo, window.location.href).href;
  };

  const currentLogo = settings.developerLogo || settings.logo;
  const isDefaultLogo = !currentLogo || currentLogo === '/logo.png' || currentLogo === 'logo.png' || currentLogo === '/logo.svg' || currentLogo === '/logo.ico' || currentLogo === '/LOGO system.png' || currentLogo === 'LOGO system.png';

  return (
    <div 
      className={`flex items-center justify-center overflow-hidden ${className}`}
      style={{ width: size, height: size * (2 / 3) }}
    >
      <img 
        src={resolveLogo(isDefaultLogo ? DEFAULT_LOGO : currentLogo)} 
        alt="Zanoun" 
        className="w-full h-full object-contain"
        referrerPolicy="no-referrer"
        onError={(e) => {
          e.currentTarget.src = resolveLogo(DEFAULT_LOGO);
        }}
      />
    </div>
  );
};

export default FCLogo;
