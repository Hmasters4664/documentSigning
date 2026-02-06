import axios from 'axios';
import { API_ENDPOINTS } from '../config/api';

export interface TextField {
  text: string;
  pageNumber: number;
  xPosition: number;
  yPosition: number;
  fontSize?: number;
  fontName?: string;
  fontColor?: string;
  bold?: boolean;
  italic?: boolean;
  maxWidth?: number;
  id?: string; // For UI tracking
}

export interface DocumentTag {
  tagId: string;
  tagType: 'text' | 'signature' | 'date' | 'initial';
  label: string;
  pageNumber: number;
  xPosition: number;
  yPosition: number;
  width: number;
  height: number;
  required: boolean;
  placeholder?: string;
}

export interface DetectedTag {
  tagId: string;
  tagType: string;
  label: string;
  pageNumber: number;
  xPosition: number;
  yPosition: number;
  width: number;
  height: number;
  required: boolean;
  placeholder?: string;
  // UI state
  value?: string;
  filled?: boolean;
}

export interface SignatureParams {
  pdfFile: File;
  signerName: string;
  pageNumber: number;
  xPosition: number;
  yPosition: number;
  width?: number;
  height?: number;
  signatureImage?: Blob | null;
  reason?: string;
  location?: string;
  seal?: boolean;
  textFields?: TextField[];
}

export interface SignatureResponse {
  success: boolean;
  message: string;
  signedBlob?: Blob;
  error?: string;
}

export interface DetectTagsResponse {
  success: boolean;
  message: string;
  tags: DetectedTag[];
  totalPages: number;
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
   * Convert TextField to API format
   */
  private convertTextFieldsToAPI(textFields: TextField[]): object[] {
    return textFields.map((field) => ({
      text: field.text,
      page_number: field.pageNumber,
      x_position: field.xPosition,
      y_position: field.yPosition,
      font_size: field.fontSize || 12,
      font_name: field.fontName || 'Helvetica',
      font_color: field.fontColor || 'black',
      bold: field.bold || false,
      italic: field.italic || false,
      max_width: field.maxWidth,
    }));
  }

