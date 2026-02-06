import React, { useState, useCallback } from 'react';
import {
  ArrowLeft,
  Download,
  Type,
  Pen,
  Calendar,
  Edit3,
  Trash2,
  Save,
  Loader2,
  CheckCircle,
  GripVertical,
} from 'lucide-react';
import { Document, Page, pdfjs } from 'react-pdf';
import { Button } from '../components/Button';
import { documentSigningService, DocumentTag } from '../services/documentSigningService';

// Set up PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

interface TagCreatorPageProps {
  file: File;
  onBack: () => void;
}

type TagType = 'text' | 'signature' | 'date' | 'initial';

interface DraggableTag extends DocumentTag {
  isDragging?: boolean;
}

const TAG_COLORS: Record<TagType, { bg: string; border: string; text: string }> = {
  text: { bg: 'bg-blue-100', border: 'border-blue-500', text: 'text-blue-700' },
  signature: { bg: 'bg-orange-100', border: 'border-orange-500', text: 'text-orange-700' },
  date: { bg: 'bg-green-100', border: 'border-green-500', text: 'text-green-700' },
  initial: { bg: 'bg-pink-100', border: 'border-pink-500', text: 'text-pink-700' },
};

const TAG_ICONS: Record<TagType, React.ReactNode> = {
  text: <Type className="w-4 h-4" />,
  signature: <Pen className="w-4 h-4" />,
  date: <Calendar className="w-4 h-4" />,
  initial: <Edit3 className="w-4 h-4" />,
};

const TAG_DEFAULTS: Record<TagType, { width: number; height: number }> = {
  text: { width: 200, height: 30 },
  signature: { width: 250, height: 60 },
  date: { width: 150, height: 30 },
  initial: { width: 80, height: 40 },
};

