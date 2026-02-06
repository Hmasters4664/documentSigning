import React, { useState, useEffect, useRef } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { 
  ChevronLeft, ChevronRight, ZoomIn, ZoomOut, 
  Pen, Type, Calendar, Edit3, Check, AlertCircle 
} from 'lucide-react';
import { Button } from './Button';
import { DetectedTag } from '../services/documentSigningService';

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

interface TagOverlayProps {
  tag: DetectedTag;
  containerWidth: number;
  containerHeight: number;
  pdfWidth: number;
  pdfHeight: number;
  onValueChange: (tagId: string, value: string) => void;
  onSignatureClick: (tagId: string) => void;
  isSignatureReady: boolean;
}

const TagOverlay: React.FC<TagOverlayProps> = ({
  tag,
  containerWidth,
  containerHeight,
  pdfWidth,
  pdfHeight,
  onValueChange,
  onSignatureClick,
  isSignatureReady,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [localValue, setLocalValue] = useState(tag.value || '');
  const inputRef = useRef<HTMLInputElement>(null);

  // Convert PDF coordinates to screen coordinates
  const scaleX = containerWidth / pdfWidth;
  const scaleY = containerHeight / pdfHeight;
  
  const screenX = tag.xPosition * scaleX;
  // PDF Y is from bottom, screen Y is from top
  const screenY = containerHeight - (tag.yPosition * scaleY) - (tag.height * scaleY);
  const screenWidth = tag.width * scaleX;
  const screenHeight = tag.height * scaleY;

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleBlur = () => {
    setIsEditing(false);
    onValueChange(tag.tagId, localValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleBlur();
    } else if (e.key === 'Escape') {
      setLocalValue(tag.value || '');
      setIsEditing(false);
    }
  };

  const getTagIcon = () => {
    switch (tag.tagType) {
      case 'signature':
        return <Pen className="w-4 h-4" />;
      case 'date':
        return <Calendar className="w-4 h-4" />;
      case 'initial':
        return <Edit3 className="w-4 h-4" />;
      default:
        return <Type className="w-4 h-4" />;
    }
  };

  const getTagColor = () => {
    switch (tag.tagType) {
      case 'signature':
        return {
          bg: tag.filled ? 'bg-green-100' : 'bg-orange-100',
          border: tag.filled ? 'border-green-500' : 'border-orange-500',
          text: tag.filled ? 'text-green-700' : 'text-orange-700',
        };
      case 'date':
        return {
          bg: tag.filled ? 'bg-green-100' : 'bg-emerald-100',
          border: tag.filled ? 'border-green-500' : 'border-emerald-500',
          text: tag.filled ? 'text-green-700' : 'text-emerald-700',
        };
      case 'initial':
        return {
          bg: tag.filled ? 'bg-green-100' : 'bg-pink-100',
          border: tag.filled ? 'border-green-500' : 'border-pink-500',
          text: tag.filled ? 'text-green-700' : 'text-pink-700',
        };
      default:
        return {
          bg: tag.filled ? 'bg-green-100' : 'bg-blue-100',
          border: tag.filled ? 'border-green-500' : 'border-blue-500',
          text: tag.filled ? 'text-green-700' : 'text-blue-700',
        };
    }
  };

  const colors = getTagColor();

  // Signature tag - render as a button
  if (tag.tagType === 'signature') {
    return (
      <div
        className={`absolute transition-all duration-200 ${colors.bg} ${colors.border} border-2 rounded-lg flex items-center justify-center cursor-pointer hover:shadow-lg`}
        style={{
          left: screenX,
          top: screenY,
          width: screenWidth,
          height: screenHeight,
        }}
        onClick={() => isSignatureReady && onSignatureClick(tag.tagId)}
      >
        {tag.filled ? (
          <div className="flex items-center gap-2 text-green-700">
            <Check className="w-5 h-5" />
            <span className="font-medium">Signed</span>
          </div>
        ) : (
          <button
            disabled={!isSignatureReady}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
              isSignatureReady
                ? 'bg-orange-500 hover:bg-orange-600 text-white shadow-md'
                : 'bg-gray-300 text-gray-500 cursor-not-allowed'
            }`}
          >
            <Pen className="w-4 h-4" />
            <span className="font-medium">
              {isSignatureReady ? 'Click to Sign' : 'Complete required fields'}
            </span>
          </button>
        )}
        {!isSignatureReady && !tag.filled && (
          <div className="absolute -bottom-6 left-0 right-0 text-center">
            <span className="text-xs text-orange-600 bg-orange-50 px-2 py-0.5 rounded">
              Fill all required fields first
            </span>
          </div>
        )}
      </div>
    );
  }

  // Text/Date/Initial tag - render as editable field
  return (
    <div
      className={`absolute transition-all duration-200 ${colors.bg} ${colors.border} border-2 rounded-lg overflow-hidden`}
      style={{
        left: screenX,
        top: screenY,
        width: screenWidth,
        height: screenHeight,
      }}
    >
      {isEditing ? (
        <input
          ref={inputRef}
          type={tag.tagType === 'date' ? 'date' : 'text'}
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className="w-full h-full px-3 bg-white border-none outline-none text-gray-900"
          placeholder={tag.placeholder || tag.label}
        />
      ) : (
        <div
          onClick={() => setIsEditing(true)}
          className={`w-full h-full px-3 flex items-center gap-2 cursor-text hover:bg-white/50 transition-colors ${colors.text}`}
        >
          {!tag.value && !localValue ? (
            <>
              {getTagIcon()}
              <span className="text-sm opacity-70">
                {tag.placeholder || `Enter ${tag.label}`}
                {tag.required && ' *'}
              </span>
            </>
          ) : (
            <>
              {tag.filled && <Check className="w-4 h-4 text-green-600 flex-shrink-0" />}
              <span className="text-gray-900 truncate">{localValue || tag.value}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
};

interface TaggedDocumentViewerProps {
  file: File;
  tags: DetectedTag[];
  onTagsChange: (tags: DetectedTag[]) => void;
  signerName: string;
  signatureImage: Blob | null;
  onSignatureClick: (tagId: string) => void;
}

export const TaggedDocumentViewer: React.FC<TaggedDocumentViewerProps> = ({
  file,
  tags,
  onTagsChange,
  signerName,
  signatureImage,
  onSignatureClick,
}) => {
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [containerDimensions, setContainerDimensions] = useState({ width: 0, height: 0 });
  const [pdfDimensions, setPdfDimensions] = useState({ width: 612, height: 792 });

  // Signature is ready only when:
  // 1. Signer name or signature image is provided AND
  // 2. All required non-signature fields are filled
  const hasSignerInfo = !!(signerName.trim() || signatureImage);
  const requiredNonSignatureFields = tags.filter((t) => t.required && t.tagType !== 'signature');
  const allRequiredNonSignatureFilled = requiredNonSignatureFields.every((t) => t.filled);
  const isSignatureReady = hasSignerInfo && allRequiredNonSignatureFilled;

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

  const handleValueChange = (tagId: string, value: string) => {
    const updatedTags = tags.map((tag) =>
      tag.tagId === tagId
        ? { ...tag, value, filled: value.trim().length > 0 }
        : tag
    );
    onTagsChange(updatedTags);
  };

  const handleSignatureClick = (tagId: string) => {
    // Mark the signature as filled
    const updatedTags = tags.map((tag) =>
      tag.tagId === tagId ? { ...tag, filled: true } : tag
    );
    onTagsChange(updatedTags);
    onSignatureClick(tagId);
  };

  const currentPageTags = tags.filter((tag) => tag.pageNumber === currentPage);
  const filledCount = tags.filter((t) => t.filled).length;
  const requiredCount = tags.filter((t) => t.required).length;
  const requiredFilledCount = tags.filter((t) => t.required && t.filled).length;

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-3 bg-white border-b">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
          >
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <span className="text-sm text-gray-600">
            Page {currentPage} of {numPages || '?'}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
            disabled={currentPage >= numPages}
          >
            <ChevronRight className="w-5 h-5" />
          </Button>
        </div>

        {/* Progress indicator */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-sm">
            {requiredFilledCount === requiredCount ? (
              <Check className="w-4 h-4 text-green-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-orange-500" />
            )}
            <span className={requiredFilledCount === requiredCount ? 'text-green-600' : 'text-orange-600'}>
              {filledCount}/{tags.length} fields filled
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}>
            <ZoomOut className="w-5 h-5" />
          </Button>
          <span className="text-sm text-gray-600 min-w-[60px] text-center">
            {Math.round(scale * 100)}%
          </span>
          <Button variant="ghost" size="sm" onClick={() => setScale((s) => Math.min(2.5, s + 0.25))}>
            <ZoomIn className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* PDF Display with Tag Overlays */}
      <div className="flex-1 overflow-auto bg-gray-200 p-4">
        <div className="flex justify-center">
          <div className="relative inline-block">
            <Document
              file={file}
              onLoadSuccess={onDocumentLoadSuccess}
              loading={
                <div className="flex items-center justify-center p-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
                </div>
              }
              error={
                <div className="text-red-500 p-8 text-center">
                  Failed to load PDF. Please try another file.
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

            {/* Tag Overlays */}
            {containerDimensions.width > 0 && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  width: containerDimensions.width,
                  height: containerDimensions.height,
                }}
              >
                {currentPageTags.map((tag) => (
                  <div key={tag.tagId} className="pointer-events-auto">
                    <TagOverlay
                      tag={tag}
                      containerWidth={containerDimensions.width}
                      containerHeight={containerDimensions.height}
                      pdfWidth={pdfDimensions.width}
                      pdfHeight={pdfDimensions.height}
                      onValueChange={handleValueChange}
                      onSignatureClick={handleSignatureClick}
                      isSignatureReady={isSignatureReady}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TaggedDocumentViewer;
