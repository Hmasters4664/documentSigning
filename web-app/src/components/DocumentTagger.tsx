import React, { useState, useCallback } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import {
    ChevronLeft,
    ChevronRight,
    ZoomIn,
    ZoomOut,
    Pen,
    Type,
    Calendar,
    Edit3,
    Trash2,
    GripVertical,
    User,
} from 'lucide-react';
import { Button } from './Button';
import { DocumentTag } from '../services/workflowService';

pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

type TagType = 'text' | 'signature' | 'date' | 'initial';

interface Recipient {
    email: string;
    name: string;
    order: number;
}

interface DraggableTag extends DocumentTag {
    isDragging?: boolean;
}

interface DocumentTaggerProps {
    file: File | Blob | string;
    recipients: Recipient[];
    tags: DocumentTag[];
    onTagsChange: (tags: DocumentTag[]) => void;
}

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

// Generate distinct colors for each recipient
const RECIPIENT_COLORS = [
    { bg: 'bg-blue-100', border: 'border-blue-500', text: 'text-blue-700', ring: 'ring-blue-400', dot: 'bg-blue-500', lightBg: 'bg-blue-50', hoverBg: 'hover:bg-blue-100', borderDash: 'border-blue-300' },
    { bg: 'bg-orange-100', border: 'border-orange-500', text: 'text-orange-700', ring: 'ring-orange-400', dot: 'bg-orange-500', lightBg: 'bg-orange-50', hoverBg: 'hover:bg-orange-100', borderDash: 'border-orange-300' },
    { bg: 'bg-emerald-100', border: 'border-emerald-500', text: 'text-emerald-700', ring: 'ring-emerald-400', dot: 'bg-emerald-500', lightBg: 'bg-emerald-50', hoverBg: 'hover:bg-emerald-100', borderDash: 'border-emerald-300' },
    { bg: 'bg-purple-100', border: 'border-purple-500', text: 'text-purple-700', ring: 'ring-purple-400', dot: 'bg-purple-500', lightBg: 'bg-purple-50', hoverBg: 'hover:bg-purple-100', borderDash: 'border-purple-300' },
    { bg: 'bg-rose-100', border: 'border-rose-500', text: 'text-rose-700', ring: 'ring-rose-400', dot: 'bg-rose-500', lightBg: 'bg-rose-50', hoverBg: 'hover:bg-rose-100', borderDash: 'border-rose-300' },
    { bg: 'bg-cyan-100', border: 'border-cyan-500', text: 'text-cyan-700', ring: 'ring-cyan-400', dot: 'bg-cyan-500', lightBg: 'bg-cyan-50', hoverBg: 'hover:bg-cyan-100', borderDash: 'border-cyan-300' },
];

function getRecipientColor(index: number) {
    return RECIPIENT_COLORS[index % RECIPIENT_COLORS.length];
}

