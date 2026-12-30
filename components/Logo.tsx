import React from 'react';
import { useApp } from '../AppContext';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const Logo: React.FC<LogoProps> = ({ className = '', size = 'md' }) => {
  const { settings } = useApp();
  const sizePx = size === 'sm' ? 80 : size === 'lg' ? 240 : 160;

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
    <div className={`flex flex-col items-center select-none ${className}`} dir="ltr">
      <div 
        className="flex items-center justify-center overflow-hidden"
        style={{ width: sizePx, height: sizePx * (2 / 3) }}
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
    </div>
  );
};

export default Logo;
