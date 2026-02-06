import React, { useState, useRef, useEffect } from 'react';
import { Move, Pen } from 'lucide-react';

interface SignaturePlacementProps {
  containerWidth: number;
  containerHeight: number;
  pdfWidth: number;
  pdfHeight: number;
  onPositionChange: (x: number, y: number) => void;
  signatureWidth?: number;
  signatureHeight?: number;
  // Controlled position (in PDF coordinates)
  pdfPosition?: { x: number; y: number };
  // Signature image to display
  signatureImage?: string | null;
  // Callback when signature area is clicked
  onSignatureClick?: () => void;
}

export const SignaturePlacement: React.FC<SignaturePlacementProps> = ({
  containerWidth,
  containerHeight,
  pdfWidth,
  pdfHeight,
  onPositionChange,
  signatureWidth = 200,
  signatureHeight = 50,
  pdfPosition,
  signatureImage,
  onSignatureClick,
}) => {
  // Scale factors to convert screen coords to PDF coords
  const scaleX = pdfWidth / containerWidth;
  const scaleY = pdfHeight / containerHeight;

  // Convert PDF position to screen position for initial state
  const pdfToScreen = (pdfX: number, pdfY: number) => ({
    x: pdfX / scaleX,
    y: containerHeight - (pdfY / scaleY) - signatureHeight,
  });

  // Initialize position from pdfPosition or default
  const getInitialPosition = () => {
    if (pdfPosition) {
      return pdfToScreen(pdfPosition.x, pdfPosition.y);
    }
    return { x: 50, y: containerHeight - 100 };
  };

  const [position, setPosition] = useState(getInitialPosition);
  const [isDragging, setIsDragging] = useState(false);
  const placeholderRef = useRef<HTMLDivElement>(null);
  const dragOffset = useRef({ x: 0, y: 0 });

  // Update position when pdfPosition prop changes (controlled mode)
  useEffect(() => {
    if (pdfPosition && !isDragging) {
      const screenPos = pdfToScreen(pdfPosition.x, pdfPosition.y);
      setPosition(screenPos);
    }
  }, [pdfPosition?.x, pdfPosition?.y, containerWidth, containerHeight]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;

      const container = placeholderRef.current?.parentElement;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      let newX = e.clientX - rect.left - dragOffset.current.x;
      let newY = e.clientY - rect.top - dragOffset.current.y;

      // Constrain to container bounds
      newX = Math.max(0, Math.min(containerWidth - signatureWidth, newX));
      newY = Math.max(0, Math.min(containerHeight - signatureHeight, newY));

      setPosition({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      if (isDragging) {
        setIsDragging(false);
        // Convert to PDF coordinates (flip Y axis since PDF origin is bottom-left)
        const pdfX = position.x * scaleX;
        const pdfY = (containerHeight - position.y - signatureHeight) * scaleY;
        onPositionChange(pdfX, pdfY);
      }
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, position, containerWidth, containerHeight, signatureWidth, signatureHeight, scaleX, scaleY, onPositionChange]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    dragOffset.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    setIsDragging(true);
  };

  const handleClick = (e: React.MouseEvent) => {
    // Only trigger click if not dragging
    if (!isDragging && onSignatureClick) {
      e.stopPropagation();
      onSignatureClick();
    }
  };

  return (
    <div
      ref={placeholderRef}
      className={`
        absolute select-none
        border-2 rounded-lg
        flex flex-col items-center justify-center
        transition-all duration-200
        ${signatureImage 
          ? 'border-solid border-green-500 bg-green-50/80' 
          : 'border-dashed border-primary-500 bg-primary-50/50 hover:shadow-md cursor-pointer'
        }
        ${isDragging ? 'shadow-lg scale-105' : ''}
      `}
      style={{
        left: position.x,
        top: position.y,
        width: signatureWidth,
        height: signatureHeight,
      }}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
    >
      {signatureImage ? (
        // Show signature image
        <div className="relative w-full h-full flex items-center justify-center p-2">
          <img
            src={signatureImage}
            alt="Your signature"
            className="max-w-full max-h-full object-contain"
            draggable={false}
          />
          <div className="absolute top-0 left-0 right-0 flex items-center justify-center">
            <span className="text-[10px] text-green-600 bg-green-100 px-2 py-0.5 rounded-b-md">
              Drag to move • Click to change
            </span>
          </div>
        </div>
      ) : (
        // Show placeholder with click to sign
        <>
          <button
            className="flex items-center gap-2 px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white rounded-lg transition-colors shadow-md"
            onClick={(e) => {
              e.stopPropagation();
              onSignatureClick?.();
            }}
          >
            <Pen className="w-4 h-4" />
            <span className="text-sm font-medium">Click to Sign</span>
          </button>
          <div className="flex items-center gap-1 mt-1 text-gray-500">
            <Move className="w-3 h-3" />
            <span className="text-[10px]">Drag to position</span>
          </div>
        </>
      )}
      
      {/* Corner handles */}
      <div className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-primary-600 rounded-full cursor-move" />
      <div className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-primary-600 rounded-full cursor-move" />
      <div className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-primary-600 rounded-full cursor-move" />
      <div className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-primary-600 rounded-full cursor-move" />
    </div>
  );
};
