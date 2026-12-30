/**
 * إدارة خدمة Windows للسيرفر
 * تسجيل وإلغاء تسجيل الخدمة
 */

import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';

export class WindowsServiceManager {
  private static readonly SERVICE_NAME = 'ZanounServer';
  private static readonly DISPLAY_NAME = 'Zanoun Server Service';
  private static readonly DESCRIPTION = 'Backend server service for Zanoun application';

  /**
   * تحقق مما إذا كانت الخدمة مثبتة
   */
  static isServiceInstalled(): boolean {
    try {
      const result = execSync(`sc query ${this.SERVICE_NAME}`, {
        encoding: 'utf-8',
        windowsHide: true,
      });
      return result.includes('SERVICE_NAME');
    } catch {
      return false;
    }
  }

  /**
   * تحقق مما إذا كانت الخدمة قيد التشغيل
   */
  static isServiceRunning(): boolean {
    try {
      const result = execSync(`sc query ${this.SERVICE_NAME}`, {
        encoding: 'utf-8',
        windowsHide: true,
      });
      return result.includes('RUNNING');
    } catch {
      return false;
    }
  }

  /**
   * ثبّت الخدمة
   */
  static installService(servicePath: string, workingDir: string): boolean {
    try {
      // تحقق من أن الملف موجود
      if (!fs.existsSync(servicePath)) {
        throw new Error(`Service executable not found: ${servicePath}`);
      }

      // انسخ الملف إلى موقع النظام
      const systemPath = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Zanoun', 'server.exe');
      const systemDir = path.dirname(systemPath);

      if (!fs.existsSync(systemDir)) {
        fs.mkdirSync(systemDir, { recursive: true });
      }

      fs.copyFileSync(servicePath, systemPath);

      // سجّل الخدمة
      const command = `sc create ${this.SERVICE_NAME} binPath= "${systemPath}" start= auto displayName= "${this.DISPLAY_NAME}"`;

      execSync(command, {
        windowsHide: true,
      });

      // عيّن الوصف
      execSync(`sc description ${this.SERVICE_NAME} "${this.DESCRIPTION}"`, {
        windowsHide: true,
      });

      // اسمح للخدمة بالتفاعل مع سطح المكتب (إذا لزم الأمر)
      execSync(
        `reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\${this.SERVICE_NAME}" /v Type /t REG_DWORD /d 16 /f`,
        {
          windowsHide: true,
        }
      );

      return true;
    } catch (error) {
      console.error('Failed to install service:', error);
      return false;
    }
  }

  /**
   * ابدأ الخدمة
   */
  static startService(): boolean {
    try {
      execSync(`net start ${this.SERVICE_NAME}`, {
        windowsHide: true,
      });
      return true;
    } catch (error) {
      console.error('Failed to start service:', error);
      return false;
    }
  }

  /**
   * أوقف الخدمة
   */
  static stopService(): boolean {
    try {
      execSync(`net stop ${this.SERVICE_NAME}`, {
        windowsHide: true,
      });
      return true;
    } catch (error) {
      console.error('Failed to stop service:', error);
      return false;
    }
  }

  /**
   * ألغِ تسجيل الخدمة
   */
  static uninstallService(): boolean {
    try {
      // أوقف الخدمة أولاً
      if (this.isServiceRunning()) {
        this.stopService();
      }

      // احذف الخدمة
      execSync(`sc delete ${this.SERVICE_NAME}`, {
        windowsHide: true,
      });

      // احذف الملف
      const systemPath = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Zanoun', 'server.exe');
      if (fs.existsSync(systemPath)) {
        fs.unlinkSync(systemPath);
      }

      return true;
    } catch (error) {
      console.error('Failed to uninstall service:', error);
      return false;
    }
  }

  /**
   * احصل على حالة الخدمة
   */
  static getServiceStatus(): {
    installed: boolean;
    running: boolean;
    status: string;
  } {
    const installed = this.isServiceInstalled();
    const running = installed && this.isServiceRunning();

    return {
      installed,
      running,
      status: installed ? (running ? 'Running' : 'Stopped') : 'Not Installed',
    };
  }

  /**
   * استعيد الخدمة
   */
  static restartService(): boolean {
    try {
      if (this.isServiceRunning()) {
        this.stopService();
      }

      // انتظر قليلاً
      return new Promise<boolean>((resolve) => {
        setTimeout(() => {
          resolve(this.startService());
        }, 1000);
      }) as any;
    } catch (error) {
      console.error('Failed to restart service:', error);
      return false;
    }
  }
}
