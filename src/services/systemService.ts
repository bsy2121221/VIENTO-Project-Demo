// Real API (Phase 0). Used to check that the frontend can reach the VIENTO API.
import { apiClient } from '@/lib/apiClient'

export interface ApiInfo {
  name: string
  version: string
  environment: string
  serverTimeUtc: string
}

export interface DatabasePing {
  serverTimeUtc: string
  databaseName: string
  serverName: string
  sqlVersion: string
}

export const systemService = {
  /** GET /api/v1/system/info */
  info: () => apiClient.get<ApiInfo>('/system/info'),
  /** GET /api/v1/system/ping-db (runs dbo.usp_System_Ping) */
  pingDatabase: () => apiClient.get<DatabasePing>('/system/ping-db'),
}