  /**
   * Sign a PDF document and get the signed PDF back
   */
  async signDocument(params: SignatureParams): Promise<SignatureResponse> {
    try {
      const formData = new FormData();

      formData.append('pdf_file', params.pdfFile);
      formData.append('signer_name', params.signerName);
      formData.append('page_number', params.pageNumber.toString());
      formData.append('x_position', params.xPosition.toString());
      formData.append('y_position', params.yPosition.toString());
      formData.append('width', (params.width || 200).toString());
      formData.append('height', (params.height || 50).toString());

      // Add signature image if provided
      if (params.signatureImage) {
        formData.append('signature_image', params.signatureImage, 'signature.png');
      }

      // Add text fields if provided
      const hasTextFields = params.textFields && params.textFields.length > 0;
      if (hasTextFields) {
        const apiTextFields = this.convertTextFieldsToAPI(params.textFields!);
        formData.append('text_fields', JSON.stringify(apiTextFields));
      }

      // Choose endpoint based on seal option and text fields
      let endpoint = API_ENDPOINTS.sign;
      if (params.seal && hasTextFields) {
        endpoint = API_ENDPOINTS.signSealWithTextFields;
        formData.append('reason', params.reason || 'Document digitally signed');
        formData.append('location', params.location || 'Unknown');
      } else if (params.seal) {
        endpoint = API_ENDPOINTS.signAndSeal;
        formData.append('reason', params.reason || 'Document digitally signed');
        formData.append('location', params.location || 'Unknown');
      } else if (hasTextFields) {
        endpoint = API_ENDPOINTS.signWithTextFields;
      }

      // Make the request
      const response = await axios.post(endpoint, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        responseType: 'blob',
        timeout: 60000,
      });

      return {
        success: true,
        message: params.seal
          ? 'Document signed and sealed successfully'
          : 'Document signed successfully',
        signedBlob: response.data,
      };
    } catch (error: unknown) {
      console.error('Error signing document:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      return {
        success: false,
        message: 'Failed to sign document',
        error: errorMessage,
      };
    }
  }

  /**
   * Get a preview of the signature
   */
  async getSignaturePreview(
    signerName: string,
    width: number = 200,
    height: number = 50,
    signatureImage?: Blob | null
  ): Promise<string | null> {
    try {
      const formData = new FormData();
      formData.append('signer_name', signerName);
      formData.append('width', width.toString());
      formData.append('height', height.toString());

      if (signatureImage) {
        formData.append('signature_image', signatureImage, 'signature.png');
      }

      const response = await axios.post(API_ENDPOINTS.signaturePreview, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        responseType: 'blob',
        timeout: 10000,
      });

      // Convert blob to data URL
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(response.data);
      });
    } catch (error) {
      console.error('Error getting signature preview:', error);
      return null;
    }
  }

  /**
   * Download the signed document
   */
  downloadSignedDocument(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  // ============================================================================
  // DOCUMENT TAGGING METHODS
  // ============================================================================

  /**
   * Detect tags in a tagged PDF document
   */
  async detectTags(pdfFile: File): Promise<DetectTagsResponse> {
    try {
      const formData = new FormData();
      formData.append('pdf_file', pdfFile);

      const response = await axios.post(API_ENDPOINTS.detectTags, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      // Convert snake_case to camelCase
      const tags: DetectedTag[] = response.data.tags.map((tag: any) => ({
        tagId: tag.tag_id,
        tagType: tag.tag_type,
        label: tag.label,
        pageNumber: tag.page_number,
        xPosition: tag.x_position,
        yPosition: tag.y_position,
        width: tag.width,
        height: tag.height,
        required: tag.required,
        placeholder: tag.placeholder,
        value: '',
        filled: false,
      }));

      return {
        success: response.data.success,
        message: response.data.message,
        tags,
        totalPages: response.data.total_pages,
      };
    } catch (error: any) {
      console.error('Error detecting tags:', error);
      return {
        success: false,
        message: error.response?.data?.detail || 'Failed to detect tags',
        tags: [],
        totalPages: 0,
      };
    }
  }

  /**
   * Fill a tagged document with values and optionally sign it
   */
  async fillTaggedDocument(params: {
    pdfFile: File;
    fieldValues: Record<string, string>;
    signerName?: string;
    signatureTagId?: string;
    signatureImage?: Blob | null;
    seal?: boolean;
    reason?: string;
    location?: string;
  }): Promise<SignatureResponse> {
    try {
      const formData = new FormData();
      formData.append('pdf_file', params.pdfFile);
      formData.append('field_values', JSON.stringify(params.fieldValues));

      if (params.signerName) {
        formData.append('signer_name', params.signerName);
      }
      if (params.signatureTagId) {
        formData.append('signature_tag_id', params.signatureTagId);
      }
      if (params.signatureImage) {
        formData.append('signature_image', params.signatureImage, 'signature.png');
      }

      // Choose endpoint based on whether sealing is requested
      const endpoint = params.seal
        ? API_ENDPOINTS.fillAndSealTaggedDocument
        : API_ENDPOINTS.fillTaggedDocument;

      // Add seal-specific params
      if (params.seal) {
        formData.append('reason', params.reason || 'Document digitally signed');
        formData.append('location', params.location || 'Unknown');
      }

      const response = await axios.post(endpoint, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        responseType: 'blob',
      });

      return {
        success: true,
        message: 'Document filled successfully',
        signedBlob: response.data,
      };
    } catch (error: any) {
      console.error('Error filling tagged document:', error);
      return {
        success: false,
        message: 'Failed to fill document',
        error: error.response?.data?.detail || error.message,
      };
    }
  }

  /**
   * Create a tagged document with placeholders
   */
  async createTaggedDocument(
    pdfFile: File,
    tags: DocumentTag[]
  ): Promise<SignatureResponse> {
    try {
      const formData = new FormData();
      formData.append('pdf_file', pdfFile);

      // Convert camelCase to snake_case for API
      const apiTags = tags.map((tag) => ({
        tag_id: tag.tagId,
        tag_type: tag.tagType,
        label: tag.label,
        page_number: tag.pageNumber,
        x_position: tag.xPosition,
        y_position: tag.yPosition,
        width: tag.width,
        height: tag.height,
        required: tag.required,
        placeholder: tag.placeholder || '',
      }));

      formData.append('tags', JSON.stringify(apiTags));

      const response = await axios.post(API_ENDPOINTS.tagDocument, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        responseType: 'blob',
      });

      return {
        success: true,
        message: 'Document tagged successfully',
        signedBlob: response.data,
      };
    } catch (error: any) {
      console.error('Error creating tagged document:', error);
      return {
        success: false,
        message: 'Failed to tag document',
        error: error.response?.data?.detail || error.message,
      };
    }
  }
}

export const documentSigningService = new DocumentSigningService();
