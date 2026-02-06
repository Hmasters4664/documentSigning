import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import workflowService, { Workflow, SavedDocument, PendingSignature } from '../services/workflowService';

export default function DashboardPage() {
    const { user, logout } = useAuth();
    const [workflows, setWorkflows] = useState<Workflow[]>([]);
    const [documents, setDocuments] = useState<SavedDocument[]>([]);
    const [pendingSignatures, setPendingSignatures] = useState<PendingSignature[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'workflows' | 'documents'>('workflows');

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const [workflowsData, documentsData, pendingData] = await Promise.all([
                workflowService.getWorkflows(),
                workflowService.getDocuments(),
                workflowService.getPendingSignatures(),
            ]);
            setWorkflows(workflowsData);
            setDocuments(documentsData);
            setPendingSignatures(pendingData);
        } catch (error) {
            console.error('Error loading data:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'draft':
                return 'bg-gray-100 text-gray-800';
            case 'pending':
                return 'bg-yellow-100 text-yellow-800';
            case 'in_progress':
                return 'bg-blue-100 text-blue-800';
            case 'completed':
                return 'bg-green-100 text-green-800';
            case 'cancelled':
                return 'bg-red-100 text-red-800';
            default:
                return 'bg-gray-100 text-gray-800';
        }
    };

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    };

    const handleDeleteWorkflow = async (workflowId: number) => {
        if (!confirm('Are you sure you want to delete this workflow?')) return;

        try {
            await workflowService.deleteWorkflow(workflowId);
            setWorkflows(workflows.filter((w) => w.id !== workflowId));
        } catch (error: any) {
            alert(error.response?.data?.detail || 'Failed to delete workflow');
        }
    };

    const handleDeleteDocument = async (documentId: number) => {
        if (!confirm('Are you sure you want to delete this document?')) return;

        try {
            await workflowService.deleteDocument(documentId);
            setDocuments(documents.filter((d) => d.id !== documentId));
        } catch (error: any) {
            alert(error.response?.data?.detail || 'Failed to delete document');
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-lg text-gray-600">Loading...</div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50">
            {/* Header */}
            <header className="bg-white shadow">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
                    <h1 className="text-2xl font-bold text-gray-900">Document Signing</h1>
                    <div className="flex items-center gap-4">
                        <span className="text-gray-600">Welcome, {user?.full_name}</span>
                        <button
                            onClick={logout}
                            className="text-sm text-gray-600 hover:text-gray-900"
                        >
                            Logout
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Pending Signatures Banner */}
                {pendingSignatures.length > 0 && (
                    <div className="mb-8 bg-amber-50 border border-amber-200 rounded-lg p-6">
                        <div className="flex items-start gap-3">
                            <svg className="w-6 h-6 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                            <div className="flex-1">
                                <h3 className="text-lg font-semibold text-amber-800">
                                    You have {pendingSignatures.length} document{pendingSignatures.length !== 1 ? 's' : ''} awaiting your signature
                                </h3>
                                <div className="mt-3 space-y-3">
                                    {pendingSignatures.map((ps, idx) => (
                                        <div key={idx} className="flex items-center justify-between bg-white rounded-md p-4 shadow-sm border border-amber-100">
                                            <div className="flex-1 min-w-0">
                                                <p className="font-medium text-gray-900 truncate">{ps.document_name}</p>
                                                <p className="text-sm text-gray-500">
                                                    From <span className="font-medium">{ps.sender_name}</span>
                                                    {ps.message && <span> — "{ps.message}"</span>}
                                                </p>
                                                {ps.expires_at && (
                                                    <p className="text-xs text-amber-600 mt-1">
                                                        Expires {new Date(ps.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                                    </p>
                                                )}
                                            </div>
                                            {ps.signing_token ? (
                                                <Link
                                                    to={`/sign/${ps.signing_token}`}
                                                    className="ml-4 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-amber-600 hover:bg-amber-700 flex-shrink-0"
                                                >
                                                    Sign Now
                                                </Link>
                                            ) : (
                                                <span className="ml-4 text-sm text-gray-400 italic">Link expired</span>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Quick Actions */}
                <div className="mb-8 flex gap-4">
                    <Link
                        to="/workflows/new"
                        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700"
                    >
                        + New Workflow
                    </Link>
                    <Link
                        to="/documents/upload"
                        className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md shadow-sm text-gray-700 bg-white hover:bg-gray-50"
                    >
                        Upload Document
                    </Link>
                </div>

                {/* Tabs */}
                <div className="border-b border-gray-200 mb-6">
                    <nav className="-mb-px flex space-x-8">
                        <button
                            onClick={() => setActiveTab('workflows')}
                            className={`py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'workflows'
                                ? 'border-blue-500 text-blue-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                }`}
                        >
                            Workflows ({workflows.length})
                        </button>
                        <button
                            onClick={() => setActiveTab('documents')}
                            className={`py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'documents'
                                ? 'border-blue-500 text-blue-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                }`}
                        >
                            Documents ({documents.length})
                        </button>
                    </nav>
                </div>

                {/* Workflows Tab */}
                {activeTab === 'workflows' && (
                    <div className="bg-white shadow rounded-lg overflow-hidden">
                        {workflows.length === 0 ? (
                            <div className="p-8 text-center">
                                <p className="text-gray-500 mb-4">No workflows yet</p>
                                <Link
                                    to="/workflows/new"
                                    className="text-blue-600 hover:text-blue-500"
                                >
                                    Create your first workflow →
                                </Link>
                            </div>
                        ) : (
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Name
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Document
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Status
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Recipients
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Created
                                        </th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {workflows.map((workflow) => (
                                        <tr key={workflow.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <Link
                                                    to={`/workflows/${workflow.id}`}
                                                    className="text-blue-600 hover:text-blue-500 font-medium"
                                                >
                                                    {workflow.name}
                                                </Link>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {workflow.document?.original_filename || 'N/A'}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span
                                                    className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(
                                                        workflow.status
                                                    )}`}
                                                >
                                                    {workflow.status.replace('_', ' ')}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {workflow.recipients.filter((r) => r.status === 'signed').length} /{' '}
                                                {workflow.recipients.length} signed
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {formatDate(workflow.created_at)}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                                <Link
                                                    to={`/workflows/${workflow.id}`}
                                                    className="text-blue-600 hover:text-blue-900 mr-4"
                                                >
                                                    View
                                                </Link>
                                                {workflow.status === 'completed' && (
                                                    <button
                                                        onClick={async () => {
                                                            const blob = await workflowService.downloadSignedDocument(
                                                                workflow.id
                                                            );
                                                            const url = URL.createObjectURL(blob);
                                                            const a = document.createElement('a');
                                                            a.href = url;
                                                            a.download = `signed_${workflow.document?.original_filename}`;
                                                            a.click();
                                                        }}
                                                        className="text-green-600 hover:text-green-900 mr-4"
                                                    >
                                                        Download
                                                    </button>
                                                )}
                                                {(workflow.status === 'draft' || workflow.status === 'cancelled') && (
                                                    <button
                                                        onClick={() => handleDeleteWorkflow(workflow.id)}
                                                        className="text-red-600 hover:text-red-900"
                                                    >
                                                        Delete
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                )}

                {/* Documents Tab */}
                {activeTab === 'documents' && (
                    <div className="bg-white shadow rounded-lg overflow-hidden">
                        {documents.length === 0 ? (
                            <div className="p-8 text-center">
                                <p className="text-gray-500 mb-4">No documents yet</p>
                                <Link
                                    to="/documents/upload"
                                    className="text-blue-600 hover:text-blue-500"
                                >
                                    Upload your first document →
                                </Link>
                            </div>
                        ) : (
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Name
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Type
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Size
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Uploaded
                                        </th>
                                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                            Actions
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {documents.map((doc) => (
                                        <tr key={doc.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span className="font-medium text-gray-900">
                                                    {doc.original_filename}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span
                                                    className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${doc.is_template
                                                        ? 'bg-purple-100 text-purple-800'
                                                        : 'bg-gray-100 text-gray-800'
                                                        }`}
                                                >
                                                    {doc.is_template ? 'Template' : 'Document'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {doc.file_size
                                                    ? `${(doc.file_size / 1024).toFixed(1)} KB`
                                                    : 'N/A'}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {formatDate(doc.created_at)}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                                <button
                                                    onClick={async () => {
                                                        const blob = await workflowService.downloadDocument(doc.id);
                                                        const url = URL.createObjectURL(blob);
                                                        const a = document.createElement('a');
                                                        a.href = url;
                                                        a.download = doc.original_filename;
                                                        a.click();
                                                    }}
                                                    className="text-blue-600 hover:text-blue-900 mr-4"
                                                >
                                                    Download
                                                </button>
                                                <Link
                                                    to={`/workflows/new?documentId=${doc.id}`}
                                                    className="text-green-600 hover:text-green-900 mr-4"
                                                >
                                                    Create Workflow
                                                </Link>
                                                <button
                                                    onClick={() => handleDeleteDocument(doc.id)}
                                                    className="text-red-600 hover:text-red-900"
                                                >
                                                    Delete
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}
