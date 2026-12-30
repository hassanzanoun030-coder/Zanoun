/**
 * نظام التحديثات التلقائية
 * يتعامل مع فحص وتحميل التحديثات
 */

import fs from 'fs';
import path from 'path';
import https from 'https';
import { execSync } from 'child_process';
import os from 'os';

export interface UpdateInfo {
  version: string;
  releaseDate: string;
  downloadUrl: string;
  changelog: string;
  fileSize: number;
  checksum: string;
}

export interface UpdateStatus {
  isAvailable: boolean;
  currentVersion: string;
  latestVersion: string;
  updateInfo?: UpdateInfo;
  progress?: number;
  error?: string;
}

export class AutoUpdater {
  private static readonly UPDATE_CHECK_INTERVAL = 3600000; // ساعة واحدة
  private static readonly TEMP_DIR = path.join(os.tmpdir(), 'zanoun-updates');
  private static checkIntervalId: NodeJS.Timeout | null = null;

  static {
    // تأكد من وجود مجلد التحديثات المؤقت
    if (!fs.existsSync(this.TEMP_DIR)) {
      fs.mkdirSync(this.TEMP_DIR, { recursive: true });
    }
  }

  /**
   * احصل على الإصدار الحالي من package.json
   */
  static getCurrentVersion(appPath: string): string {
    try {
      const packageJsonPath = path.join(appPath, 'package.json');
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      return packageJson.version || '1.0.0';
    } catch {
      return '1.0.0';
    }
  }

  /**
   * تحقق من توفر تحديثات جديدة
   */
  static async checkForUpdates(
    currentVersion: string,
    updateServerUrl: string
  ): Promise<UpdateStatus> {
    try {
      const response = await this.fetchUpdateInfo(updateServerUrl);

      if (!response) {
        return {
          isAvailable: false,
          currentVersion,
          latestVersion: currentVersion,
        };
      }

      const isNewerVersion = this.compareVersions(response.version, currentVersion) > 0;

      return {
        isAvailable: isNewerVersion,
        currentVersion,
        latestVersion: response.version,
        updateInfo: isNewerVersion ? response : undefined,
      };
    } catch (error) {
      return {
        isAvailable: false,
        currentVersion,
        latestVersion: currentVersion,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * احصل على معلومات التحديث من السيرفر
   */
  private static fetchUpdateInfo(url: string): Promise<UpdateInfo | null> {
    return new Promise((resolve) => {
      https
        .get(url, (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            try {
              resolve(JSON.parse(data));
            } catch {
              resolve(null);
            }
          });
        })
        .on('error', () => resolve(null));
    });
  }

  /**
   * قارن إصدارين
   * العودة: 1 إذا كان الإصدار الأول أحدث، -1 إذا كان الثاني أحدث، 0 إذا كانا متساويين
   */
  static compareVersions(v1: string, v2: string): number {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);

    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;

      if (p1 > p2) return 1;
      if (p1 < p2) return -1;
    }

    return 0;
  }

  /**
   * حمّل التحديث
   */
  static async downloadUpdate(updateInfo: UpdateInfo): Promise<string> {
    return new Promise((resolve, reject) => {
      const filename = `zanoun-${updateInfo.version}.exe`;
      const filepath = path.join(this.TEMP_DIR, filename);

      const file = fs.createWriteStream(filepath);

      https
        .get(updateInfo.downloadUrl, (res) => {
          res.pipe(file);

          file.on('finish', () => {
            file.close();
            resolve(filepath);
          });

          file.on('error', () => {
            fs.unlink(filepath, () => {});
            reject(new Error('Failed to download update'));
          });
        })
        .on('error', (err) => {
          fs.unlink(filepath, () => {});
          reject(err);
        });
    });
  }

  /**
   * ثبّت التحديث
   */
  static async installUpdate(exePath: string, destinationPath: string): Promise<void> {
    try {
      // قم بتشغيل المثبت
      execSync(`"${exePath}" /S /D="${destinationPath}"`, {
        windowsHide: true,
        stdio: 'ignore',
      } as any);
    } catch (error) {
      throw new Error(`Failed to install update: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   ابدأ التحقق الدوري عن التحديثات
   */
  static startAutoCheckUpdates(
    currentVersion: string,
    updateServerUrl: string,
    callback: (status: UpdateStatus) => void
  ): void {
    // تحقق فوراً
    this.checkForUpdates(currentVersion, updateServerUrl).then(callback);

    // ثم تحقق دورياً
    this.checkIntervalId = setInterval(() => {
      this.checkForUpdates(currentVersion, updateServerUrl).then(callback);
    }, this.UPDATE_CHECK_INTERVAL);
  }

  /**
   * توقف التحقق الدوري عن التحديثات
   */
  static stopAutoCheckUpdates(): void {
    if (this.checkIntervalId) {
      clearInterval(this.checkIntervalId);
      this.checkIntervalId = null;
    }
  }

  /**
   * امسح ملفات التحديثات المؤقتة
   */
  static cleanupTempFiles(): void {
    try {
      if (fs.existsSync(this.TEMP_DIR)) {
        const files = fs.readdirSync(this.TEMP_DIR);
        for (const file of files) {
          fs.unlinkSync(path.join(this.TEMP_DIR, file));
        }
      }
    } catch (error) {
      console.error('Failed to cleanup temp files:', error);
    }
  }
}
