import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Document, Page, pdfjs } from 'react-pdf';
import workflowService, { SigningContext, DocumentTag } from '../services/workflowService';
import { SignaturePad } from '../components/SignaturePad';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Pen, Type, Calendar, Edit3, CheckCircle } from 'lucide-react';

pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

type TagType = 'text' | 'signature' | 'date' | 'initial';

const TAG_ICONS: Record<TagType, React.ReactNode> = {
    text: <Type className="w-4 h-4" />,
    signature: <Pen className="w-4 h-4" />,
    date: <Calendar className="w-4 h-4" />,
    initial: <Edit3 className="w-4 h-4" />,
};

export default function SignDocumentPage() {
    const { token } = useParams<{ token: string }>();
    const [context, setContext] = useState<SigningContext | null>(null);
    const [pdfDataUrl, setPdfDataUrl] = useState<string | null>(null);
    const [, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [step, setStep] = useState<'loading' | 'fill' | 'complete' | 'error'>('loading');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // PDF rendering state
    const [numPages, setNumPages] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [scale, setScale] = useState(1.0);
    const [containerDimensions, setContainerDimensions] = useState({ width: 0, height: 0 });
    const [pdfDimensions, setPdfDimensions] = useState({ width: 612, height: 792 });

    // Tags for this recipient only
    const [myTags, setMyTags] = useState<DocumentTag[]>([]);

    // Filled field values
    const [filledFields, setFilledFields] = useState<Record<string, string>>({});

    // Signature pad state
    const [showSignaturePad, setShowSignaturePad] = useState(false);
    const [activeSignatureTagId, setActiveSignatureTagId] = useState<string | null>(null);

    // Selected field
    const [selectedTagId, setSelectedTagId] = useState<string | null>(null);

    useEffect(() => {
        if (token) {
            loadSigningContext();
        }
    }, [token]);

    const loadSigningContext = async () => {
        if (!token) return;

        try {
            const contextData = await workflowService.getSigningContext(token);
            setContext(contextData);

            // Filter tags for this recipient only
            const recipientTags = (contextData.tags || []).filter(
                (tag) => tag.recipientEmail === contextData.recipient_email
            );
            setMyTags(recipientTags);

            // Pre-fill date fields with today's date
            const prefilled: Record<string, string> = {};
            recipientTags.forEach((tag) => {
                if (tag.tagType === 'date') {
                    prefilled[tag.tagId] = new Date().toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                    });
                }
            });
            setFilledFields(prefilled);

            // Get document
            const dataUrl = await workflowService.getDocumentForSigning(token);
            setPdfDataUrl(dataUrl);

            setStep('fill');
        } catch (err: any) {
            setError(err.response?.data?.detail || 'This signing link is invalid or has expired.');
            setStep('error');
        } finally {
            setIsLoading(false);
        }
    };

    const pdfToScreen = useCallback(
        (pdfX: number, pdfY: number, height: number) => {
            const scaleX = containerDimensions.width / pdfDimensions.width;
            const scaleY = containerDimensions.height / pdfDimensions.height;
            return {
                x: pdfX * scaleX,
                y: containerDimensions.height - pdfY * scaleY - height * scaleY,
            };
        },
        [containerDimensions, pdfDimensions]
    );

    const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
        setNumPages(numPages);
    };

    const onPageLoadSuccess = (page: { width: number; height: number }) => {
        setPdfDimensions({ width: page.width, height: page.height });
        setContainerDimensions({
            width: page.width * scale,
            height: page.height * scale,
        });
    };

    const setFieldValue = (tagId: string, value: string) => {
        setFilledFields((prev) => ({ ...prev, [tagId]: value }));
    };

    const openSignaturePad = (tagId: string) => {
        setActiveSignatureTagId(tagId);
        setShowSignaturePad(true);
    };

    const handleSignatureSave = (dataUrl: string) => {
        if (activeSignatureTagId) {
            setFieldValue(activeSignatureTagId, dataUrl);
        }
        setShowSignaturePad(false);
        setActiveSignatureTagId(null);
    };

    // Check if all required fields are filled
    const allRequiredFilled = myTags
        .filter((t) => t.required)
        .every((t) => {
            const val = filledFields[t.tagId];
            return val && val.trim().length > 0;
        });

    const unfilledCount = myTags.filter(
        (t) => t.required && (!filledFields[t.tagId] || !filledFields[t.tagId].trim())
    ).length;

    // Submit signed document
    const handleSubmit = async () => {
        if (!token || !pdfDataUrl) return;
        // If there are tags, all required must be filled
        if (myTags.length > 0 && !allRequiredFilled) return;

        setIsSubmitting(true);
        setError('');
        try {
            // Convert data URL to raw PDF bytes
            const b64 = pdfDataUrl.split(',')[1];
            const byteString = atob(b64);
            const pdfBytes = new Uint8Array(byteString.length);
            for (let i = 0; i < byteString.length; i++) {
                pdfBytes[i] = byteString.charCodeAt(i);
            }

            // Use pdf-lib to stamp the filled fields onto the PDF
            const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');

            const pdfDoc = await PDFDocument.load(pdfBytes);
            const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

            for (const tag of myTags) {
                const value = filledFields[tag.tagId];
                if (!value) continue;

                const pageIndex = tag.pageNumber - 1;
                if (pageIndex < 0 || pageIndex >= pdfDoc.getPageCount()) continue;
                const page = pdfDoc.getPage(pageIndex);

                if (tag.tagType === 'signature' || tag.tagType === 'initial') {
                    // Embed signature/initial image
                    try {
                        const imgB64 = value.split(',')[1];
                        const raw = atob(imgB64);
                        const imageBytes = new Uint8Array(raw.length);
                        for (let i = 0; i < raw.length; i++) {
                            imageBytes[i] = raw.charCodeAt(i);
                        }

                        let image;
                        if (value.includes('image/png')) {
                            image = await pdfDoc.embedPng(imageBytes);
                        } else {
                            image = await pdfDoc.embedJpg(imageBytes);
                        }

                        page.drawImage(image, {
                            x: tag.xPosition,
                            y: tag.yPosition,
                            width: tag.width,
                            height: tag.height,
                        });
                    } catch (imgErr) {
                        console.error('Error embedding signature image:', imgErr);
                    }
                } else {
                    // Text or date field
                    const fontSize = Math.min(14, tag.height * 0.6);
                    page.drawText(value, {
                        x: tag.xPosition + 4,
                        y: tag.yPosition + tag.height * 0.3,
                        size: fontSize,
                        font: helvetica,
                        color: rgb(0, 0, 0),
                        maxWidth: tag.width - 8,
                    });
                }
            }

            const modifiedPdfBytes = await pdfDoc.save();
            const signedBlob = new Blob([modifiedPdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });

            const result = await workflowService.completeSigning(token, signedBlob);

            if (result.success) {
                setStep('complete');
            }
        } catch (err: any) {
            console.error('Signing error:', err);
            setError(err.response?.data?.detail || 'Failed to complete signing. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const currentPageTags = myTags.filter((t) => t.pageNumber === currentPage);

    // ── Loading ──
    if (step === 'loading') {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto" />
                    <p className="mt-4 text-gray-600">Loading document...</p>
                </div>
            </div>
        );
    }

    // ── Error ──
    if (step === 'error') {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="max-w-md w-full bg-white shadow-lg rounded-lg p-8 text-center">
                    <div className="text-red-500 text-5xl mb-4">⚠️</div>
                    <h1 className="text-xl font-bold text-gray-900 mb-2">Unable to Load Document</h1>
                    <p className="text-gray-600">{error}</p>
                    <p className="text-sm text-gray-500 mt-4">
                        If you believe this is an error, please contact the document sender.
                    </p>
                </div>
            </div>
        );
    }

    // ── Complete ──
    if (step === 'complete') {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="max-w-md w-full bg-white shadow-lg rounded-lg p-8 text-center">
                    <div className="text-green-500 text-5xl mb-4">✅</div>
                    <h1 className="text-xl font-bold text-gray-900 mb-2">Document Signed Successfully!</h1>
                    <p className="text-gray-600">
                        Thank you for signing. The document sender has been notified.
                    </p>
                    <p className="text-sm text-gray-500 mt-4">You can close this window now.</p>
                </div>
            </div>
        );
    }

    // ── Fill & Sign ──
    return (
        <div className="min-h-screen bg-gray-100 flex flex-col">
            {/* Header */}
            <header className="bg-white shadow flex-shrink-0">
                <div className="max-w-[1400px] mx-auto px-4 py-3 flex items-center justify-between">
                    <div>
                        <h1 className="text-lg font-bold text-gray-900">Sign Document</h1>
                        <p className="text-sm text-gray-500">
                            {context?.sender_name} has requested your signature on{' '}
                            <span className="font-medium">{context?.document_filename}</span>
                        </p>
                    </div>
                    <div className="text-right">
                        <p className="text-sm font-medium text-gray-900">{context?.recipient_name}</p>
                        <p className="text-xs text-gray-500">{context?.recipient_email}</p>
                    </div>
                </div>
            </header>

            {/* Message from sender */}
            {context?.message && (
                <div className="max-w-[1400px] mx-auto px-4 mt-4 w-full">
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                        <p className="text-sm text-blue-800">
                            <span className="font-medium">Message from {context.sender_name}:</span>{' '}
                            {context.message}
                        </p>
                    </div>
                </div>
            )}

            {error && (
                <div className="max-w-[1400px] mx-auto px-4 mt-4 w-full">
                    <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                        {error}
                    </div>
                </div>
            )}

            <div className="flex-1 flex max-w-[1400px] mx-auto w-full px-4 py-4 gap-4 min-h-0">
                {/* PDF Viewer with tag overlays */}
                <div className="flex-1 flex flex-col bg-white rounded-lg shadow overflow-hidden min-w-0">
                    {/* PDF Toolbar */}
                    <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-b">
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage <= 1}
                                className="p-1.5 rounded hover:bg-gray-200 disabled:opacity-40"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="text-sm text-gray-600">
                                Page {currentPage} of {numPages || '?'}
                            </span>
                            <button
                                onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                                disabled={currentPage >= numPages}
                                className="p-1.5 rounded hover:bg-gray-200 disabled:opacity-40"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}
                                className="p-1.5 rounded hover:bg-gray-200"
                            >
                                <ZoomOut className="w-4 h-4" />
                            </button>
                            <span className="text-sm text-gray-600 min-w-[50px] text-center">
                                {Math.round(scale * 100)}%
                            </span>
                            <button
                                onClick={() => setScale((s) => Math.min(2, s + 0.25))}
                                className="p-1.5 rounded hover:bg-gray-200"
                            >
                                <ZoomIn className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* PDF + Overlays */}
                    <div className="flex-1 overflow-auto bg-gray-200 p-4">
                        <div className="flex justify-center">
                            <div className="relative inline-block">
                                {pdfDataUrl && (
                                    <Document
                                        file={pdfDataUrl}
                                        onLoadSuccess={onDocumentLoadSuccess}
                                        loading={
                                            <div className="flex items-center justify-center p-8">
                                                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
                                            </div>
                                        }
                                    >
                                        <Page
                                            pageNumber={currentPage}
                                            scale={scale}
                                            onLoadSuccess={onPageLoadSuccess}
                                            renderTextLayer={false}
                                            renderAnnotationLayer={false}
                                        />
                                    </Document>
                                )}

                                {/* Tag field overlays */}
                                {containerDimensions.width > 0 && (
                                    <div
                                        className="absolute inset-0 pointer-events-none"
                                        style={{
                                            width: containerDimensions.width,
                                            height: containerDimensions.height,
                                        }}
                                    >
                                        {currentPageTags.map((tag) => {
                                            const screenPos = pdfToScreen(tag.xPosition, tag.yPosition, tag.height);
                                            const screenWidth =
                                                (tag.width / pdfDimensions.width) * containerDimensions.width;
                                            const screenHeight =
                                                (tag.height / pdfDimensions.height) * containerDimensions.height;
                                            const filled = filledFields[tag.tagId];
                                            const isSelected = selectedTagId === tag.tagId;
                                            const isSignatureType =
                                                tag.tagType === 'signature' || tag.tagType === 'initial';

                                            return (
                                                <div
                                                    key={tag.tagId}
                                                    className={`absolute pointer-events-auto rounded border-2 transition-all ${filled
                                                            ? 'border-green-400 bg-green-50/80'
                                                            : tag.required
                                                                ? 'border-red-400 bg-red-50/60 animate-pulse'
                                                                : 'border-blue-300 bg-blue-50/60'
                                                        } ${isSelected ? 'ring-2 ring-blue-500 shadow-lg' : 'hover:shadow-md'}`}
                                                    style={{
                                                        left: screenPos.x,
                                                        top: screenPos.y,
                                                        width: screenWidth,
                                                        height: screenHeight,
                                                    }}
                                                    onClick={() => {
                                                        setSelectedTagId(tag.tagId);
                                                        if (isSignatureType) {
                                                            openSignaturePad(tag.tagId);
                                                        }
                                                    }}
                                                >
                                                    {isSignatureType ? (
                                                        // Signature / Initial field
                                                        filled ? (
                                                            <img
                                                                src={filled}
                                                                alt={tag.tagType}
                                                                className="w-full h-full object-contain p-1"
                                                            />
                                                        ) : (
                                                            <button
                                                                className="w-full h-full flex flex-col items-center justify-center gap-1 text-gray-500 hover:text-blue-600 cursor-pointer"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    openSignaturePad(tag.tagId);
                                                                }}
                                                            >
                                                                {TAG_ICONS[tag.tagType]}
                                                                <span className="text-[10px] font-medium">
                                                                    Click to {tag.tagType === 'signature' ? 'sign' : 'initial'}
                                                                </span>
                                                            </button>
                                                        )
                                                    ) : (
                                                        // Text / Date field
                                                        <input
                                                            type="text"
                                                            value={filled || ''}
                                                            onChange={(e) => setFieldValue(tag.tagId, e.target.value)}
                                                            placeholder={tag.placeholder || tag.label}
                                                            className="w-full h-full px-2 bg-transparent text-sm text-gray-900 outline-none"
                                                            style={{ fontSize: Math.min(14, screenHeight * 0.55) }}
                                                            onClick={(e) => e.stopPropagation()}
                                                        />
                                                    )}

                                                    {/* Required indicator */}
                                                    {tag.required && !filled && (
                                                        <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full" />
                                                    )}
                                                    {/* Filled checkmark */}
                                                    {filled && (
                                                        <CheckCircle className="absolute -top-1.5 -right-1.5 w-4 h-4 text-green-600 bg-white rounded-full" />
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Sidebar — field list + submit */}
                <div className="w-80 bg-white rounded-lg shadow flex flex-col flex-shrink-0 overflow-hidden">
                    <div className="p-4 border-b bg-gray-50">
                        <h2 className="font-semibold text-gray-900">Fields to Complete</h2>
                        <p className="text-xs text-gray-500 mt-1">
                            {myTags.length === 0
                                ? 'No fields assigned — review and sign below.'
                                : `${myTags.length - unfilledCount} of ${myTags.length} fields completed`}
                        </p>
                        {myTags.length > 0 && (
                            <div className="mt-2 w-full bg-gray-200 rounded-full h-1.5">
                                <div
                                    className="bg-green-500 h-1.5 rounded-full transition-all"
                                    style={{
                                        width: `${((myTags.length - unfilledCount) / myTags.length) * 100}%`,
                                    }}
                                />
                            </div>
                        )}
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                        {myTags.length === 0 ? (
                            <p className="text-sm text-gray-500 text-center py-6">
                                This document has no tagged fields for you. Review the document and click Sign & Submit when ready.
                            </p>
                        ) : (
                            myTags.map((tag) => {
                                const filled = filledFields[tag.tagId];
                                const isSig = tag.tagType === 'signature' || tag.tagType === 'initial';
                                return (
                                    <div
                                        key={tag.tagId}
                                        onClick={() => {
                                            setSelectedTagId(tag.tagId);
                                            if (tag.pageNumber !== currentPage) setCurrentPage(tag.pageNumber);
                                            if (isSig) openSignaturePad(tag.tagId);
                                        }}
                                        className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer border transition-all ${selectedTagId === tag.tagId
                                                ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-300'
                                                : filled
                                                    ? 'border-green-200 bg-green-50 hover:bg-green-100'
                                                    : tag.required
                                                        ? 'border-red-200 bg-red-50 hover:bg-red-100'
                                                        : 'border-gray-200 bg-gray-50 hover:bg-gray-100'
                                            }`}
                                    >
                                        <div
                                            className={`flex-shrink-0 ${filled ? 'text-green-600' : tag.required ? 'text-red-500' : 'text-gray-400'
                                                }`}
                                        >
                                            {filled ? (
                                                <CheckCircle className="w-5 h-5" />
                                            ) : (
                                                TAG_ICONS[tag.tagType]
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium text-gray-900 truncate">{tag.label}</p>
                                            <p className="text-xs text-gray-500">
                                                Page {tag.pageNumber} · {tag.tagType}
                                                {tag.required && !filled && (
                                                    <span className="text-red-500 ml-1">· required</span>
                                                )}
                                            </p>
                                            {filled && !isSig && (
                                                <p className="text-xs text-green-700 truncate mt-0.5">{filled}</p>
                                            )}
                                            {filled && isSig && (
                                                <img src={filled} alt="sig" className="h-6 mt-1" />
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* Submit */}
                    <div className="p-4 border-t space-y-3">
                        <button
                            onClick={handleSubmit}
                            disabled={(myTags.length > 0 && !allRequiredFilled) || isSubmitting}
                            className="w-full px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                            {isSubmitting ? (
                                <>
                                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                                    Signing...
                                </>
                            ) : (
                                <>
                                    <Pen className="w-4 h-4" />
                                    {myTags.length === 0 || allRequiredFilled
                                        ? 'Sign & Submit'
                                        : `${unfilledCount} field${unfilledCount !== 1 ? 's' : ''} remaining`}
                                </>
                            )}
                        </button>
                        <p className="text-[11px] text-gray-500 text-center">
                            By clicking "Sign & Submit", you agree that your electronic signature is legally binding.
                        </p>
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
                onSave={handleSignatureSave}
                signerName={context?.recipient_name || ''}
            />
        </div>
    );
}
