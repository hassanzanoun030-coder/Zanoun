import { NotificationSound } from '../../types';

export const notificationSoundOptions: {
  id: NotificationSound;
  labelAr: string;
  labelEn: string;
}[] = [
  { id: 'classic', labelAr: 'كلاسيكي', labelEn: 'Classic' },
  { id: 'digital', labelAr: 'رقمي', labelEn: 'Digital' },
  { id: 'chime', labelAr: 'جرس ناعم', labelEn: 'Soft Bell' },
  { id: 'modern', labelAr: 'عصري', labelEn: 'Modern' },
  { id: 'crystal', labelAr: 'كريستالي', labelEn: 'Crystal' },
  { id: 'marimba', labelAr: 'ماريمبا', labelEn: 'Marimba' },
  { id: 'gentle', labelAr: 'نسيم هادئ', labelEn: 'Gentle Breeze' },
  { id: 'ripple', labelAr: 'تموّج', labelEn: 'Ripple' },
  { id: 'bright', labelAr: 'إشراقة', labelEn: 'Bright' },
  { id: 'custom', labelAr: 'صوت مخصص', labelEn: 'Custom' },
];
