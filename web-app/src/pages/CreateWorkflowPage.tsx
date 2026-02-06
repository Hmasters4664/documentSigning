import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import workflowService, {
    SavedDocument,
    Recipient,
    DocumentTag,
} from '../services/workflowService';
import { DocumentTagger } from '../components/DocumentTagger';

export default function CreateWorkflowPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const preselectedDocumentId = searchParams.get('documentId');

    const [step, setStep] = useState(1);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    // Step 1: Document selection
    const [documents, setDocuments] = useState<SavedDocument[]>([]);
    const [selectedDocument, setSelectedDocument] = useState<SavedDocument | null>(null);
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);

    // Step 2: Workflow details
    const [workflowName, setWorkflowName] = useState('');
    const [workflowDescription, setWorkflowDescription] = useState('');
    const [workflowMessage, setWorkflowMessage] = useState('');
    const [expiresInDays, setExpiresInDays] = useState(7);

    // Step 3: Recipients
    const [recipients, setRecipients] = useState<Omit<Recipient, 'id' | 'status' | 'signed_at' | 'viewed_at'>[]>([
        { email: '', name: '', order: 1 },
    ]);

    // Step 4: Document tagging
    const [tags, setTags] = useState<DocumentTag[]>([]);
    const [documentFile, setDocumentFile] = useState<File | string | null>(null);

    useEffect(() => {
        loadDocuments();
        // Cleanup object URLs on unmount
        return () => {
            if (typeof documentFile === 'string' && documentFile.startsWith('blob:')) {
                URL.revokeObjectURL(documentFile);
            }
        };
    }, []);

    useEffect(() => {
        if (preselectedDocumentId && documents.length > 0) {
            const doc = documents.find((d) => d.id === parseInt(preselectedDocumentId));
            if (doc) {
                setSelectedDocument(doc);
                setWorkflowName(`Sign: ${doc.original_filename}`);
            }
        }
    }, [preselectedDocumentId, documents]);

    const loadDocuments = async () => {
        try {
            const docs = await workflowService.getDocuments();
            setDocuments(docs);
        } catch (error) {
            console.error('Error loading documents:', error);
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.name.toLowerCase().endsWith('.pdf')) {
            setError('Please upload a PDF file');
            return;
        }

        // Revoke any old object URL to prevent memory leaks
        if (typeof documentFile === 'string' && documentFile.startsWith('blob:')) {
            URL.revokeObjectURL(documentFile);
        }
        setUploadedFile(file);
        setDocumentFile(file);
        setSelectedDocument(null);
        setWorkflowName(`Sign: ${file.name}`);
    };

    const handleAddRecipient = () => {
        setRecipients([
            ...recipients,
            { email: '', name: '', order: recipients.length + 1 },
        ]);
    };

    const handleRemoveRecipient = (index: number) => {
        if (recipients.length <= 1) return;
        const removed = recipients[index];
        setRecipients(recipients.filter((_, i) => i !== index));
        // Remove tags assigned to the removed recipient
        if (removed.email) {
            setTags((prev) => prev.filter((t) => t.recipientEmail !== removed.email));
        }
    };

    const handleRecipientChange = (
        index: number,
        field: 'email' | 'name',
        value: string
    ) => {
        const oldEmail = recipients[index].email;
        const updated = [...recipients];
        updated[index] = { ...updated[index], [field]: value };
        setRecipients(updated);
        // If email changed, update tags assigned to old email
        if (field === 'email' && oldEmail && oldEmail !== value) {
            setTags((prev) =>
                prev.map((t) =>
                    t.recipientEmail === oldEmail ? { ...t, recipientEmail: value } : t
                )
            );
        }
    };

    const handleSubmit = async () => {
        setError('');
        setIsLoading(true);

        try {
            let documentId: number;

            // Upload document if new file
            if (uploadedFile) {
                const doc = await workflowService.uploadDocument(uploadedFile, false);
                documentId = doc.id;
            } else if (selectedDocument) {
                documentId = selectedDocument.id;
            } else {
                setError('Please select or upload a document');
                setIsLoading(false);
                return;
            }

            // Validate recipients
            const validRecipients = recipients.filter(
                (r) => r.email.trim() && r.name.trim()
            );
            if (validRecipients.length === 0) {
                setError('Please add at least one recipient');
                setIsLoading(false);
                return;
            }

            // Create workflow
            const workflow = await workflowService.createWorkflow(documentId, {
                name: workflowName,
                description: workflowDescription || undefined,
                message: workflowMessage || undefined,
                recipients: validRecipients,
                tags: tags.length > 0 ? tags : undefined,
                expires_in_days: expiresInDays,
            });

            // Navigate to workflow detail page
            navigate(`/workflows/${workflow.id}`);
        } catch (err: any) {
            setError(err.response?.data?.detail || 'Failed to create workflow');
        } finally {
            setIsLoading(false);
        }
    };

    const validRecipients = recipients.filter(
        (r) => r.email.trim() && r.name.trim()
    );

    // Load the PDF file for tagging when advancing to step 4
    const handleGoToTagging = async () => {
        setError('');
        if (validRecipients.length === 0) {
            setError('Please add at least one recipient with name and email');
            return;
        }
        // If we have a selected existing document but no local file, fetch its content as base64
        if (selectedDocument && !documentFile) {
            try {
                const dataUrl = await workflowService.getDocumentContent(selectedDocument.id);
                if (!dataUrl) {
                    setError('Downloaded document is empty. Please try uploading the file instead.');
                    return;
                }
                setDocumentFile(dataUrl);
            } catch (err: any) {
                console.error('Document content error:', err);
                setError(
                    err.response?.data?.detail ||
                    'Failed to load document for tagging. Please try uploading the file directly.'
                );
                return;
            }
        }
        setStep(4);
    };

    const STEPS = [
        { num: 1, label: 'Document' },
        { num: 2, label: 'Details' },
        { num: 3, label: 'Recipients' },
        { num: 4, label: 'Place Fields' },
    ];

    return (
        <div className="min-h-screen bg-gray-50">
            <header className="bg-white shadow">
                <div className="max-w-6xl mx-auto px-4 py-6">
                    <h1 className="text-2xl font-bold text-gray-900">Create Signing Workflow</h1>
                </div>
            </header>

            <main className={`mx-auto px-4 py-8 ${step === 4 ? 'max-w-[1400px]' : 'max-w-4xl'}`}>
                {/* Progress Steps */}
                <div className="mb-8">
                    <div className="flex items-center justify-between">
                        {STEPS.map((s, idx) => (
                            <div key={s.num} className="flex items-center">
                                <div
                                    className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold ${step >= s.num
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-200 text-gray-600'
                                        }`}
                                >
                                    {s.num}
                                </div>
                                <span className="ml-2 text-sm font-medium text-gray-600">
                                    {s.label}
                                </span>
                                {idx < STEPS.length - 1 && (
                                    <div className="w-12 lg:w-24 h-1 mx-2 lg:mx-4 bg-gray-200">
                                        <div
                                            className={`h-full ${step > s.num ? 'bg-blue-600' : ''}`}
                                            style={{ width: step > s.num ? '100%' : '0%' }}
                                        />
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {error && (
                    <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                        {error}
                    </div>
                )}

                {/* Step 1: Select Document */}
                {step === 1 && (
                    <div className="bg-white shadow rounded-lg p-6">
                        <h2 className="text-lg font-semibold mb-4">Select or Upload Document</h2>

                        {/* Upload new document */}
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Upload a new document
                            </label>
                            <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                                <input
                                    type="file"
                                    accept=".pdf"
                                    onChange={handleFileUpload}
                                    className="hidden"
                                    id="file-upload"
                                />
                                <label
                                    htmlFor="file-upload"
                                    className="cursor-pointer text-blue-600 hover:text-blue-500"
                                >
                                    {uploadedFile ? (
                                        <span className="text-green-600">✓ {uploadedFile.name}</span>
                                    ) : (
                                        <span>Click to upload PDF</span>
                                    )}
                                </label>
                            </div>
                        </div>

                        {/* Or select existing */}
                        {documents.length > 0 && (
                            <>
                                <div className="relative my-6">
                                    <div className="absolute inset-0 flex items-center">
                                        <div className="w-full border-t border-gray-300" />
                                    </div>
                                    <div className="relative flex justify-center text-sm">
                                        <span className="px-2 bg-white text-gray-500">Or select existing</span>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    {documents.map((doc) => (
                                        <div
                                            key={doc.id}
                                            onClick={() => {
                                                setSelectedDocument(doc);
                                                setUploadedFile(null);
                                                if (typeof documentFile === 'string') {
                                                    URL.revokeObjectURL(documentFile);
                                                }
                                                setDocumentFile(null);
                                                setWorkflowName(`Sign: ${doc.original_filename}`);
                                            }}
                                            className={`p-4 rounded-lg border cursor-pointer ${selectedDocument?.id === doc.id
                                                ? 'border-blue-500 bg-blue-50'
                                                : 'border-gray-200 hover:border-gray-300'
                                                }`}
                                        >
                                            <div className="flex justify-between items-center">
                                                <span className="font-medium">{doc.original_filename}</span>
                                                {doc.is_template && (
                                                    <span className="text-xs px-2 py-1 bg-purple-100 text-purple-800 rounded">
                                                        Template
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}

                        <div className="mt-6 flex justify-end">
                            <button
                                onClick={() => setStep(2)}
                                disabled={!uploadedFile && !selectedDocument}
                                className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                )}

                {/* Step 2: Workflow Details */}
                {step === 2 && (
                    <div className="bg-white shadow rounded-lg p-6">
                        <h2 className="text-lg font-semibold mb-4">Workflow Details</h2>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Workflow Name *
                                </label>
                                <input
                                    type="text"
                                    value={workflowName}
                                    onChange={(e) => setWorkflowName(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                    placeholder="e.g., NDA for John Smith"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Description (optional)
                                </label>
                                <input
                                    type="text"
                                    value={workflowDescription}
                                    onChange={(e) => setWorkflowDescription(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                    placeholder="Brief description of this workflow"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Message to Recipients (optional)
                                </label>
                                <textarea
                                    value={workflowMessage}
                                    onChange={(e) => setWorkflowMessage(e.target.value)}
                                    rows={3}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                    placeholder="This message will be included in the email sent to recipients"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Link Expires In
                                </label>
                                <select
                                    value={expiresInDays}
                                    onChange={(e) => setExpiresInDays(parseInt(e.target.value))}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                >
                                    <option value={3}>3 days</option>
                                    <option value={7}>7 days</option>
                                    <option value={14}>14 days</option>
                                    <option value={30}>30 days</option>
                                </select>
                            </div>
                        </div>

                        <div className="mt-6 flex justify-between">
                            <button
                                onClick={() => setStep(1)}
                                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                            >
                                Back
                            </button>
                            <button
                                onClick={() => setStep(3)}
                                disabled={!workflowName.trim()}
                                className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Next
                            </button>
                        </div>
                    </div>
                )}

                {/* Step 3: Add Recipients */}
                {step === 3 && (
                    <div className="bg-white shadow rounded-lg p-6">
                        <h2 className="text-lg font-semibold mb-4">Add Recipients</h2>

                        <div className="space-y-4">
                            {recipients.map((recipient, index) => (
                                <div key={index} className="flex gap-4 items-start">
                                    <div className="flex-1">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            Name
                                        </label>
                                        <input
                                            type="text"
                                            value={recipient.name}
                                            onChange={(e) =>
                                                handleRecipientChange(index, 'name', e.target.value)
                                            }
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                            placeholder="John Smith"
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            Email
                                        </label>
                                        <input
                                            type="email"
                                            value={recipient.email}
                                            onChange={(e) =>
                                                handleRecipientChange(index, 'email', e.target.value)
                                            }
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                            placeholder="john@example.com"
                                        />
                                    </div>
                                    {recipients.length > 1 && (
                                        <button
                                            onClick={() => handleRemoveRecipient(index)}
                                            className="mt-7 p-2 text-red-600 hover:text-red-800"
                                        >
                                            ✕
                                        </button>
                                    )}
                                </div>
                            ))}

                            <button
                                onClick={handleAddRecipient}
                                className="text-blue-600 hover:text-blue-500 text-sm font-medium"
                            >
                                + Add another recipient
                            </button>
                        </div>

                        <div className="mt-6 flex justify-between">
                            <button
                                onClick={() => setStep(2)}
                                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                            >
                                Back
                            </button>
                            <button
                                onClick={handleGoToTagging}
                                disabled={validRecipients.length === 0}
                                className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Next: Place Signature Fields
                            </button>
                        </div>
                    </div>
                )}

                {/* Step 4: Tag Document */}
                {step === 4 && documentFile && (
                    <div className="bg-white shadow rounded-lg overflow-hidden">
                        <div className="px-6 py-4 border-b flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-semibold">
                                    Place Signature &amp; Text Fields
                                </h2>
                                <p className="text-sm text-gray-500 mt-1">
                                    Add signature spots and text fields for each recipient. Select a
                                    recipient, then click a field type to place it on the document.
                                </p>
                            </div>
                            <div className="flex items-center gap-2 text-sm text-gray-500">
                                <span className="font-medium text-gray-700">{tags.length}</span>{' '}
                                field{tags.length !== 1 ? 's' : ''} placed
                            </div>
                        </div>

                        <div style={{ height: 'calc(100vh - 340px)', minHeight: '500px' }}>
                            <DocumentTagger
                                file={documentFile}
                                recipients={validRecipients}
                                tags={tags}
                                onTagsChange={setTags}
                            />
                        </div>

                        <div className="px-6 py-4 border-t bg-gray-50 flex justify-between items-center">
                            <button
                                onClick={() => setStep(3)}
                                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                            >
                                Back
                            </button>
                            <div className="flex items-center gap-4">
                                {tags.length === 0 && (
                                    <span className="text-sm text-amber-600">
                                        ⚠ No fields placed — recipients won't have guided signing spots
                                    </span>
                                )}
                                <button
                                    onClick={handleSubmit}
                                    disabled={isLoading}
                                    className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isLoading ? 'Creating...' : 'Create Workflow'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Cancel link */}
                <div className="mt-4 text-center">
                    <button
                        onClick={() => navigate('/dashboard')}
                        className="text-sm text-gray-600 hover:text-gray-900"
                    >
                        Cancel and return to dashboard
                    </button>
                </div>
            </main>
        </div>
    );
}
