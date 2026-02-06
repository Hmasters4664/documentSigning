import React, { useState, useRef, useEffect } from 'react';
import { Type, X, GripVertical } from 'lucide-react';
import { TextField } from '../services/documentSigningService';

interface DraggableTextFieldProps {
  field: TextField;
  containerWidth: number;
  containerHeight: number;
  pdfWidth: number;
  pdfHeight: number;
  scale: number;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate: (updates: Partial<TextField>) => void;
  onDelete: () => void;
}

export const DraggableTextField: React.FC<DraggableTextFieldProps> = ({
  field,
  containerWidth,
  containerHeight,
  pdfWidth,
  pdfHeight,
  scale,
  isSelected,
  onSelect,
  onUpdate,
  onDelete,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const elementRef = useRef<HTMLDivElement>(null);

  // Convert PDF coordinates to screen coordinates
  const pdfToScreen = (pdfX: number, pdfY: number) => {
    const scaleX = containerWidth / pdfWidth;
    const scaleY = containerHeight / pdfHeight;
    return {
      x: pdfX * scaleX,
      // PDF Y is from bottom, screen Y is from top
      y: containerHeight - (pdfY * scaleY) - ((field.fontSize || 12) * scale),
    };
  };

  // Convert screen coordinates to PDF coordinates
  const screenToPdf = (screenX: number, screenY: number) => {
    const scaleX = pdfWidth / containerWidth;
    const scaleY = pdfHeight / containerHeight;
    return {
      x: Math.max(0, Math.min(pdfWidth - 50, screenX * scaleX)),
      // Convert back to PDF coordinate system (Y from bottom)
      y: Math.max(0, Math.min(pdfHeight - 20, (containerHeight - screenY - ((field.fontSize || 12) * scale)) * scaleY)),
    };
  };

  const screenPos = pdfToScreen(field.xPosition, field.yPosition);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isEditing) return;
    e.preventDefault();
    e.stopPropagation();
    
    onSelect();
    setIsDragging(true);
    
    const rect = elementRef.current?.getBoundingClientRect();
    if (rect) {
      setDragOffset({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;
    
    const container = elementRef.current?.parentElement;
    if (!container) return;
    
    const containerRect = container.getBoundingClientRect();
    const newScreenX = e.clientX - containerRect.left - dragOffset.x;
    const newScreenY = e.clientY - containerRect.top - dragOffset.y;
    
    const pdfCoords = screenToPdf(newScreenX, newScreenY);
    onUpdate({
      xPosition: Math.round(pdfCoords.x),
      yPosition: Math.round(pdfCoords.y),
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, dragOffset]);

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
    onSelect();
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleInputBlur = () => {
    setIsEditing(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      setIsEditing(false);
    }
    if (e.key === 'Escape') {
      setIsEditing(false);
    }
  };

  const fontSize = (field.fontSize || 12) * scale;
  const minWidth = Math.max(100, (field.text?.length || 10) * fontSize * 0.6);

  const getColorValue = (color: string) => {
    const colorMap: Record<string, string> = {
      black: '#000000',
      blue: '#0066CC',
      red: '#CC0000',
      green: '#006600',
    };
    return colorMap[color] || color || '#000000';
  };

  return (
    <div
      ref={elementRef}
      className={`absolute group cursor-move select-none ${
        isDragging ? 'z-50' : 'z-10'
      } ${isSelected ? 'z-20' : ''}`}
      style={{
        left: screenPos.x,
        top: screenPos.y,
        minWidth: minWidth,
      }}
      onMouseDown={handleMouseDown}
      onDoubleClick={handleDoubleClick}
    >
      {/* Field container */}
      <div
        className={`relative flex items-center gap-1 px-2 py-1 rounded transition-all ${
          isSelected
            ? 'ring-2 ring-primary-500 bg-primary-50/80'
            : 'hover:ring-2 hover:ring-primary-300 bg-white/60 hover:bg-white/80'
        } ${isDragging ? 'shadow-lg scale-105' : 'shadow-sm'}`}
      >
        {/* Drag handle */}
        <GripVertical className="w-3 h-3 text-gray-400 flex-shrink-0" />
        
        {/* Text display or input */}
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            value={field.text}
            onChange={(e) => onUpdate({ text: e.target.value })}
            onBlur={handleInputBlur}
            onKeyDown={handleInputKeyDown}
            className="bg-transparent border-none outline-none min-w-[80px]"
            style={{
              fontSize: fontSize,
              fontFamily: field.fontName || 'Helvetica',
              fontWeight: field.bold ? 'bold' : 'normal',
              fontStyle: field.italic ? 'italic' : 'normal',
              color: getColorValue(field.fontColor || 'black'),
            }}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span
            className={`whitespace-nowrap ${
              !field.text ? 'text-gray-400 italic' : ''
            }`}
            style={{
              fontSize: fontSize,
              fontFamily: field.fontName || 'Helvetica',
              fontWeight: field.bold ? 'bold' : 'normal',
              fontStyle: field.italic ? 'italic' : 'normal',
              color: field.text ? getColorValue(field.fontColor || 'black') : undefined,
            }}
          >
            {field.text || 'Double-click to edit'}
          </span>
        )}

        {/* Delete button */}
        {isSelected && !isEditing && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-md transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Position indicator when selected */}
      {isSelected && !isEditing && (
        <div className="absolute -bottom-5 left-0 text-[10px] text-gray-500 whitespace-nowrap">
          ({Math.round(field.xPosition)}, {Math.round(field.yPosition)})
        </div>
      )}
    </div>
  );
};

interface TextFieldOverlayProps {
  textFields: TextField[];
  currentPage: number;
  containerWidth: number;
  containerHeight: number;
  pdfWidth: number;
  pdfHeight: number;
  scale: number;
  selectedFieldId: string | null;
  onSelectField: (id: string | null) => void;
  onUpdateField: (id: string, updates: Partial<TextField>) => void;
  onDeleteField: (id: string) => void;
  onAddField: (x: number, y: number) => void;
}

export const TextFieldOverlay: React.FC<TextFieldOverlayProps> = ({
  textFields,
  currentPage,
  containerWidth,
  containerHeight,
  pdfWidth,
  pdfHeight,
  scale,
  selectedFieldId,
  onSelectField,
  onUpdateField,
  onDeleteField,
  onAddField,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Filter fields for current page
  const pageFields = textFields.filter((f) => f.pageNumber === currentPage);

  const handleContainerClick = (e: React.MouseEvent) => {
    // Deselect when clicking on empty space
    if (e.target === containerRef.current) {
      onSelectField(null);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (e.target !== containerRef.current) return;
    
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    
    // Convert to PDF coordinates
    const scaleX = pdfWidth / containerWidth;
    const scaleY = pdfHeight / containerHeight;
    const pdfX = screenX * scaleX;
    const pdfY = (containerHeight - screenY) * scaleY;
    
    onAddField(Math.round(pdfX), Math.round(pdfY));
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0"
      style={{ width: containerWidth, height: containerHeight }}
      onClick={handleContainerClick}
      onDoubleClick={handleDoubleClick}
    >
      {pageFields.map((field) => (
        <DraggableTextField
          key={field.id}
          field={field}
          containerWidth={containerWidth}
          containerHeight={containerHeight}
          pdfWidth={pdfWidth}
          pdfHeight={pdfHeight}
          scale={scale}
          isSelected={selectedFieldId === field.id}
          onSelect={() => onSelectField(field.id!)}
          onUpdate={(updates) => onUpdateField(field.id!, updates)}
          onDelete={() => onDeleteField(field.id!)}
        />
      ))}

      {/* Hint when no fields */}
      {pageFields.length === 0 && (
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-black/70 text-white text-xs px-3 py-1.5 rounded-full pointer-events-none">
          <Type className="w-3 h-3 inline mr-1" />
          Double-click to add a text field
        </div>
      )}
    </div>
  );
};
