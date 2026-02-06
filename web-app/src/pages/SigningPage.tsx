import React, { useState, useCallback } from 'react';
import {
  ArrowLeft,
  Download,
  Pen,
  Shield,
  MapPin,
  FileText,
  Loader2,
  CheckCircle,
  Type,
  Plus,
} from 'lucide-react';
import { Button } from '../components/Button';
import { PDFViewer } from '../components/PDFViewer';
import { SignaturePad } from '../components/SignaturePad';
import { documentSigningService, TextField } from '../services/documentSigningService';

interface SigningPageProps {
  file: File;
  onBack: () => void;
}

export const SigningPage: React.FC<SigningPageProps> = ({ file, onBack }) => {
  // Form state
  const [signerName, setSignerName] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [reason, setReason] = useState('Document digitally signed');
  const [location, setLocation] = useState('');
  const [sealDocument, setSealDocument] = useState(true);

  // Signature state
  const [signaturePosition, setSignaturePosition] = useState({ x: 100, y: 100 });
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);

  // Text fields state
  const [textFields, setTextFields] = useState<TextField[]>([]);
  const [selectedTextFieldId, setSelectedTextFieldId] = useState<string | null>(null);

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [signedBlob, setSignedBlob] = useState<Blob | null>(null);
  const [activeTab, setActiveTab] = useState<'signature' | 'textFields'>('signature');

  const handlePositionChange = useCallback((x: number, y: number) => {
    setSignaturePosition({ x, y });
  }, []);

  // Text field handlers
  const handleAddTextField = useCallback((x: number, y: number) => {
    const newField: TextField = {
      id: `field-${Date.now()}`,
      text: 'New Text',
      pageNumber: currentPage,
      xPosition: x,
      yPosition: y,
      fontSize: 12,
      fontColor: '#000000',
      fontName: 'Helvetica',
    };
    setTextFields((prev) => [...prev, newField]);
    setSelectedTextFieldId(newField.id!);
  }, [currentPage]);

  const handleUpdateTextField = useCallback((id: string, updates: Partial<TextField>) => {
    setTextFields((prev) =>
      prev.map((field) =>
        field.id === id ? { ...field, ...updates } : field
      )
    );
  }, []);

  const handleDeleteTextField = useCallback((id: string) => {
    setTextFields((prev) => prev.filter((field) => field.id !== id));
    setSelectedTextFieldId(null);
  }, []);

  const handleSelectTextField = useCallback((id: string | null) => {
    setSelectedTextFieldId(id);
  }, []);

  const handleSaveSignature = (dataUrl: string) => {
    setSignatureDataUrl(dataUrl);
  };

  // Convert data URL to Blob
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

  const handleSignDocument = async () => {
    if (!signerName.trim()) {
      alert('Please enter your name');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await documentSigningService.signDocument({
        pdfFile: file,
        signerName: signerName.trim(),
        pageNumber: currentPage,
        xPosition: signaturePosition.x,
        yPosition: signaturePosition.y,
        signatureImage: signatureDataUrl ? dataUrlToBlob(signatureDataUrl) : null,
        reason: reason.trim(),
        location: location.trim(),
        seal: sealDocument,
        textFields: textFields.filter((f) => f.text.trim() !== ''),
      });

      if (result.success && result.signedBlob) {
        setSignedBlob(result.signedBlob);
        setIsSuccess(true);
      } else {
        alert(result.error || 'Failed to sign document');
      }
    } catch (error) {
      console.error('Error signing document:', error);
      alert('An error occurred while signing the document');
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

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Document Signed Successfully!
          </h2>
          <p className="text-gray-600 mb-8">
            Your document has been {sealDocument ? 'signed and sealed' : 'signed'} with a digital signature.
          </p>
          <div className="space-y-3">
            <Button onClick={handleDownload} className="w-full" icon={<Download className="w-5 h-5" />}>
              Download Signed PDF
            </Button>
            <Button variant="outline" onClick={onBack} className="w-full">
              Sign Another Document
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
                <h1 className="text-xl font-semibold text-gray-900">Sign Document</h1>
                <p className="text-sm text-gray-500 truncate max-w-xs">{file.name}</p>
              </div>
            </div>
            <Button
              onClick={handleSignDocument}
              disabled={!signerName.trim() || isSubmitting}
              loading={isSubmitting}
              icon={isSubmitting ? undefined : <Pen className="w-4 h-4" />}
            >
              {isSubmitting ? 'Signing...' : sealDocument ? 'Sign & Seal' : 'Sign Document'}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex">
        {/* PDF Viewer */}
        <div className="flex-1 flex flex-col">
          <PDFViewer
            file={file}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            onPositionChange={handlePositionChange}
            showPlacement={activeTab === 'signature'}
            signaturePosition={signaturePosition}
            signatureImage={signatureDataUrl}
            onSignatureClick={() => setShowSignaturePad(true)}
            showTextFields={activeTab === 'textFields'}
            textFields={textFields}
            selectedTextFieldId={selectedTextFieldId}
            onSelectTextField={handleSelectTextField}
            onUpdateTextField={handleUpdateTextField}
            onDeleteTextField={handleDeleteTextField}
            onAddTextField={handleAddTextField}
          />
        </div>

        {/* Sidebar */}
        <div className="w-96 bg-white border-l overflow-y-auto">
          <div className="p-6 space-y-6">
            {/* Tabs */}
            <div className="flex border-b">
              <button
                onClick={() => setActiveTab('signature')}
                className={`flex-1 py-2 px-4 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'signature'
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Pen className="w-4 h-4 inline mr-1" />
                Signature
              </button>
              <button
                onClick={() => setActiveTab('textFields')}
                className={`flex-1 py-2 px-4 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'textFields'
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Type className="w-4 h-4 inline mr-1" />
                Text Fields
                {textFields.length > 0 && (
                  <span className="ml-1 bg-primary-100 text-primary-700 text-xs px-1.5 py-0.5 rounded-full">
                    {textFields.length}
                  </span>
                )}
              </button>
            </div>

            {activeTab === 'signature' ? (
              <>
                {/* Signature Section */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <Pen className="w-5 h-5 text-primary-600" />
                    Signature
                  </h3>
                  {signatureDataUrl ? (
                    <div className="space-y-3">
                      <div className="border-2 border-green-200 rounded-lg p-3 bg-green-50">
                        <p className="text-xs text-green-600 text-center mb-2 font-medium">Your Signature</p>
                        <img
                          src={signatureDataUrl}
                          alt="Your signature"
                          className="max-h-16 mx-auto"
                        />
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => setShowSignaturePad(true)}
                        className="w-full"
                        size="sm"
                      >
                        Change Signature
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="border-2 border-dashed border-primary-200 rounded-lg p-4 bg-primary-50 text-center">
                        <Pen className="w-8 h-8 text-primary-400 mx-auto mb-2" />
                        <p className="text-sm text-primary-700 font-medium">
                          Click the signature box on the document
                        </p>
                        <p className="text-xs text-primary-500 mt-1">
                          or click the button below
                        </p>
                      </div>
                      <Button
                        onClick={() => setShowSignaturePad(true)}
                        className="w-full"
                        icon={<Pen className="w-4 h-4" />}
                      >
                        Create Signature
                      </Button>
                    </div>
                  )}
                </div>

                {/* Signer Details */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <FileText className="w-5 h-5 text-primary-600" />
                    Signer Details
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
                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Page Number
                      </label>
                      <input
                        type="number"
                        value={currentPage}
                        onChange={(e) => setCurrentPage(parseInt(e.target.value) || 1)}
                        min="1"
                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Location & Reason */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-primary-600" />
                    Additional Info
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Location
                      </label>
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="City, Country"
                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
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
                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Seal Option */}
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
                </div>

                {/* Position Info */}
                <div className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4">
                  <p className="font-medium text-gray-700 mb-1">Signature Position</p>
                  <p>X: {Math.round(signaturePosition.x)} pt</p>
                  <p>Y: {Math.round(signaturePosition.y)} pt</p>
                  <p className="mt-2 text-xs">Drag the signature box on the PDF to reposition</p>
                </div>
              </>
            ) : (
              /* Text Fields Tab */
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <Type className="w-5 h-5 text-primary-600" />
                    Text Fields
                  </h3>

                  {textFields.length === 0 ? (
                    <div className="text-center py-8 bg-gray-50 rounded-lg">
                      <Type className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-600 mb-4">No text fields added yet</p>
                      <p className="text-sm text-gray-500">
                        Double-click on the PDF to add a text field
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {textFields.map((field, index) => (
                        <div
                          key={field.id}
                          onClick={() => handleSelectTextField(field.id!)}
                          className={`p-3 rounded-lg border cursor-pointer transition-all ${
                            selectedTextFieldId === field.id
                              ? 'border-primary-500 bg-primary-50'
                              : 'border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-gray-700">
                              Field {index + 1}
                            </span>
                            <span className="text-xs text-gray-500">
                              Page {field.pageNumber}
                            </span>
                          </div>
                          <p className="text-sm text-gray-600 truncate mt-1">
                            "{field.text}"
                          </p>
                          <div className="flex items-center justify-between mt-2 text-xs text-gray-400">
                            <span>
                              ({Math.round(field.xPosition)}, {Math.round(field.yPosition)})
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteTextField(field.id!);
                              }}
                              className="text-red-500 hover:text-red-700"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Button
                  onClick={() => handleAddTextField(100, 700)}
                  variant="outline"
                  className="w-full"
                  icon={<Plus className="w-4 h-4" />}
                >
                  Add Text Field
                </Button>

                <div className="bg-blue-50 rounded-lg p-4 text-sm">
                  <p className="font-medium text-blue-800 mb-1">💡 Tips</p>
                  <ul className="text-blue-700 space-y-1 text-xs">
                    <li>• Double-click on PDF to add a text field</li>
                    <li>• Drag fields to reposition them</li>
                    <li>• Click a field to edit its text</li>
                    <li>• All text fields will be added when you sign</li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Signature Pad Modal */}
      <SignaturePad
        isOpen={showSignaturePad}
        onClose={() => setShowSignaturePad(false)}
        onSave={handleSaveSignature}
        signerName={signerName || 'Signer'}
      />

      {/* Loading Overlay */}
      {isSubmitting && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 flex flex-col items-center">
            <Loader2 className="w-12 h-12 text-primary-600 animate-spin mb-4" />
            <p className="text-lg font-medium text-gray-900">Signing Document...</p>
            <p className="text-gray-500">This may take a moment</p>
          </div>
        </div>
      )}
    </div>
  );
};
