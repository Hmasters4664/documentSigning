import axios from 'axios';
import { API_ENDPOINTS } from '../config/api';

// Types
export interface Recipient {
    id?: number;
    email: string;
    name: string;
    order: number;
    status?: string;
    signed_at?: string;
    viewed_at?: string;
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
    recipientEmail?: string;  // Which recipient this tag is assigned to
}

export interface SavedDocument {
    id: number;
    filename: string;
    original_filename: string;
    file_size?: number;
    is_template: boolean;
    tags?: DocumentTag[];
    created_at: string;
}

export interface Workflow {
    id: number;
    name: string;
    description?: string;
    status: 'draft' | 'pending' | 'in_progress' | 'completed' | 'cancelled' | 'expired';
    message?: string;
    tags?: DocumentTag[];
    expires_at?: string;
    created_at: string;
    completed_at?: string;
    document?: SavedDocument;
    recipients: Recipient[];
}

export interface WorkflowCreateData {
    name: string;
    description?: string;
    message?: string;
    tags?: DocumentTag[];
    recipients: Omit<Recipient, 'id' | 'status' | 'signed_at' | 'viewed_at'>[];
    expires_in_days?: number;
}

export interface WorkflowUpdateData {
    name?: string;
    description?: string;
    message?: string;
    tags?: DocumentTag[];
}

export interface SigningContext {
    workflow_id: number;
    workflow_name: string;
    document_id: number;
    document_filename: string;
    recipient_id: number;
    recipient_name: string;
    recipient_email: string;
    sender_name: string;
    sender_email: string;
    message?: string;
    tags?: DocumentTag[];
}

export interface PendingSignature {
    workflow_id: number;
    workflow_name: string;
    document_name: string;
    sender_name: string;
    sender_email: string;
    recipient_status: string;
    message?: string;
    expires_at?: string;
    created_at?: string;
    signing_token?: string;
}

class WorkflowService {
    // Pending Signatures
    async getPendingSignatures(): Promise<PendingSignature[]> {
        const response = await axios.get<PendingSignature[]>(
            API_ENDPOINTS.pendingSignatures
        );
        return response.data;
    }

    // Document Management
    async uploadDocument(
        file: File,
        isTemplate: boolean = false,
        tags?: DocumentTag[]
    ): Promise<SavedDocument> {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('is_template', String(isTemplate));
        if (tags) {
            formData.append('tags', JSON.stringify(tags));
        }

        const response = await axios.post<SavedDocument>(
            API_ENDPOINTS.documents,
            formData,
            {
                headers: { 'Content-Type': 'multipart/form-data' },
            }
        );
        return response.data;
    }

    async getDocuments(templatesOnly: boolean = false): Promise<SavedDocument[]> {
        const response = await axios.get<SavedDocument[]>(API_ENDPOINTS.documents, {
            params: { templates_only: templatesOnly },
        });
        return response.data;
    }

    async getDocument(documentId: number): Promise<SavedDocument> {
        const response = await axios.get<SavedDocument>(
            `${API_ENDPOINTS.documents}/${documentId}`
        );
        return response.data;
    }

    async downloadDocument(documentId: number): Promise<Blob> {
        const response = await axios.get(
            `${API_ENDPOINTS.documents}/${documentId}/download`,
            { responseType: 'blob' }
        );
        return response.data;
    }

    async getDocumentContent(documentId: number): Promise<string> {
        const response = await axios.get<{ filename: string; content: string; content_type: string }>(
            `${API_ENDPOINTS.documents}/${documentId}/content`
        );
        // Convert base64 to a data URL that react-pdf can render
        return `data:${response.data.content_type};base64,${response.data.content}`;
    }

    async updateDocumentTags(
        documentId: number,
        tags: DocumentTag[]
    ): Promise<SavedDocument> {
        const response = await axios.put<SavedDocument>(
            `${API_ENDPOINTS.documents}/${documentId}/tags`,
            tags
        );
        return response.data;
    }

    async deleteDocument(documentId: number): Promise<void> {
        await axios.delete(`${API_ENDPOINTS.documents}/${documentId}`);
    }

    // Workflow Management
    async createWorkflow(
        documentId: number,
        data: WorkflowCreateData
    ): Promise<Workflow> {
        const response = await axios.post<Workflow>(
            API_ENDPOINTS.workflows,
            data,
            { params: { document_id: documentId } }
        );
        return response.data;
    }

    async getWorkflows(status?: string): Promise<Workflow[]> {
        const response = await axios.get<Workflow[]>(API_ENDPOINTS.workflows, {
            params: status ? { status } : undefined,
        });
        return response.data;
    }

    async getWorkflow(workflowId: number): Promise<Workflow> {
        const response = await axios.get<Workflow>(
            `${API_ENDPOINTS.workflows}/${workflowId}`
        );
        return response.data;
    }

    async updateWorkflow(
        workflowId: number,
        data: WorkflowUpdateData
    ): Promise<Workflow> {
        const response = await axios.put<Workflow>(
            `${API_ENDPOINTS.workflows}/${workflowId}`,
            data
        );
        return response.data;
    }

    async sendWorkflow(workflowId: number): Promise<Workflow> {
        const response = await axios.post<Workflow>(
            `${API_ENDPOINTS.workflows}/${workflowId}/send`
        );
        return response.data;
    }

    async cancelWorkflow(workflowId: number): Promise<Workflow> {
        const response = await axios.post<Workflow>(
            `${API_ENDPOINTS.workflows}/${workflowId}/cancel`
        );
        return response.data;
    }

    async deleteWorkflow(workflowId: number): Promise<void> {
        await axios.delete(`${API_ENDPOINTS.workflows}/${workflowId}`);
    }

    async downloadSignedDocument(workflowId: number): Promise<Blob> {
        const response = await axios.get(
            `${API_ENDPOINTS.workflows}/${workflowId}/download`,
            { responseType: 'blob' }
        );
        return response.data;
    }

    async addRecipient(
        workflowId: number,
        recipient: Omit<Recipient, 'id' | 'status' | 'signed_at' | 'viewed_at'>
    ): Promise<Recipient> {
        const response = await axios.post<Recipient>(
            `${API_ENDPOINTS.workflows}/${workflowId}/recipients`,
            recipient
        );
        return response.data;
    }

    async removeRecipient(workflowId: number, recipientId: number): Promise<void> {
        await axios.delete(
            `${API_ENDPOINTS.workflows}/${workflowId}/recipients/${recipientId}`
        );
    }

    // Signing (for recipients)
    async getSigningContext(token: string): Promise<SigningContext> {
        const response = await axios.get<SigningContext>(
            `${API_ENDPOINTS.signing}/${token}`
        );
        return response.data;
    }

    async getDocumentForSigning(token: string): Promise<string> {
        const response = await axios.get<{ filename: string; content: string; content_type: string }>(
            `${API_ENDPOINTS.signing}/${token}/document`
        );
        return `data:${response.data.content_type};base64,${response.data.content}`;
    }

    async completeSigning(
        token: string,
        signedPdf: Blob
    ): Promise<{ success: boolean; message: string; workflow_completed: boolean }> {
        const formData = new FormData();
        formData.append('pdf_file', signedPdf, 'signed_document.pdf');

        const response = await axios.post(
            `${API_ENDPOINTS.signing}/${token}/complete`,
            formData,
            {
                headers: { 'Content-Type': 'multipart/form-data' },
            }
        );
        return response.data;
    }
}

export const workflowService = new WorkflowService();
export default workflowService;
