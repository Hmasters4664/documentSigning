// API Configuration
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export const API_ENDPOINTS = {
  healthCheck: `${API_BASE_URL}/`,
  sign: `${API_BASE_URL}/sign`,
  signAndSave: `${API_BASE_URL}/sign-and-save`,
  signAndSeal: `${API_BASE_URL}/sign-and-seal`,
  signSealAndSave: `${API_BASE_URL}/sign-seal-and-save`,
  generateCertificate: `${API_BASE_URL}/generate-certificate`,
  addTextFields: `${API_BASE_URL}/add-text-fields`,
  signWithTextFields: `${API_BASE_URL}/sign-with-text-fields`,
  signSealWithTextFields: `${API_BASE_URL}/sign-seal-with-text-fields`,
  signaturePreview: `${API_BASE_URL}/signature-preview`,
  // Document tagging endpoints
  tagDocument: `${API_BASE_URL}/tag-document`,
  detectTags: `${API_BASE_URL}/detect-tags`,
  fillTaggedDocument: `${API_BASE_URL}/fill-tagged-document`,
  fillAndSealTaggedDocument: `${API_BASE_URL}/fill-and-seal-tagged-document`,
  // Authentication endpoints
  register: `${API_BASE_URL}/auth/register`,
  login: `${API_BASE_URL}/auth/login`,
  refreshToken: `${API_BASE_URL}/auth/refresh`,
  me: `${API_BASE_URL}/auth/me`,
  changePassword: `${API_BASE_URL}/auth/change-password`,
  // Document management endpoints
  documents: `${API_BASE_URL}/documents`,
  // Workflow endpoints
  workflows: `${API_BASE_URL}/workflows`,
  // Pending signatures for logged-in user
  pendingSignatures: `${API_BASE_URL}/me/pending-signatures`,
  // Signing endpoints (for recipients)
  signing: `${API_BASE_URL}/signing`,
};

export { API_BASE_URL };
