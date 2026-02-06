import React, { useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from './Button';
import { SignaturePlacement } from './SignaturePlacement';
import { TextFieldOverlay } from './DraggableTextField';
import { TextField } from '../services/documentSigningService';

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

interface PDFViewerProps {
  file: File;
  currentPage: number;
  onPageChange: (page: number) => void;
  onPositionChange: (x: number, y: number) => void;
  showPlacement?: boolean;
  // Signature position (in PDF coordinates) for controlled mode
  signaturePosition?: { x: number; y: number };
  // Signature image to display in the placement area
  signatureImage?: string | null;
  // Callback when signature area is clicked
  onSignatureClick?: () => void;
  // Text field props
  textFields?: TextField[];
  selectedTextFieldId?: string | null;
  onSelectTextField?: (id: string | null) => void;
  onUpdateTextField?: (id: string, updates: Partial<TextField>) => void;
  onDeleteTextField?: (id: string) => void;
  onAddTextField?: (x: number, y: number) => void;
  showTextFields?: boolean;
}

export const PDFViewer: React.FC<PDFViewerProps> = ({
  file,
  currentPage,
  onPageChange,
  onPositionChange,
  showPlacement = true,
  signaturePosition,
  signatureImage,
  onSignatureClick,
  textFields = [],
  selectedTextFieldId = null,
  onSelectTextField,
  onUpdateTextField,
  onDeleteTextField,
  onAddTextField,
  showTextFields = false,
}) => {
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState(1.0);
  const [containerDimensions, setContainerDimensions] = useState({ width: 0, height: 0 });
  const [pdfDimensions, setPdfDimensions] = useState({ width: 612, height: 792 }); // Default US Letter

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

  const goToPrevPage = () => {
    if (currentPage > 1) {
      onPageChange(currentPage - 1);
    }
  };

  const goToNextPage = () => {
    if (currentPage < numPages) {
      onPageChange(currentPage + 1);
    }
  };

  const zoomIn = () => {
    setScale((prev) => Math.min(prev + 0.25, 2.5));
  };

  const zoomOut = () => {
    setScale((prev) => Math.max(prev - 0.25, 0.5));
  };

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-3 bg-white border-b">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={goToPrevPage}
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
            onClick={goToNextPage}
            disabled={currentPage >= numPages}
          >
            <ChevronRight className="w-5 h-5" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={zoomOut}>
            <ZoomOut className="w-5 h-5" />
          </Button>
          <span className="text-sm text-gray-600 min-w-[60px] text-center">
            {Math.round(scale * 100)}%
          </span>
          <Button variant="ghost" size="sm" onClick={zoomIn}>
            <ZoomIn className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* PDF Display */}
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

            {/* Signature Placement Overlay - Always rendered to preserve position */}
            {containerDimensions.width > 0 && (
              <div
                className="absolute inset-0 transition-opacity duration-200"
                style={{
                  width: containerDimensions.width,
                  height: containerDimensions.height,
                  opacity: showPlacement ? 1 : 0,
                  pointerEvents: showPlacement ? 'auto' : 'none',
                }}
              >
                <SignaturePlacement
                  containerWidth={containerDimensions.width}
                  containerHeight={containerDimensions.height}
                  pdfWidth={pdfDimensions.width}
                  pdfHeight={pdfDimensions.height}
                  onPositionChange={onPositionChange}
                  pdfPosition={signaturePosition}
                  signatureImage={signatureImage}
                  onSignatureClick={onSignatureClick}
                />
              </div>
            )}

            {/* Text Fields Overlay - Always rendered to preserve positions */}
            {containerDimensions.width > 0 && (
              <div
                className="absolute inset-0 transition-opacity duration-200"
                style={{
                  width: containerDimensions.width,
                  height: containerDimensions.height,
                  opacity: showTextFields ? 1 : 0.3,
                  pointerEvents: showTextFields ? 'auto' : 'none',
                }}
              >
                <TextFieldOverlay
                  textFields={textFields}
                  currentPage={currentPage}
                  selectedFieldId={selectedTextFieldId}
                  onSelectField={onSelectTextField || (() => {})}
                  onUpdateField={onUpdateTextField || (() => {})}
                  onDeleteField={onDeleteTextField || (() => {})}
                  containerWidth={containerDimensions.width}
                  containerHeight={containerDimensions.height}
                  pdfWidth={pdfDimensions.width}
                  pdfHeight={pdfDimensions.height}
                  scale={scale}
                  onAddField={onAddTextField || (() => {})}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
