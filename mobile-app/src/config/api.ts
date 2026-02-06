// API Configuration
// Change this to your server's IP address when testing on a physical device
// For iOS simulator, use localhost
// For Android emulator, use 10.0.2.2

const DEV_API_URL = 'http://localhost:8000';
const ANDROID_EMULATOR_API_URL = 'http://10.0.2.2:8000';

// Detect platform and use appropriate URL
import { Platform } from 'react-native';

export const API_BASE_URL = Platform.select({
  ios: DEV_API_URL,
  android: ANDROID_EMULATOR_API_URL,
  default: DEV_API_URL,
});

export const API_ENDPOINTS = {
  healthCheck: `${API_BASE_URL}/`,
  sign: `${API_BASE_URL}/sign`,
  signAndSave: `${API_BASE_URL}/sign-and-save`,
  signAndSeal: `${API_BASE_URL}/sign-and-seal`,
  signSealAndSave: `${API_BASE_URL}/sign-seal-and-save`,
  generateCertificate: `${API_BASE_URL}/generate-certificate`,
};
