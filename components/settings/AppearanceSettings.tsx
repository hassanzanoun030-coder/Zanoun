import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { 
  Palette, 
  Type, 
  LayoutGrid, 
  Box, 
  Maximize2, 
  MoveHorizontal
} from 'lucide-react';
import { AppSettings } from '../../types';

const AppearanceSettings: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();

  const fontOptions: {id: AppSettings['fontFamily'], label: string}[] = [
    { id: 'Tajawal', label: 'Tajawal (Default)' },
    { id: 'Cairo', label: 'Cairo' },
    { id: 'Inter', label: 'Inter (Modern)' },
    { id: 'Almarai', label: 'Almarai (Clean)' },
    { id: 'Roboto', label: 'Roboto (Standard)' }
  ];

  return (
    <section className="neu-flat p-6 rounded-[32px] space-y-8">
      <div className="flex items-center gap-3 text-emerald-500 border-b border-gray-100 pb-3">
        <Palette size={24} />
        <h2 className="text-lg font-black text-gray-700">{t('appearanceCustomization')}</h2>
      </div>

      {/* Font Customization Section */}
      <div className="space-y-6">
        <div className="flex items-center gap-3 text-blue-500">
          <Type size={20} />
          <h3 className="text-base font-black text-gray-700">{t('fontCustomization')}</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Icon Font */}
          <div className="neu-inset p-5 rounded-[24px] space-y-4">
            <div className="flex items-center gap-2 text-blue-600 mb-2">
              <LayoutGrid size={16} />
              <h4 className="text-[10px] font-black uppercase tracking-widest">{t('iconFont')}</h4>
            </div>
            <div className="space-y-3">
              <select 
                className="w-full p-2.5 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.iconFont}
                onChange={(e) => updateSettings({ iconFont: e.target.value as any })}
              >
                {fontOptions.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <div className="flex items-center gap-3">
                <input 
                  type="number" min="10" max="40" value={settings.iconFontSize}
                  onChange={(e) => updateSettings({ iconFontSize: parseInt(e.target.value) || 16 })}
                  className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                />
                <input 
                  type="color" value={settings.iconFontColor}
                  onChange={(e) => updateSettings({ iconFontColor: e.target.value })}
                  className="w-full h-8 rounded-xl cursor-pointer border-none bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* Page Font */}
          <div className="neu-inset p-5 rounded-[24px] space-y-4">
            <div className="flex items-center gap-2 text-emerald-600 mb-2">
              <Box size={16} />
              <h4 className="text-[10px] font-black uppercase tracking-widest">{t('pageFont')}</h4>
            </div>
            <div className="space-y-3">
              <select 
                className="w-full p-2.5 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.pageFont}
                onChange={(e) => updateSettings({ pageFont: e.target.value as any })}
              >
                {fontOptions.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <div className="flex items-center gap-3">
                <input 
                  type="number" min="10" max="40" value={settings.pageFontSize}
                  onChange={(e) => updateSettings({ pageFontSize: parseInt(e.target.value) || 16 })}
                  className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                />
                <input 
                  type="color" value={settings.pageFontColor}
                  onChange={(e) => updateSettings({ pageFontColor: e.target.value })}
                  className="w-full h-8 rounded-xl cursor-pointer border-none bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* Menu Font */}
          <div className="neu-inset p-5 rounded-[24px] space-y-4">
            <div className="flex items-center gap-2 text-orange-600 mb-2">
              <LayoutGrid size={16} />
              <h4 className="text-[10px] font-black uppercase tracking-widest">{t('menuFont')}</h4>
            </div>
            <div className="space-y-3">
              <select 
                className="w-full p-2.5 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.menuFont}
                onChange={(e) => updateSettings({ menuFont: e.target.value as any })}
              >
                {fontOptions.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <div className="flex items-center gap-3">
                <input 
                  type="number" min="10" max="40" value={settings.menuSize}
                  onChange={(e) => updateSettings({ menuSize: parseInt(e.target.value) || 14 })}
                  className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                />
                <input 
                  type="color" value={settings.menuColor}
                  onChange={(e) => updateSettings({ menuColor: e.target.value })}
                  className="w-full h-8 rounded-xl cursor-pointer border-none bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* Heading Font */}
          <div className="neu-inset p-5 rounded-[24px] space-y-4">
            <div className="flex items-center gap-2 text-red-600 mb-2">
              <Type size={16} />
              <h4 className="text-[10px] font-black uppercase tracking-widest">{t('headingFont')}</h4>
            </div>
            <div className="space-y-3">
              <select 
                className="w-full p-2.5 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.headingFont}
                onChange={(e) => updateSettings({ headingFont: e.target.value as any })}
              >
                {fontOptions.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <div className="flex items-center gap-3">
                <input 
                  type="number" min="10" max="60" value={settings.headingSize}
                  onChange={(e) => updateSettings({ headingSize: parseInt(e.target.value) || 24 })}
                  className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                />
                <input 
                  type="color" value={settings.headingColor}
                  onChange={(e) => updateSettings({ headingColor: e.target.value })}
                  className="w-full h-8 rounded-xl cursor-pointer border-none bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* UI Font */}
          <div className="neu-inset p-5 rounded-[24px] space-y-4">
            <div className="flex items-center gap-2 text-purple-600 mb-2">
              <LayoutGrid size={16} />
              <h4 className="text-[10px] font-black uppercase tracking-widest">{t('uiFont')}</h4>
            </div>
            <div className="space-y-3">
              <select 
                className="w-full p-2.5 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.uiFont}
                onChange={(e) => updateSettings({ uiFont: e.target.value as any })}
              >
                {fontOptions.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <div className="flex items-center gap-3">
                <input 
                  type="number" min="10" max="40" value={settings.uiSize}
                  onChange={(e) => updateSettings({ uiSize: parseInt(e.target.value) || 16 })}
                  className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                />
                <input 
                  type="color" value={settings.uiColor}
                  onChange={(e) => updateSettings({ uiColor: e.target.value })}
                  className="w-full h-8 rounded-xl cursor-pointer border-none bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* Filter Font */}
          <div className="neu-inset p-5 rounded-[24px] space-y-4">
            <div className="flex items-center gap-2 text-cyan-600 mb-2">
              <Type size={16} />
              <h4 className="text-[10px] font-black uppercase tracking-widest">{t('filterFont')}</h4>
            </div>
            <div className="space-y-3">
              <select 
                className="w-full p-2.5 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.filterFont}
                onChange={(e) => updateSettings({ filterFont: e.target.value as any })}
              >
                {fontOptions.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <div className="flex items-center gap-3">
                <input 
                  type="number" min="10" max="40" value={settings.filterFontSize}
                  onChange={(e) => updateSettings({ filterFontSize: parseInt(e.target.value) || 14 })}
                  className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                />
                <input 
                  type="color" value={settings.filterFontColor}
                  onChange={(e) => updateSettings({ filterFontColor: e.target.value })}
                  className="w-full h-8 rounded-xl cursor-pointer border-none bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* General Font */}
          <div className="neu-inset p-5 rounded-[24px] space-y-4">
            <div className="flex items-center gap-2 text-gray-600 mb-2">
              <Type size={16} />
              <h4 className="text-[10px] font-black uppercase tracking-widest">{t('generalFont')}</h4>
            </div>
            <div className="space-y-3">
              <select 
                className="w-full p-2.5 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.fontFamily}
                onChange={(e) => updateSettings({ fontFamily: e.target.value as any })}
              >
                {fontOptions.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <div className="flex items-center gap-3">
                <input 
                  type="number" min="10" max="40" value={settings.fontSize}
                  onChange={(e) => updateSettings({ fontSize: parseInt(e.target.value) || 16 })}
                  className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                />
              </div>
            </div>
          </div>

          {/* Data Font */}
          <div className="neu-inset p-5 rounded-[24px] space-y-4">
            <div className="flex items-center gap-2 text-blue-500 mb-2">
              <Type size={16} />
              <h4 className="text-[10px] font-black uppercase tracking-widest">{t('dataFont')}</h4>
            </div>
            <div className="space-y-3">
              <select 
                className="w-full p-2.5 neu-button rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
                value={settings.dataFont}
                onChange={(e) => updateSettings({ dataFont: e.target.value as any })}
              >
                {fontOptions.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
              <div className="flex items-center gap-3">
                <input 
                  type="number" min="10" max="40" value={settings.dataFontSize}
                  onChange={(e) => updateSettings({ dataFontSize: parseInt(e.target.value) || 12 })}
                  className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                />
                <input 
                  type="color" value={settings.dataFontColor}
                  onChange={(e) => updateSettings({ dataFontColor: e.target.value })}
                  className="w-full h-8 rounded-xl cursor-pointer border-none bg-transparent"
                />
              </div>
              <div className="mt-3 space-y-2">
                <label className="text-[10px] font-black text-gray-500">{t('registeredDataFont')}</label>
                <div className="flex items-center gap-3">
                  <input
                    type="number" min="10" max="40" value={settings.registeredDataFontSize ?? settings.dataFontSize}
                    onChange={(e) => updateSettings({ registeredDataFontSize: parseInt(e.target.value) || settings.dataFontSize })}
                    className="w-20 p-2 neu-button rounded-xl text-center font-bold text-xs"
                  />
                  <input
                    type="color" value={settings.registeredDataFontColor ?? settings.dataFontColor}
                    onChange={(e) => updateSettings({ registeredDataFontColor: e.target.value })}
                    className="w-full h-8 rounded-xl cursor-pointer border-none bg-transparent"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Size Customization Section */}
      <div className="space-y-6 pt-6 border-t border-gray-100">
        <div className="flex items-center gap-3 text-purple-500">
          <Maximize2 size={20} />
          <h3 className="text-base font-black text-gray-700">{t('sizeCustomization')}</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Page Icons Size */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('pageIconsSize')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="12" max="48" value={settings.pageIconSize}
                onChange={(e) => updateSettings({ pageIconSize: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{settings.pageIconSize}</span>
            </div>
          </div>

          {/* Filter Icons Size */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('filterIconsSize')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="12" max="48" value={settings.filterIconSize}
                onChange={(e) => updateSettings({ filterIconSize: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{settings.filterIconSize}</span>
            </div>
          </div>

          {/* Main Menu Size */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('mainMenuSize')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="150" max="400" value={settings.mainMenuSize}
                onChange={(e) => updateSettings({ mainMenuSize: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-8">{settings.mainMenuSize}</span>
            </div>
          </div>

          {/* Top Bar Size */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('topBarSize')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="48" max="120" value={settings.topBarSize}
                onChange={(e) => updateSettings({ topBarSize: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{settings.topBarSize}</span>
            </div>
          </div>

          {/* Filter Bar Size */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('filterBarSize')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="32" max="42" value={Math.min(settings.filterBarSize, 42)}
                onChange={(e) => updateSettings({ filterBarSize: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{settings.filterBarSize}</span>
            </div>
          </div>

          {/* Title Bar Size */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('titleBarSize')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="40" max="48" value={Math.min(settings.titleBarSize, 48)}
                onChange={(e) => updateSettings({ titleBarSize: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{Math.min(settings.titleBarSize, 48)}</span>
            </div>
          </div>

          {/* Toggle Arrow Size */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('toggleArrowSize')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="8" max="32" value={settings.toggleSize}
                onChange={(e) => updateSettings({ toggleSize: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{settings.toggleSize}</span>
            </div>
          </div>

          {/* Toggle Arrow Width */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('toggleArrowWidth')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="12" max="64" value={settings.toggleWidth}
                onChange={(e) => updateSettings({ toggleWidth: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{settings.toggleWidth}</span>
            </div>
          </div>

          {/* Sidebar Item Height */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('sidebarItemHeight')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="32" max="80" value={settings.sidebarItemHeight}
                onChange={(e) => updateSettings({ sidebarItemHeight: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{settings.sidebarItemHeight}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Marquee Customization Section */}
      <div className="space-y-6 pt-6 border-t border-gray-100">
        <div className="flex items-center gap-3 text-orange-500">
          <MoveHorizontal size={20} />
          <h3 className="text-base font-black text-gray-700">{t('movingTicker')}</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Marquee Size */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('fontSize')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="10" max="32" value={settings.marqueeSize}
                onChange={(e) => updateSettings({ marqueeSize: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-6">{settings.marqueeSize}</span>
            </div>
          </div>

          {/* Marquee Transparency */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('transparency')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="10" max="100" value={settings.marqueeOpacity}
                onChange={(e) => updateSettings({ marqueeOpacity: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-8">{settings.marqueeOpacity}%</span>
            </div>
          </div>

          {/* Marquee Speed */}
          <div className="neu-inset p-4 rounded-2xl space-y-2">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('speed')}</label>
            <div className="flex items-center gap-3">
              <input 
                type="range" min="10" max="100" value={settings.marqueeSpeed}
                onChange={(e) => updateSettings({ marqueeSpeed: parseInt(e.target.value) })}
                className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
              />
              <span className="text-[10px] font-black text-gray-600 w-8">{settings.marqueeSpeed}</span>
            </div>
          </div>

          {/* Show/Hide Toggle */}
          <div className="neu-inset p-4 rounded-2xl flex items-center justify-between">
            <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{t('enableTicker')}</label>
            <button 
              onClick={() => updateSettings({ showMarquee: !settings.showMarquee })}
              className={`w-12 h-6 rounded-full transition-all relative ${settings.showMarquee ? 'bg-emerald-500' : 'bg-gray-300'}`}
            >
              <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${settings.showMarquee ? 'right-1' : 'right-7'}`} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AppearanceSettings;