export const DocumentTagger: React.FC<DocumentTaggerProps> = ({
    file,
    recipients,
    tags: externalTags,
    onTagsChange,
}) => {
    // PDF state
    const [numPages, setNumPages] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [scale, setScale] = useState(1.0);
    const [containerDimensions, setContainerDimensions] = useState({ width: 0, height: 0 });
    const [pdfDimensions, setPdfDimensions] = useState({ width: 612, height: 792 });

    // Tags state
    const tags = externalTags as DraggableTag[];
    const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
    const [draggedTagId, setDraggedTagId] = useState<string | null>(null);
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

    // Active recipient for adding new tags
    const [activeRecipientEmail, setActiveRecipientEmail] = useState<string>(
        recipients[0]?.email || ''
    );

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

    const screenToPdf = useCallback(
        (screenX: number, screenY: number) => {
            const scaleX = pdfDimensions.width / containerDimensions.width;
            const scaleY = pdfDimensions.height / containerDimensions.height;
            return {
                x: screenX * scaleX,
                y: (containerDimensions.height - screenY) * scaleY,
            };
        },
        [containerDimensions, pdfDimensions]
    );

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

    const recipientIndex = (email: string) =>
        recipients.findIndex((r) => r.email === email);

    const getRecipientName = (email: string) =>
        recipients.find((r) => r.email === email)?.name || email;

    // Add a tag for the currently active recipient
    const addTag = (type: TagType) => {
        if (!activeRecipientEmail) return;
        const defaults = TAG_DEFAULTS[type];
        const recipientName = getRecipientName(activeRecipientEmail);
        const newTag: DraggableTag = {
            tagId: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            tagType: type,
            label:
                type === 'signature'
                    ? `${recipientName} - Signature`
                    : type === 'date'
                        ? `${recipientName} - Date`
                        : type === 'initial'
                            ? `${recipientName} - Initials`
                            : `${recipientName} - Text`,
            pageNumber: currentPage,
            xPosition: 100,
            yPosition: pdfDimensions.height - 150,
            width: defaults.width,
            height: defaults.height,
            required: true,
            placeholder: '',
            recipientEmail: activeRecipientEmail,
        };
        const updated = [...tags, newTag];
        onTagsChange(updated);
        setSelectedTagId(newTag.tagId);
        setEditingTag(newTag);
    };

    const updateTag = (tagId: string, updates: Partial<DraggableTag>) => {
        const updated = tags.map((t) => (t.tagId === tagId ? { ...t, ...updates } : t));
        onTagsChange(updated);
        if (editingTag?.tagId === tagId) {
            setEditingTag((prev) => (prev ? { ...prev, ...updates } : null));
        }
    };

    const deleteTag = (tagId: string) => {
        onTagsChange(tags.filter((t) => t.tagId !== tagId));
        if (selectedTagId === tagId) {
            setSelectedTagId(null);
            setEditingTag(null);
        }
    };

    // Drag handlers
    const handleMouseDown = (e: React.MouseEvent, tagId: string) => {
        e.preventDefault();
        e.stopPropagation();
        const rect = (e.target as HTMLElement).closest('.tag-container')?.getBoundingClientRect();
        if (!rect) return;
        setDragOffset({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        setDraggedTagId(tagId);
        setSelectedTagId(tagId);
        const tag = tags.find((t) => t.tagId === tagId);
        if (tag) setEditingTag(tag);
    };

    const handleMouseMove = useCallback(
        (e: React.MouseEvent) => {
            if (!draggedTagId) return;
            const container = e.currentTarget as HTMLElement;
            const rect = container.getBoundingClientRect();
            let newX = e.clientX - rect.left - dragOffset.x;
            let newY = e.clientY - rect.top - dragOffset.y;

            const tag = tags.find((t) => t.tagId === draggedTagId);
            if (!tag) return;

            const tagScreenWidth = (tag.width / pdfDimensions.width) * containerDimensions.width;
            const tagScreenHeight = (tag.height / pdfDimensions.height) * containerDimensions.height;

            newX = Math.max(0, Math.min(containerDimensions.width - tagScreenWidth, newX));
            newY = Math.max(0, Math.min(containerDimensions.height - tagScreenHeight, newY));

            const pdfCoords = screenToPdf(newX, newY + tagScreenHeight);
            updateTag(draggedTagId, { xPosition: pdfCoords.x, yPosition: pdfCoords.y });
        },
        [draggedTagId, dragOffset, tags, screenToPdf, containerDimensions, pdfDimensions]
    );

    const handleMouseUp = () => setDraggedTagId(null);

    const currentPageTags = tags.filter((t) => t.pageNumber === currentPage);

    const activeRecipientIdx = recipientIndex(activeRecipientEmail);
    const activeColor = getRecipientColor(activeRecipientIdx >= 0 ? activeRecipientIdx : 0);

    return (
        <div className="flex flex-col h-full bg-gray-100 rounded-lg overflow-hidden border">
            {/* Recipient selector bar */}
            <div className="bg-white border-b px-4 py-3">
                <div className="flex items-center gap-2 mb-2">
                    <User className="w-4 h-4 text-gray-500" />
                    <span className="text-sm font-medium text-gray-700">
                        Placing fields for:
                    </span>
                </div>
                <div className="flex flex-wrap gap-2">
                    {recipients.map((r, idx) => {
                        const color = getRecipientColor(idx);
                        const isActive = activeRecipientEmail === r.email;
                        const tagCount = tags.filter((t) => t.recipientEmail === r.email).length;
                        return (
                            <button
                                key={r.email}
                                onClick={() => setActiveRecipientEmail(r.email)}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all ${isActive
                                    ? `${color.bg} ${color.border} border-2 ${color.text} shadow-sm`
                                    : `bg-gray-100 border border-gray-300 text-gray-600 hover:bg-gray-200`
                                    }`}
                            >
                                <span className={`w-2.5 h-2.5 rounded-full ${color.dot}`} />
                                {r.name || r.email}
                                {tagCount > 0 && (
                                    <span className={`text-xs px-1.5 py-0.5 rounded-full ${isActive ? 'bg-white/60' : 'bg-gray-200'}`}>
                                        {tagCount}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="flex-1 flex min-h-0">
                {/* PDF Viewer */}
                <div className="flex-1 flex flex-col min-w-0">
                    {/* Toolbar */}
                    <div className="flex items-center justify-between px-4 py-2 bg-white border-b">
                        <div className="flex items-center gap-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage <= 1}
                            >
                                <ChevronLeft className="w-4 h-4" />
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
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button variant="ghost" size="sm" onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}>
                                <ZoomOut className="w-4 h-4" />
                            </Button>
                            <span className="text-sm text-gray-600 min-w-[50px] text-center">
                                {Math.round(scale * 100)}%
                            </span>
                            <Button variant="ghost" size="sm" onClick={() => setScale((s) => Math.min(2, s + 0.25))}>
                                <ZoomIn className="w-4 h-4" />
                            </Button>
                        </div>
                    </div>

                    {/* PDF canvas */}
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

                                {/* Tag overlays */}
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
                                            const rIdx = recipientIndex(tag.recipientEmail || '');
                                            const color = getRecipientColor(rIdx >= 0 ? rIdx : 0);
                                            const isSelected = selectedTagId === tag.tagId;

                                            return (
                                                <div
                                                    key={tag.tagId}
                                                    className={`tag-container absolute cursor-move select-none transition-shadow
                            ${color.bg} ${color.border} border-2 rounded-lg flex items-center gap-1 px-2
                            ${isSelected ? `ring-2 ${color.ring} shadow-lg` : 'hover:shadow-md'}
                            ${draggedTagId === tag.tagId ? 'opacity-80 z-50' : ''}`}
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
                                                    <GripVertical className={`w-3 h-3 ${color.text} flex-shrink-0`} />
                                                    <span className={`${color.text} flex-shrink-0`}>
                                                        {TAG_ICONS[tag.tagType]}
                                                    </span>
                                                    <span className={`text-xs ${color.text} truncate`}>
                                                        {tag.label}
                                                        {tag.required && <span className="text-red-500 ml-0.5">*</span>}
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
                <div className="w-72 bg-white border-l overflow-y-auto flex-shrink-0">
                    <div className="p-4 space-y-5">
                        {/* Add tags for active recipient */}
                        <div>
                            <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                                <span className={`w-2.5 h-2.5 rounded-full ${activeColor.dot}`} />
                                Add field for {getRecipientName(activeRecipientEmail)}
                            </h3>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    onClick={() => addTag('signature')}
                                    className={`flex items-center gap-2 p-2.5 rounded-lg border-2 border-dashed ${activeColor.borderDash} ${activeColor.lightBg} ${activeColor.hoverBg} transition-colors`}
                                >
                                    <Pen className={`w-4 h-4 ${activeColor.text}`} />
                                    <span className={`text-sm ${activeColor.text}`}>Signature</span>
                                </button>
                                <button
                                    onClick={() => addTag('text')}
                                    className={`flex items-center gap-2 p-2.5 rounded-lg border-2 border-dashed ${activeColor.borderDash} ${activeColor.lightBg} ${activeColor.hoverBg} transition-colors`}
                                >
                                    <Type className={`w-4 h-4 ${activeColor.text}`} />
                                    <span className={`text-sm ${activeColor.text}`}>Text</span>
                                </button>
                                <button
                                    onClick={() => addTag('date')}
                                    className={`flex items-center gap-2 p-2.5 rounded-lg border-2 border-dashed ${activeColor.borderDash} ${activeColor.lightBg} ${activeColor.hoverBg} transition-colors`}
                                >
                                    <Calendar className={`w-4 h-4 ${activeColor.text}`} />
                                    <span className={`text-sm ${activeColor.text}`}>Date</span>
                                </button>
                                <button
                                    onClick={() => addTag('initial')}
                                    className={`flex items-center gap-2 p-2.5 rounded-lg border-2 border-dashed ${activeColor.borderDash} ${activeColor.lightBg} ${activeColor.hoverBg} transition-colors`}
                                >
                                    <Edit3 className={`w-4 h-4 ${activeColor.text}`} />
                                    <span className={`text-sm ${activeColor.text}`}>Initial</span>
                                </button>
                            </div>
                        </div>

                        {/* All tags grouped by recipient */}
                        <div>
                            <h3 className="text-sm font-semibold text-gray-700 mb-2">
                                All fields ({tags.length})
                            </h3>

                            {tags.length === 0 ? (
                                <p className="text-sm text-gray-500 text-center py-4">
                                    Select a recipient above, then add signature and text fields on the document.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {recipients.map((r, idx) => {
                                        const recipientTags = tags.filter((t) => t.recipientEmail === r.email);
                                        if (recipientTags.length === 0) return null;
                                        const color = getRecipientColor(idx);
                                        return (
                                            <div key={r.email}>
                                                <div className="flex items-center gap-2 mb-1.5">
                                                    <span className={`w-2 h-2 rounded-full ${color.dot}`} />
                                                    <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                                                        {r.name || r.email}
                                                    </span>
                                                </div>
                                                <div className="space-y-1">
                                                    {recipientTags.map((tag) => {
                                                        const isSelected = selectedTagId === tag.tagId;
                                                        return (
                                                            <div
                                                                key={tag.tagId}
                                                                onClick={() => {
                                                                    setSelectedTagId(tag.tagId);
                                                                    setEditingTag(tag);
                                                                    if (tag.pageNumber !== currentPage) setCurrentPage(tag.pageNumber);
                                                                }}
                                                                className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${isSelected
                                                                    ? `${color.bg} ${color.border} border`
                                                                    : 'bg-gray-50 hover:bg-gray-100 border border-gray-200'
                                                                    }`}
                                                            >
                                                                <div className="flex items-center gap-2 min-w-0">
                                                                    <span className={color.text}>{TAG_ICONS[tag.tagType]}</span>
                                                                    <div className="min-w-0">
                                                                        <p className="text-xs font-medium text-gray-900 truncate">{tag.label}</p>
                                                                        <p className="text-[10px] text-gray-500">
                                                                            Page {tag.pageNumber} · {tag.tagType}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        deleteTag(tag.tagId);
                                                                    }}
                                                                    className="p-1 hover:bg-red-100 rounded text-red-400 hover:text-red-600 flex-shrink-0"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Tag Editor */}
                        {editingTag && (
                            <div className="border-t pt-4">
                                <h3 className="text-sm font-semibold text-gray-700 mb-3">Edit Field</h3>
                                <div className="space-y-3">
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">Label</label>
                                        <input
                                            type="text"
                                            value={editingTag.label}
                                            onChange={(e) => updateTag(editingTag.tagId, { label: e.target.value })}
                                            className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">Placeholder</label>
                                        <input
                                            type="text"
                                            value={editingTag.placeholder || ''}
                                            onChange={(e) => updateTag(editingTag.tagId, { placeholder: e.target.value })}
                                            placeholder="Optional hint text"
                                            className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-gray-600 mb-1">Assigned to</label>
                                        <select
                                            value={editingTag.recipientEmail || ''}
                                            onChange={(e) => updateTag(editingTag.tagId, { recipientEmail: e.target.value })}
                                            className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                        >
                                            {recipients.map((r) => (
                                                <option key={r.email} value={r.email}>
                                                    {r.name || r.email}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-600 mb-1">Width</label>
                                            <input
                                                type="number"
                                                value={editingTag.width}
                                                onChange={(e) => updateTag(editingTag.tagId, { width: parseInt(e.target.value) || 100 })}
                                                className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-gray-600 mb-1">Height</label>
                                            <input
                                                type="number"
                                                value={editingTag.height}
                                                onChange={(e) => updateTag(editingTag.tagId, { height: parseInt(e.target.value) || 30 })}
                                                className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                                            />
                                        </div>
                                    </div>
                                    <label className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={editingTag.required}
                                            onChange={(e) => updateTag(editingTag.tagId, { required: e.target.checked })}
                                            className="w-4 h-4 text-blue-600 border-gray-300 rounded"
                                        />
                                        <span className="text-sm text-gray-700">Required field</span>
                                    </label>
                                </div>
                            </div>
                        )}

                        {/* Tips */}
                        <div className="bg-gray-50 rounded-lg p-3">
                            <h4 className="text-xs font-medium text-gray-700 mb-1.5">💡 Tips</h4>
                            <ul className="text-[11px] text-gray-600 space-y-1">
                                <li>• Select a recipient, then add fields for them</li>
                                <li>• Drag fields on the PDF to reposition</li>
                                <li>• Each color represents a different signer</li>
                                <li>• Click a field to edit its properties</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DocumentTagger;
