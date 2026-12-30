
import { AppSettings } from '../types';

export interface ServerResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

class ServerService {
  private async request<T>(url: string, method: string = 'GET', body?: any): Promise<ServerResponse<T>> {
    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return {
        success: true,
        data,
      };
    } catch (error: any) {
      console.error('Server request failed:', error);
      return {
        success: false,
        error: error.message || 'Unknown error occurred',
      };
    }
  }

  /**
   * Test connection to the server
   * @param serverUrl The URL of the server
   */
  async testConnection(serverUrl: string): Promise<ServerResponse> {
    // We try to call a health check endpoint or just the root
    const url = serverUrl.endsWith('/') ? `${serverUrl}api/health` : `${serverUrl}/api/health`;
    return this.request(url);
  }

  /**
   * Register the application on the server
   */
  async registerApp(serverUrl: string, companyInfo: any): Promise<ServerResponse> {
    const url = serverUrl.endsWith('/') ? `${serverUrl}api/register` : `${serverUrl}/api/register`;
    return this.request(url, 'POST', companyInfo);
  }

  /**
   * Sync data to the server
   */
  async syncData(serverUrl: string, data: any): Promise<ServerResponse> {
    const url = serverUrl.endsWith('/') ? `${serverUrl}api/sync` : `${serverUrl}/api/sync`;
    return this.request(url, 'POST', data);
  }
}

export const serverService = new ServerService();
