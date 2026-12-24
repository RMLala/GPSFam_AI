export type AppForgeLicenseMode = 'individual';

export const APPFORGE_V3_CONFIG = {
  standardVersion: 'V3.1',
  productId: 'GPSFAMILY',
  appName: 'GPSFamily',
  applicationId: 'com.gpsfamily.app',
  version: '1.0.0',
  versionCode: 1,
  licenseMode: 'individual' as AppForgeLicenseMode,
  workspaceCollaborationEnabled: false,
  ownerMasterEnabled: false,
  trialHours: 168,
  trialDays: 7,
  licenseApiBase: 'https://appforge-license-api.lalainaadclick.workers.dev',
  androidDeliveryTarget: 'api29Release',
  signature: 'AppForge Studio',
  origin: 'Made in Madagascar',
  supportEmail: 'lalainaadclick@gmail.com',
} as const;
