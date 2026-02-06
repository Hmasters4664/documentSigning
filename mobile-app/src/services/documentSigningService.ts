import axios from 'axios';
import * as FileSystem from 'expo-file-system';
import { API_ENDPOINTS, API_BASE_URL } from '../config/api';

export interface SignatureParams {
  pdfUri: string;
  signerName: string;
  pageNumber: number;
  xPosition: number;
  yPosition: number;
  width?: number;
  height?: number;
  signatureImage?: string; // Base64 encoded image
  reason?: string;
  location?: string;
  seal?: boolean;
}

export interface SignatureResponse {
  success: boolean;
  message: string;
  signedFileUri?: string;
  error?: string;
}

class DocumentSigningService {
  /**
   * Check if the API server is running
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await axios.get(API_ENDPOINTS.healthCheck, {
        timeout: 5000,
      });
      return response.status === 200;
    } catch (error) {
      console.error('Health check failed:', error);
      return false;
    }
  }

  /**
   * Sign a PDF document and get the signed PDF back
   */
  async signDocument(params: SignatureParams): Promise<SignatureResponse> {
    try {
      const formData = new FormData();

      // Read the PDF file and add to form data
      const pdfInfo = await FileSystem.getInfoAsync(params.pdfUri);
      if (!pdfInfo.exists) {
        throw new Error('PDF file not found');
      }

      // Create file object for upload
      const pdfFile = {
        uri: params.pdfUri,
        type: 'application/pdf',
        name: 'document.pdf',
      } as any;

      formData.append('pdf_file', pdfFile);
      formData.append('signer_name', params.signerName);
      formData.append('page_number', params.pageNumber.toString());
      formData.append('x_position', params.xPosition.toString());
      formData.append('y_position', params.yPosition.toString());
      formData.append('width', (params.width || 200).toString());
      formData.append('height', (params.height || 50).toString());

      // Add signature image if provided
      if (params.signatureImage) {
        const signatureFile = {
          uri: params.signatureImage,
          type: 'image/png',
          name: 'signature.png',
        } as any;
        formData.append('signature_image', signatureFile);
      }

      // Choose endpoint based on seal option
      let endpoint = API_ENDPOINTS.sign;
      if (params.seal) {
        endpoint = API_ENDPOINTS.signAndSeal;
        formData.append('reason', params.reason || 'Document digitally signed');
        formData.append('location', params.location || 'Unknown');
      }

      // Make the request
      const response = await axios.post(endpoint, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        responseType: 'arraybuffer',
        timeout: 60000,
      });

      // Save the signed PDF
      const timestamp = new Date().getTime();
      const signedFileName = params.seal 
        ? `sealed_${timestamp}.pdf` 
        : `signed_${timestamp}.pdf`;
      const signedFileUri = `${FileSystem.documentDirectory}${signedFileName}`;

      // Convert arraybuffer to base64 and save
      const base64Data = this.arrayBufferToBase64(response.data);
      await FileSystem.writeAsStringAsync(signedFileUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      return {
        success: true,
        message: params.seal 
          ? 'Document signed and sealed successfully' 
          : 'Document signed successfully',
        signedFileUri,
      };
    } catch (error: any) {
      console.error('Error signing document:', error);
      return {
        success: false,
        message: 'Failed to sign document',
        error: error.message || 'Unknown error occurred',
      };
    }
  }

  /**
   * Convert ArrayBuffer to Base64 string
   */
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}

export const documentSigningService = new DocumentSigningService();
