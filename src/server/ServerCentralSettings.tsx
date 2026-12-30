import React from 'react';
import SettingsPage from '../../pages/Settings';

export const ServerCentralSettings: React.FC = () => {
  return (
    <SettingsPage
      hideDeveloperTile
      allowedTabs={[
        'general',
        'database',
        'print',
        'security',
        'signatures',
        'managers',
        'cloud',
        'accounts',
        'backup',
        'contact',
        'webapp',
      ]}
    />
  );
};

export default ServerCentralSettings;
