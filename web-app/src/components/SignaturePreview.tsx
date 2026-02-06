import React, { useEffect, useState } from 'react';
import { Eye, Loader2, RefreshCw } from 'lucide-react';
import { documentSigningService } from '../services/documentSigningService';

interface SignaturePreviewProps {
  signerName: string;
  signatureImage?: Blob | null;
  width?: number;
  height?: number;
}

export const SignaturePreview: React.FC<SignaturePreviewProps> = ({
  signerName,
  signatureImage,
  width = 200,
  height = 50,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(false);

  const fetchPreview = async () => {
    if (!signerName.trim()) {
      setPreviewUrl(null);
      return;
    }

    setIsLoading(true);
    setError(false);

    try {
      const url = await documentSigningService.getSignaturePreview(
        signerName,
        width,
        height,
        signatureImage
      );

      if (url) {
        setPreviewUrl(url);
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      fetchPreview();
    }, 500);

    return () => clearTimeout(debounceTimer);
  }, [signerName, signatureImage, width, height]);

  if (!signerName.trim()) {
    return (
      <div className="bg-gray-50 rounded-lg p-4 text-center">
        <Eye className="w-8 h-8 text-gray-300 mx-auto mb-2" />
        <p className="text-sm text-gray-500">
          Enter your name to see signature preview
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-gray-50 rounded-lg p-4 flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-primary-600 animate-spin" />
        <span className="ml-2 text-sm text-gray-600">Loading preview...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-gray-50 rounded-lg p-4 text-center">
        <p className="text-sm text-gray-500 mb-2">Failed to load preview</p>
        <button
          onClick={fetchPreview}
          className="text-primary-600 hover:text-primary-700 text-sm font-medium inline-flex items-center gap-1"
        >
          <RefreshCw className="w-4 h-4" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-gray-600 flex items-center gap-1">
          <Eye className="w-3 h-3" />
          Signature Preview
        </p>
        <button
          onClick={fetchPreview}
          className="text-gray-400 hover:text-gray-600 transition-colors"
          title="Refresh preview"
        >
          <RefreshCw className="w-3 h-3" />
        </button>
      </div>
      <div className="border rounded-lg p-3 bg-white">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Signature preview"
            className="max-h-16 mx-auto"
            style={{ imageRendering: 'crisp-edges' }}
          />
        ) : (
          <div className="h-16 flex items-center justify-center text-gray-400">
            <Eye className="w-6 h-6" />
          </div>
        )}
      </div>
      <p className="text-xs text-gray-500 text-center">
        This is how your signature will appear on the document
      </p>
    </div>
  );
};
