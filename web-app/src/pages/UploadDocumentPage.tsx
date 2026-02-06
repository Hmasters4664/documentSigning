import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import workflowService from '../services/workflowService';

export default function UploadDocumentPage() {
    const navigate = useNavigate();
    const [file, setFile] = useState<File | null>(null);
    const [isTemplate, setIsTemplate] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [dragOver, setDragOver] = useState(false);

    const handleFileSelect = (selectedFile: File) => {
        if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
            setError('Please upload a PDF file');
            return;
        }
        setFile(selectedFile);
        setError('');
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        const droppedFile = e.dataTransfer.files[0];
        if (droppedFile) {
            handleFileSelect(droppedFile);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(true);
    };

    const handleDragLeave = () => {
        setDragOver(false);
    };

    const handleSubmit = async () => {
        if (!file) {
            setError('Please select a file');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            await workflowService.uploadDocument(file, isTemplate);
            navigate('/dashboard', { state: { message: 'Document uploaded successfully' } });
        } catch (err: any) {
            setError(err.response?.data?.detail || 'Failed to upload document');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50">
            <header className="bg-white shadow">
                <div className="max-w-2xl mx-auto px-4 py-6">
                    <h1 className="text-2xl font-bold text-gray-900">Upload Document</h1>
                </div>
            </header>

            <main className="max-w-2xl mx-auto px-4 py-8">
                <div className="bg-white shadow rounded-lg p-6">
                    {error && (
                        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                            {error}
                        </div>
                    )}

                    {/* Drag and drop zone */}
                    <div
                        onDrop={handleDrop}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${dragOver
                                ? 'border-blue-500 bg-blue-50'
                                : file
                                    ? 'border-green-500 bg-green-50'
                                    : 'border-gray-300 hover:border-gray-400'
                            }`}
                    >
                        {file ? (
                            <div>
                                <div className="text-green-600 text-5xl mb-4">📄</div>
                                <p className="text-lg font-medium text-gray-900">{file.name}</p>
                                <p className="text-sm text-gray-500">
                                    {(file.size / 1024).toFixed(1)} KB
                                </p>
                                <button
                                    onClick={() => setFile(null)}
                                    className="mt-4 text-sm text-red-600 hover:text-red-500"
                                >
                                    Remove file
                                </button>
                            </div>
                        ) : (
                            <div>
                                <div className="text-gray-400 text-5xl mb-4">📄</div>
                                <p className="text-lg text-gray-600">
                                    Drag and drop your PDF here
                                </p>
                                <p className="text-sm text-gray-500 mt-2">or</p>
                                <label className="mt-4 inline-block">
                                    <input
                                        type="file"
                                        accept=".pdf"
                                        onChange={(e) => {
                                            const selectedFile = e.target.files?.[0];
                                            if (selectedFile) handleFileSelect(selectedFile);
                                        }}
                                        className="hidden"
                                    />
                                    <span className="px-4 py-2 bg-blue-600 text-white rounded-md cursor-pointer hover:bg-blue-700">
                                        Browse Files
                                    </span>
                                </label>
                            </div>
                        )}
                    </div>

                    {/* Options */}
                    <div className="mt-6">
                        <label className="flex items-center">
                            <input
                                type="checkbox"
                                checked={isTemplate}
                                onChange={(e) => setIsTemplate(e.target.checked)}
                                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                            />
                            <span className="ml-2 text-gray-700">
                                Save as template (reuse for multiple workflows)
                            </span>
                        </label>
                    </div>

                    {/* Actions */}
                    <div className="mt-8 flex gap-4">
                        <button
                            onClick={handleSubmit}
                            disabled={!file || isLoading}
                            className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isLoading ? 'Uploading...' : 'Upload Document'}
                        </button>
                        <button
                            onClick={() => navigate('/dashboard')}
                            className="px-4 py-3 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </main>
        </div>
    );
}