export const TagCreatorPage: React.FC<TagCreatorPageProps> = ({ file, onBack }) => {
  // PDF state
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [containerDimensions, setContainerDimensions] = useState({ width: 0, height: 0 });
  const [pdfDimensions, setPdfDimensions] = useState({ width: 612, height: 792 });

  // Tags state
  const [tags, setTags] = useState<DraggableTag[]>([]);
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [draggedTagId, setDraggedTagId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [taggedBlob, setTaggedBlob] = useState<Blob | null>(null);

  // Tag being edited
  const [editingTag, setEditingTag] = useState<DraggableTag | null>(null);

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

  // Convert screen coordinates to PDF coordinates
  const screenToPdf = useCallback(
    (screenX: number, screenY: number) => {
      const scaleX = pdfDimensions.width / containerDimensions.width;
      const scaleY = pdfDimensions.height / containerDimensions.height;
      return {
        x: screenX * scaleX,
        y: (containerDimensions.height - screenY) * scaleY, // Flip Y for PDF
      };
    },
    [containerDimensions, pdfDimensions]
  );

  // Convert PDF coordinates to screen coordinates
  const pdfToScreen = useCallback(
    (pdfX: number, pdfY: number, height: number) => {
      const scaleX = containerDimensions.width / pdfDimensions.width;
      const scaleY = containerDimensions.height / pdfDimensions.height;
      return {
        x: pdfX * scaleX,
        y: containerDimensions.height - (pdfY * scaleY) - (height * scaleY),
      };
    },
    [containerDimensions, pdfDimensions]
  );

  const addTag = (type: TagType) => {
    const defaults = TAG_DEFAULTS[type];
    const newTag: DraggableTag = {
      tagId: `tag-${Date.now()}`,
      tagType: type,
      label: type === 'signature' ? 'Signature' : type === 'date' ? 'Date' : type === 'initial' ? 'Initials' : 'Text Field',
      pageNumber: currentPage,
      xPosition: 100,
      yPosition: pdfDimensions.height - 150, // Near top of page
      width: defaults.width,
      height: defaults.height,
      required: true,
      placeholder: '',
    };
    setTags([...tags, newTag]);
    setSelectedTagId(newTag.tagId);
    setEditingTag(newTag);
  };

  const updateTag = (tagId: string, updates: Partial<DraggableTag>) => {
    setTags((prev) =>
      prev.map((tag) => (tag.tagId === tagId ? { ...tag, ...updates } : tag))
    );
    if (editingTag?.tagId === tagId) {
      setEditingTag((prev) => (prev ? { ...prev, ...updates } : null));
    }
  };

  const deleteTag = (tagId: string) => {
    setTags((prev) => prev.filter((tag) => tag.tagId !== tagId));
    if (selectedTagId === tagId) {
      setSelectedTagId(null);
      setEditingTag(null);
    }
  };

  // Drag handlers
  const handleMouseDown = (e: React.MouseEvent, tagId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const tag = tags.find((t) => t.tagId === tagId);
    if (!tag) return;

    const rect = (e.target as HTMLElement).closest('.tag-container')?.getBoundingClientRect();
    if (!rect) return;

    setDragOffset({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
    setDraggedTagId(tagId);
    setSelectedTagId(tagId);
    setEditingTag(tag);
  };

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!draggedTagId) return;

      const container = e.currentTarget as HTMLElement;
      const rect = container.getBoundingClientRect();
      
      let newX = e.clientX - rect.left - dragOffset.x;
      let newY = e.clientY - rect.top - dragOffset.y;

      // Constrain to container
      const tag = tags.find((t) => t.tagId === draggedTagId);
      if (!tag) return;

      const tagScreenWidth = (tag.width / pdfDimensions.width) * containerDimensions.width;
      const tagScreenHeight = (tag.height / pdfDimensions.height) * containerDimensions.height;

      newX = Math.max(0, Math.min(containerDimensions.width - tagScreenWidth, newX));
      newY = Math.max(0, Math.min(containerDimensions.height - tagScreenHeight, newY));

      // Convert to PDF coordinates
      const pdfCoords = screenToPdf(newX, newY + tagScreenHeight);

      updateTag(draggedTagId, {
        xPosition: pdfCoords.x,
        yPosition: pdfCoords.y,
      });
    },
    [draggedTagId, dragOffset, tags, screenToPdf, containerDimensions, pdfDimensions]
  );

  const handleMouseUp = () => {
    setDraggedTagId(null);
  };

  const handleCreateTaggedDocument = async () => {
    if (tags.length === 0) {
      alert('Please add at least one tag to the document');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await documentSigningService.createTaggedDocument(file, tags);
      if (result.success && result.signedBlob) {
        setTaggedBlob(result.signedBlob);
        setIsSuccess(true);
      } else {
        alert(result.error || 'Failed to create tagged document');
      }
    } catch (error) {
      console.error('Error creating tagged document:', error);
      alert('An error occurred while creating the tagged document');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownload = () => {
    if (taggedBlob) {
      documentSigningService.downloadSignedDocument(taggedBlob, `tagged_${file.name}`);
    }
  };

  const currentPageTags = tags.filter((tag) => tag.pageNumber === currentPage);

  // Success state
  if (isSuccess) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Document Tagged Successfully!
          </h2>
          <p className="text-gray-600 mb-4">
            Your document now has {tags.length} tag{tags.length !== 1 ? 's' : ''} for form filling.
          </p>
          <div className="bg-gray-50 rounded-lg p-4 mb-6 text-left">
            <p className="text-sm text-gray-600 mb-2">Tags added:</p>
            <ul className="text-sm space-y-1">
              {tags.map((tag) => (
                <li key={tag.tagId} className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${TAG_COLORS[tag.tagType].bg}`} />
                  <span>{tag.label}</span>
                  <span className="text-gray-400">({tag.tagType})</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <Button onClick={handleDownload} className="w-full" icon={<Download className="w-5 h-5" />}>
              Download Tagged PDF
            </Button>
            <Button variant="outline" onClick={onBack} className="w-full">
              Tag Another Document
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
                <h1 className="text-xl font-semibold text-gray-900">Tag Document</h1>
                <p className="text-sm text-gray-500 truncate max-w-xs">{file.name}</p>
              </div>
            </div>
            <Button
              onClick={handleCreateTaggedDocument}
              disabled={tags.length === 0 || isSubmitting}
              loading={isSubmitting}
              icon={isSubmitting ? undefined : <Save className="w-4 h-4" />}
            >
              {isSubmitting ? 'Creating...' : 'Create Tagged Document'}
            </Button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* PDF Viewer with Tags */}
        <div className="flex-1 flex flex-col">
          {/* Toolbar */}
          <div className="flex items-center justify-between px-4 py-3 bg-white border-b">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
              >
                ←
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
                →
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}>
                -
              </Button>
              <span className="text-sm text-gray-600 min-w-[60px] text-center">
                {Math.round(scale * 100)}%
              </span>
              <Button variant="ghost" size="sm" onClick={() => setScale((s) => Math.min(2, s + 0.25))}>
                +
              </Button>
            </div>
          </div>

          {/* PDF Display */}
          <div className="flex-1 overflow-auto bg-gray-200 p-4">
            <div className="flex justify-center">
              <div
                className="relative inline-block"
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
              >
                <Document
                  file={file}
                  onLoadSuccess={onDocumentLoadSuccess}
                  loading={
                    <div className="flex items-center justify-center p-8">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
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
                    className="absolute inset-0"
                    style={{
                      width: containerDimensions.width,
                      height: containerDimensions.height,
                    }}
                  >
                    {currentPageTags.map((tag) => {
                      const screenPos = pdfToScreen(tag.xPosition, tag.yPosition, tag.height);
                      const screenWidth = (tag.width / pdfDimensions.width) * containerDimensions.width;
                      const screenHeight = (tag.height / pdfDimensions.height) * containerDimensions.height;
                      const colors = TAG_COLORS[tag.tagType];
                      const isSelected = selectedTagId === tag.tagId;

                      return (
                        <div
                          key={tag.tagId}
                          className={`tag-container absolute cursor-move select-none transition-shadow ${
                            colors.bg
                          } ${colors.border} border-2 rounded-lg flex items-center gap-2 px-2 ${
                            isSelected ? 'ring-2 ring-primary-500 shadow-lg' : 'hover:shadow-md'
                          } ${draggedTagId === tag.tagId ? 'opacity-80' : ''}`}
                          style={{
                            left: screenPos.x,
                            top: screenPos.y,
                            width: screenWidth,
                            height: screenHeight,
                          }}
                          onMouseDown={(e) => handleMouseDown(e, tag.tagId)}
                          onClick={() => {
                            setSelectedTagId(tag.tagId);
                            setEditingTag(tag);
                          }}
                        >
                          <GripVertical className={`w-3 h-3 ${colors.text} flex-shrink-0`} />
                          <span className={`${colors.text} flex-shrink-0`}>
                            {TAG_ICONS[tag.tagType]}
                          </span>
                          <span className={`text-xs ${colors.text} truncate`}>
                            {tag.label}
                            {tag.required && <span className="text-red-500 ml-1">*</span>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="w-80 bg-white border-l overflow-y-auto">
          <div className="p-4 space-y-6">
            {/* Add Tags Section */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-3">Add Tag</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => addTag('text')}
                  className="flex items-center gap-2 p-3 rounded-lg border-2 border-dashed border-blue-300 bg-blue-50 hover:bg-blue-100 transition-colors"
                >
                  <Type className="w-4 h-4 text-blue-600" />
                  <span className="text-sm text-blue-700">Text</span>
                </button>
                <button
                  onClick={() => addTag('signature')}
                  className="flex items-center gap-2 p-3 rounded-lg border-2 border-dashed border-orange-300 bg-orange-50 hover:bg-orange-100 transition-colors"
                >
                  <Pen className="w-4 h-4 text-orange-600" />
                  <span className="text-sm text-orange-700">Signature</span>
                </button>
                <button
                  onClick={() => addTag('date')}
                  className="flex items-center gap-2 p-3 rounded-lg border-2 border-dashed border-green-300 bg-green-50 hover:bg-green-100 transition-colors"
                >
                  <Calendar className="w-4 h-4 text-green-600" />
                  <span className="text-sm text-green-700">Date</span>
                </button>
                <button
                  onClick={() => addTag('initial')}
                  className="flex items-center gap-2 p-3 rounded-lg border-2 border-dashed border-pink-300 bg-pink-50 hover:bg-pink-100 transition-colors"
                >
                  <Edit3 className="w-4 h-4 text-pink-600" />
                  <span className="text-sm text-pink-700">Initial</span>
                </button>
              </div>
            </div>

            {/* Tags List */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-3">
                Tags ({tags.length})
              </h3>
              {tags.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">
                  Click a button above to add a tag, then drag it on the PDF to position it.
                </p>
              ) : (
                <div className="space-y-2">
                  {tags.map((tag) => {
                    const colors = TAG_COLORS[tag.tagType];
                    const isSelected = selectedTagId === tag.tagId;
                    return (
                      <div
                        key={tag.tagId}
                        onClick={() => {
                          setSelectedTagId(tag.tagId);
                          setEditingTag(tag);
                          if (tag.pageNumber !== currentPage) {
                            setCurrentPage(tag.pageNumber);
                          }
                        }}
                        className={`flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all ${
                          isSelected
                            ? `${colors.bg} ${colors.border} border-2`
                            : 'bg-gray-50 hover:bg-gray-100 border border-gray-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={colors.text}>{TAG_ICONS[tag.tagType]}</span>
                          <div>
                            <p className="text-sm font-medium text-gray-900">{tag.label}</p>
                            <p className="text-xs text-gray-500">Page {tag.pageNumber}</p>
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteTag(tag.tagId);
                          }}
                          className="p-1 hover:bg-red-100 rounded text-red-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tag Editor */}
            {editingTag && (
              <div className="border-t pt-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Edit Tag</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Label
                    </label>
                    <input
                      type="text"
                      value={editingTag.label}
                      onChange={(e) => updateTag(editingTag.tagId, { label: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Placeholder Text
                    </label>
                    <input
                      type="text"
                      value={editingTag.placeholder || ''}
                      onChange={(e) => updateTag(editingTag.tagId, { placeholder: e.target.value })}
                      placeholder="Optional hint text"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Width
                      </label>
                      <input
                        type="number"
                        value={editingTag.width}
                        onChange={(e) => updateTag(editingTag.tagId, { width: parseInt(e.target.value) || 100 })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Height
                      </label>
                      <input
                        type="number"
                        value={editingTag.height}
                        onChange={(e) => updateTag(editingTag.tagId, { height: parseInt(e.target.value) || 30 })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editingTag.required}
                      onChange={(e) => updateTag(editingTag.tagId, { required: e.target.checked })}
                      className="w-4 h-4 text-primary-600 border-gray-300 rounded"
                    />
                    <span className="text-sm text-gray-700">Required field</span>
                  </label>
                </div>
              </div>
            )}

            {/* Help */}
            <div className="bg-blue-50 rounded-lg p-4">
              <h4 className="text-sm font-medium text-blue-800 mb-2">💡 Tips</h4>
              <ul className="text-xs text-blue-700 space-y-1">
                <li>• Click a tag type to add it to the document</li>
                <li>• Drag tags on the PDF to position them</li>
                <li>• Click a tag to select and edit its properties</li>
                <li>• Required tags must be filled when signing</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Loading Overlay */}
      {isSubmitting && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 flex flex-col items-center">
            <Loader2 className="w-12 h-12 text-primary-600 animate-spin mb-4" />
            <p className="text-lg font-medium text-gray-900">Creating Tagged Document...</p>
            <p className="text-gray-500">This may take a moment</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default TagCreatorPage;
