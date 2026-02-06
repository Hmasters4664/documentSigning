import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Download,
  Pen,
  Shield,
  Loader2,
  CheckCircle,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '../components/Button';
import { TaggedDocumentViewer } from '../components/TaggedDocumentViewer';
import { SignaturePad } from '../components/SignaturePad';
import {
  documentSigningService,
  DetectedTag,
} from '../services/documentSigningService';

interface TaggedSigningPageProps {
  file: File;
  onBack: () => void;
}

export const TaggedSigningPage: React.FC<TaggedSigningPageProps> = ({
  file,
  onBack,
}) => {
  // Tags state
  const [tags, setTags] = useState<DetectedTag[]>([]);
  const [isLoadingTags, setIsLoadingTags] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Signer state
  const [signerName, setSignerName] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [activeSignatureTagId, setActiveSignatureTagId] = useState<string | null>(null);

  // Options
  const [sealDocument, setSealDocument] = useState(true);
  const [reason, setReason] = useState('Document digitally signed');
  const [location, setLocation] = useState('');

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [signedBlob, setSignedBlob] = useState<Blob | null>(null);

  // Load tags on mount
  useEffect(() => {
    loadTags();
  }, [file]);

  const loadTags = async () => {
    setIsLoadingTags(true);
    setLoadError(null);

    try {
      const result = await documentSigningService.detectTags(file);
      if (result.success) {
        setTags(result.tags);
        if (result.tags.length === 0) {
          setLoadError('No tags found in this document. Please upload a tagged PDF.');
        }
      } else {
        setLoadError(result.message);
      }
    } catch (error) {
      setLoadError('Failed to detect tags in the document');
    } finally {
      setIsLoadingTags(false);
    }
  };

  const handleSaveSignature = (dataUrl: string) => {
    setSignatureDataUrl(dataUrl);
    const blob = dataUrlToBlob(dataUrl);
    setSignatureBlob(blob);
    setShowSignaturePad(false);

    // If we were signing a specific tag, mark it as filled
    if (activeSignatureTagId) {
      setTags((prev) =>
        prev.map((tag) =>
          tag.tagId === activeSignatureTagId ? { ...tag, filled: true } : tag
        )
      );
      setActiveSignatureTagId(null);
    }
  };

  const dataUrlToBlob = (dataUrl: string): Blob => {
    const arr = dataUrl.split(',');
    const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/png';
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  };

  const handleSignatureClick = (tagId: string) => {
    setActiveSignatureTagId(tagId);
    setShowSignaturePad(true);
  };

  const handleSubmit = async () => {
    // Prevent double submission
    if (isSuccess || isSubmitting) {
      return;
    }

    // Validate required fields
    if (unfilledRequiredFields.length > 0) {
      alert(`Please fill all required fields: ${unfilledRequiredFields.map((t) => t.label).join(', ')}`);
      return;
    }

    // Get signature tag
    if (signatureTag && !signatureTag.filled && signatureTag.required) {
      alert('Please sign the document before submitting');
      return;
    }

    if (signatureTag && !signerName.trim()) {
      alert('Please enter your name');
      return;
    }

    setIsSubmitting(true);

    try {
      // Build field values from tags
      const fieldValues: Record<string, string> = {};
      tags.forEach((tag) => {
        if (tag.tagType !== 'signature' && tag.value) {
          fieldValues[tag.tagId] = tag.value;
        }
      });

      const result = await documentSigningService.fillTaggedDocument({
        pdfFile: file,
        fieldValues,
        signerName: signerName.trim(),
        signatureTagId: signatureTag?.tagId,
        signatureImage: signatureBlob,
        seal: sealDocument,
        reason,
        location,
      });

      if (result.success && result.signedBlob) {
        setSignedBlob(result.signedBlob);
        setIsSuccess(true);
      } else {
        alert(result.error || 'Failed to process document');
      }
    } catch (error) {
      console.error('Error processing document:', error);
      alert('An error occurred while processing the document');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownload = () => {
    if (signedBlob) {
      const filename = sealDocument
        ? `sealed_${file.name}`
        : `signed_${file.name}`;
      documentSigningService.downloadSignedDocument(signedBlob, filename);
    }
  };

  // Calculate progress
  const totalRequired = tags.filter((t) => t.required).length;
  const filledRequired = tags.filter((t) => t.required && t.filled).length;
  const signatureTag = tags.find((t) => t.tagType === 'signature');
  const hasSignatureRequirement = signatureTag && signatureTag.required;
  const signatureProvided = signatureBlob !== null || signatureDataUrl !== null;
  const signerNameProvided = signerName.trim().length > 0;
  
  // Check if all required fields are filled
  const allRequiredFieldsFilled = filledRequired === totalRequired;
  
  // For signature requirement: either no signature tag exists, or signature is provided with signer name
  const signatureRequirementMet = !hasSignatureRequirement || (signatureProvided && signerNameProvided);
  
  // Ready to submit only if all requirements are met and not already submitted
  const isReadyToSubmit = allRequiredFieldsFilled && signatureRequirementMet && !isSuccess;
  
  // Get list of unfilled required fields for display
  const unfilledRequiredFields = tags.filter((t) => t.required && !t.filled);

  // Loading state
  if (isLoadingTags) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-primary-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Analyzing document for tags...</p>
        </div>
      </div>
    );
  }

  // Error state
  if (loadError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <AlertTriangle className="w-10 h-10 text-orange-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Document Not Tagged
          </h2>
          <p className="text-gray-600 mb-8">{loadError}</p>
          <Button variant="outline" onClick={onBack} className="w-full">
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  // Success state
  if (isSuccess) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Document Completed!
          </h2>
          <p className="text-gray-600 mb-8">
            Your document has been filled and {sealDocument ? 'sealed' : 'signed'} successfully.
          </p>
          <div className="space-y-3">
            <Button onClick={handleDownload} className="w-full" icon={<Download className="w-5 h-5" />}>
              Download Document
            </Button>
            <Button variant="outline" onClick={onBack} className="w-full">
              Process Another Document
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={onBack}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-gray-600" />
              </button>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">
                  Fill & Sign Document
                </h1>
                <p className="text-sm text-gray-500 truncate max-w-xs">
                  {file.name}
                </p>
              </div>
            </div>
            <Button
              onClick={handleSubmit}
              disabled={!isReadyToSubmit || isSubmitting || isSuccess}
              loading={isSubmitting}
              icon={isSuccess ? <CheckCircle className="w-4 h-4" /> : isSubmitting ? undefined : <Pen className="w-4 h-4" />}
            >
              {isSuccess
                ? 'Submitted'
                : isSubmitting
                ? 'Processing...'
                : sealDocument
                ? 'Submit & Seal'
                : 'Submit'}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex">
        {/* Document Viewer */}
        <div className="flex-1 flex flex-col">
          <TaggedDocumentViewer
            file={file}
            tags={tags}
            onTagsChange={setTags}
            signerName={signerName}
            signatureImage={signatureBlob}
            onSignatureClick={handleSignatureClick}
          />
        </div>

        {/* Sidebar */}
        <div className="w-80 bg-white border-l overflow-y-auto">
          <div className="p-6 space-y-6">
            {/* Signer Info */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary-600" />
                Your Information
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  />
                </div>

                {/* Signature */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Signature
                  </label>
                  {signatureDataUrl ? (
                    <div className="space-y-2">
                      <div className="border rounded-lg p-3 bg-gray-50">
                        <img
                          src={signatureDataUrl}
                          alt="Your signature"
                          className="max-h-16 mx-auto"
                        />
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowSignaturePad(true)}
                        className="w-full"
                      >
                        Change Signature
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => setShowSignaturePad(true)}
                      className="w-full"
                      icon={<Pen className="w-4 h-4" />}
                    >
                      Draw Signature
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Fields Summary */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Fields to Complete
              </h3>
              <div className="space-y-2">
                {tags.map((tag) => (
                  <div
                    key={tag.tagId}
                    className={`flex items-center justify-between p-3 rounded-lg ${
                      tag.filled ? 'bg-green-50' : 'bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {tag.filled ? (
                        <CheckCircle className="w-4 h-4 text-green-600" />
                      ) : (
                        <div className="w-4 h-4 border-2 border-gray-300 rounded-full" />
                      )}
                      <span className="text-sm text-gray-700">
                        {tag.label}
                        {tag.required && <span className="text-red-500 ml-1">*</span>}
                      </span>
                    </div>
                    <span className="text-xs text-gray-500 capitalize">
                      {tag.tagType}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                <p className="text-sm text-blue-700">
                  <strong>{filledRequired}/{totalRequired}</strong> required fields completed
                </p>
              </div>
              
              {/* Validation Messages */}
              {!isSuccess && !isReadyToSubmit && (
                <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <p className="text-sm font-medium text-amber-800 mb-2">To submit, please:</p>
                  <ul className="text-sm text-amber-700 space-y-1">
                    {unfilledRequiredFields.length > 0 && (
                      <li>• Fill in: {unfilledRequiredFields.map((t) => t.label).join(', ')}</li>
                    )}
                    {hasSignatureRequirement && !signatureProvided && (
                      <li>• Draw your signature</li>
                    )}
                    {signatureTag && !signerNameProvided && (
                      <li>• Enter your name</li>
                    )}
                  </ul>
                </div>
              )}
              
              {/* Success Message */}
              {isSuccess && (
                <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-sm font-medium text-green-800 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Document signed successfully!
                  </p>
                </div>
              )}
            </div>

            {/* Security Options */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Shield className="w-5 h-5 text-primary-600" />
                Security
              </h3>
              <label className="flex items-center justify-between p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors">
                <div>
                  <p className="font-medium text-gray-900">Digital Certificate</p>
                  <p className="text-sm text-gray-500">Seal with tamper protection</p>
                </div>
                <input
                  type="checkbox"
                  checked={sealDocument}
                  onChange={(e) => setSealDocument(e.target.checked)}
                  className="w-5 h-5 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                />
              </label>

              {sealDocument && (
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Location
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="City, Country"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Reason
                    </label>
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Reason for signing"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Signature Pad Modal */}
      <SignaturePad
        isOpen={showSignaturePad}
        onClose={() => {
          setShowSignaturePad(false);
          setActiveSignatureTagId(null);
        }}
        onSave={handleSaveSignature}
        signerName={signerName || 'Signer'}
      />

      {/* Loading Overlay */}
      {isSubmitting && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 flex flex-col items-center">
            <Loader2 className="w-12 h-12 text-primary-600 animate-spin mb-4" />
            <p className="text-lg font-medium text-gray-900">Processing Document...</p>
            <p className="text-gray-500">This may take a moment</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default TaggedSigningPage;
