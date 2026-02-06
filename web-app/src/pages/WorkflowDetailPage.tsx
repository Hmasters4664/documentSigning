import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import workflowService, { Workflow } from '../services/workflowService';

export default function WorkflowDetailPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [workflow, setWorkflow] = useState<Workflow | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        loadWorkflow();
    }, [id]);

    const loadWorkflow = async () => {
        if (!id) return;

        try {
            const data = await workflowService.getWorkflow(parseInt(id));
            setWorkflow(data);
        } catch (error: any) {
            setError(error.response?.data?.detail || 'Failed to load workflow');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSend = async () => {
        if (!workflow || !confirm('Send this document to all recipients for signing?')) return;

        setActionLoading(true);
        try {
            const updated = await workflowService.sendWorkflow(workflow.id);
            setWorkflow(updated);
        } catch (error: any) {
            setError(error.response?.data?.detail || 'Failed to send workflow');
        } finally {
            setActionLoading(false);
        }
    };

    const handleCancel = async () => {
        if (!workflow || !confirm('Cancel this workflow? Recipients will no longer be able to sign.')) return;

        setActionLoading(true);
        try {
            const updated = await workflowService.cancelWorkflow(workflow.id);
            setWorkflow(updated);
        } catch (error: any) {
            setError(error.response?.data?.detail || 'Failed to cancel workflow');
        } finally {
            setActionLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!workflow || !confirm('Delete this workflow? This action cannot be undone.')) return;

        setActionLoading(true);
        try {
            await workflowService.deleteWorkflow(workflow.id);
            navigate('/dashboard');
        } catch (error: any) {
            setError(error.response?.data?.detail || 'Failed to delete workflow');
            setActionLoading(false);
        }
    };

    const handleDownload = async () => {
        if (!workflow) return;

        try {
            const blob = await workflowService.downloadSignedDocument(workflow.id);
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `signed_${workflow.document?.original_filename}`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (error: any) {
            setError(error.response?.data?.detail || 'Failed to download document');
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'draft':
                return 'bg-gray-100 text-gray-800';
            case 'pending':
                return 'bg-yellow-100 text-yellow-800';
            case 'sent':
                return 'bg-yellow-100 text-yellow-800';
            case 'viewed':
                return 'bg-blue-100 text-blue-800';
            case 'in_progress':
                return 'bg-blue-100 text-blue-800';
            case 'signed':
                return 'bg-green-100 text-green-800';
            case 'completed':
                return 'bg-green-100 text-green-800';
            case 'cancelled':
                return 'bg-red-100 text-red-800';
            case 'declined':
                return 'bg-red-100 text-red-800';
            default:
                return 'bg-gray-100 text-gray-800';
        }
    };

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-lg text-gray-600">Loading...</div>
            </div>
        );
    }

    if (!workflow) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-lg text-red-600">Workflow not found</div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50">
            <header className="bg-white shadow">
                <div className="max-w-4xl mx-auto px-4 py-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <Link to="/dashboard" className="text-sm text-blue-600 hover:text-blue-500">
                                ← Back to Dashboard
                            </Link>
                            <h1 className="text-2xl font-bold text-gray-900 mt-2">{workflow.name}</h1>
                        </div>
                        <span
                            className={`px-3 py-1 text-sm font-semibold rounded-full ${getStatusColor(
                                workflow.status
                            )}`}
                        >
                            {workflow.status.replace('_', ' ')}
                        </span>
                    </div>
                </div>
            </header>

            <main className="max-w-4xl mx-auto px-4 py-8">
                {error && (
                    <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                        {error}
                        <button
                            onClick={() => setError('')}
                            className="ml-4 text-sm underline"
                        >
                            Dismiss
                        </button>
                    </div>
                )}

                {/* Actions */}
                <div className="bg-white shadow rounded-lg p-6 mb-6">
                    <h2 className="text-lg font-semibold mb-4">Actions</h2>
                    <div className="flex gap-4 flex-wrap">
                        {workflow.status === 'draft' && (
                            <>
                                <button
                                    onClick={handleSend}
                                    disabled={actionLoading}
                                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                                >
                                    {actionLoading ? 'Sending...' : 'Send for Signing'}
                                </button>
                                <button
                                    onClick={handleDelete}
                                    disabled={actionLoading}
                                    className="px-4 py-2 border border-red-300 text-red-600 rounded-md hover:bg-red-50 disabled:opacity-50"
                                >
                                    Delete
                                </button>
                            </>
                        )}

                        {(workflow.status === 'pending' || workflow.status === 'in_progress') && (
                            <button
                                onClick={handleCancel}
                                disabled={actionLoading}
                                className="px-4 py-2 border border-red-300 text-red-600 rounded-md hover:bg-red-50 disabled:opacity-50"
                            >
                                Cancel Workflow
                            </button>
                        )}

                        {workflow.status === 'completed' && (
                            <button
                                onClick={handleDownload}
                                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                            >
                                Download Signed Document
                            </button>
                        )}

                        {workflow.status === 'cancelled' && (
                            <button
                                onClick={handleDelete}
                                disabled={actionLoading}
                                className="px-4 py-2 border border-red-300 text-red-600 rounded-md hover:bg-red-50 disabled:opacity-50"
                            >
                                Delete
                            </button>
                        )}
                    </div>
                </div>

                {/* Workflow Details */}
                <div className="bg-white shadow rounded-lg p-6 mb-6">
                    <h2 className="text-lg font-semibold mb-4">Details</h2>
                    <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <dt className="text-sm font-medium text-gray-500">Document</dt>
                            <dd className="mt-1 text-gray-900">
                                {workflow.document?.original_filename || 'N/A'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-sm font-medium text-gray-500">Created</dt>
                            <dd className="mt-1 text-gray-900">{formatDate(workflow.created_at)}</dd>
                        </div>
                        {workflow.description && (
                            <div className="md:col-span-2">
                                <dt className="text-sm font-medium text-gray-500">Description</dt>
                                <dd className="mt-1 text-gray-900">{workflow.description}</dd>
                            </div>
                        )}
                        {workflow.message && (
                            <div className="md:col-span-2">
                                <dt className="text-sm font-medium text-gray-500">Message to Recipients</dt>
                                <dd className="mt-1 text-gray-900">{workflow.message}</dd>
                            </div>
                        )}
                        {workflow.expires_at && (
                            <div>
                                <dt className="text-sm font-medium text-gray-500">Expires</dt>
                                <dd className="mt-1 text-gray-900">{formatDate(workflow.expires_at)}</dd>
                            </div>
                        )}
                        {workflow.completed_at && (
                            <div>
                                <dt className="text-sm font-medium text-gray-500">Completed</dt>
                                <dd className="mt-1 text-gray-900">{formatDate(workflow.completed_at)}</dd>
                            </div>
                        )}
                    </dl>
                </div>

                {/* Recipients */}
                <div className="bg-white shadow rounded-lg p-6">
                    <h2 className="text-lg font-semibold mb-4">Recipients</h2>
                    <div className="space-y-4">
                        {workflow.recipients.map((recipient, index) => (
                            <div
                                key={recipient.id || index}
                                className="flex items-center justify-between p-4 border border-gray-200 rounded-lg"
                            >
                                <div>
                                    <div className="font-medium text-gray-900">{recipient.name}</div>
                                    <div className="text-sm text-gray-500">{recipient.email}</div>
                                    {recipient.viewed_at && (
                                        <div className="text-xs text-gray-400 mt-1">
                                            Viewed: {formatDate(recipient.viewed_at)}
                                        </div>
                                    )}
                                    {recipient.signed_at && (
                                        <div className="text-xs text-green-600 mt-1">
                                            Signed: {formatDate(recipient.signed_at)}
                                        </div>
                                    )}
                                </div>
                                <span
                                    className={`px-3 py-1 text-sm font-semibold rounded-full ${getStatusColor(
                                        recipient.status || 'pending'
                                    )}`}
                                >
                                    {(recipient.status || 'pending').replace('_', ' ')}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </main>
        </div>
    );
}
