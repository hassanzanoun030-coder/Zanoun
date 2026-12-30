import React from 'react';
import useSoundSettings from '../../hooks/useSoundSettings';
import { toast } from 'sonner';

const SettingsPage: React.FC = () => {
  const { setConfig, playSound, uploadCustomSound } = useSoundSettings();

  const handleUploadSound = async (file: File) => {
    try {
      await uploadCustomSound(file, 'error');
      setConfig({ useCustom: true, useDefaultFiles: false });
      playSound('error');
    } catch (error) {
      console.error('Failed to upload custom error sound:', error);
      toast.error('Failed to upload custom sound');
    }
  };

  return (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <span>Upload error sound</span>
      <input
        type="file"
        accept="audio/*"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void handleUploadSound(file);
          event.currentTarget.value = '';
        }}
      />
    </label>
  );
};

export default SettingsPage;
