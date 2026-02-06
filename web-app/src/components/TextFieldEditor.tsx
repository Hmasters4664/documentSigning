import React, { useState } from 'react';
import { Plus, Trash2, Type, Bold, Italic, ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { TextField } from '../services/documentSigningService';
import { Button } from './Button';

interface TextFieldEditorProps {
  textFields: TextField[];
  onChange: (fields: TextField[]) => void;
  currentPage: number;
}

const FONT_OPTIONS = [
  { value: 'Helvetica', label: 'Helvetica' },
  { value: 'Times-Roman', label: 'Times Roman' },
  { value: 'Courier', label: 'Courier' },
];

const COLOR_OPTIONS = [
  { value: 'black', label: 'Black', color: '#000000' },
  { value: 'blue', label: 'Blue', color: '#0066CC' },
  { value: 'red', label: 'Red', color: '#CC0000' },
  { value: 'green', label: 'Green', color: '#006600' },
];

const generateId = () => Math.random().toString(36).substring(2, 9);

export const TextFieldEditor: React.FC<TextFieldEditorProps> = ({
  textFields,
  onChange,
  currentPage,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const addTextField = () => {
    const newField: TextField = {
      id: generateId(),
      text: '',
      pageNumber: currentPage,
      xPosition: 100,
      yPosition: 500,
      fontSize: 12,
      fontName: 'Helvetica',
      fontColor: 'black',
      bold: false,
      italic: false,
    };
    onChange([...textFields, newField]);
    setExpandedId(newField.id!);
  };

  const updateField = (id: string, updates: Partial<TextField>) => {
    onChange(
      textFields.map((field) =>
        field.id === id ? { ...field, ...updates } : field
      )
    );
  };

  const removeField = (id: string) => {
    onChange(textFields.filter((field) => field.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-gray-900 flex items-center gap-2">
          <Type className="w-4 h-4 text-primary-600" />
          Text Fields ({textFields.length})
        </h4>
        <Button
          variant="outline"
          size="sm"
          onClick={addTextField}
          icon={<Plus className="w-4 h-4" />}
        >
          Add
        </Button>
      </div>

      {textFields.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-4 bg-gray-50 rounded-lg">
          No text fields added. Click "Add" to insert text on the document.
        </p>
      ) : (
        <div className="space-y-2">
          {textFields.map((field, index) => (
            <div
              key={field.id}
              className="border rounded-lg bg-white overflow-hidden"
            >
              {/* Header */}
              <div
                className="flex items-center gap-2 px-3 py-2 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                onClick={() => toggleExpand(field.id!)}
              >
                <GripVertical className="w-4 h-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-700 flex-1 truncate">
                  {field.text || `Text Field ${index + 1}`}
                </span>
                <span className="text-xs text-gray-500">Page {field.pageNumber}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    removeField(field.id!);
                  }}
                  className="p-1 hover:bg-red-100 rounded text-red-500 hover:text-red-700 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                {expandedId === field.id ? (
                  <ChevronUp className="w-4 h-4 text-gray-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-gray-400" />
                )}
              </div>

              {/* Expanded Content */}
              {expandedId === field.id && (
                <div className="p-3 space-y-3 border-t">
                  {/* Text Input */}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Text Content
                    </label>
                    <input
                      type="text"
                      value={field.text}
                      onChange={(e) => updateField(field.id!, { text: e.target.value })}
                      placeholder="Enter text..."
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    />
                  </div>

                  {/* Position Row */}
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Page
                      </label>
                      <input
                        type="number"
                        value={field.pageNumber}
                        onChange={(e) =>
                          updateField(field.id!, { pageNumber: parseInt(e.target.value) || 1 })
                        }
                        min="1"
                        className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        X Position
                      </label>
                      <input
                        type="number"
                        value={field.xPosition}
                        onChange={(e) =>
                          updateField(field.id!, { xPosition: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Y Position
                      </label>
                      <input
                        type="number"
                        value={field.yPosition}
                        onChange={(e) =>
                          updateField(field.id!, { yPosition: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"
                      />
                    </div>
                  </div>

                  {/* Font Settings */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Font
                      </label>
                      <select
                        value={field.fontName || 'Helvetica'}
                        onChange={(e) => updateField(field.id!, { fontName: e.target.value })}
                        className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"
                      >
                        {FONT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Size
                      </label>
                      <input
                        type="number"
                        value={field.fontSize || 12}
                        onChange={(e) =>
                          updateField(field.id!, { fontSize: parseInt(e.target.value) || 12 })
                        }
                        min="6"
                        max="72"
                        className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"
                      />
                    </div>
                  </div>

                  {/* Color and Style */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Color
                      </label>
                      <div className="flex gap-1">
                        {COLOR_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            onClick={() => updateField(field.id!, { fontColor: opt.value })}
                            className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                              field.fontColor === opt.value
                                ? 'border-primary-500 scale-110'
                                : 'border-gray-300'
                            }`}
                            style={{ backgroundColor: opt.color }}
                            title={opt.label}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => updateField(field.id!, { bold: !field.bold })}
                        className={`p-2 rounded border transition-colors ${
                          field.bold
                            ? 'bg-primary-100 border-primary-500 text-primary-700'
                            : 'border-gray-300 text-gray-600 hover:bg-gray-100'
                        }`}
                        title="Bold"
                      >
                        <Bold className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => updateField(field.id!, { italic: !field.italic })}
                        className={`p-2 rounded border transition-colors ${
                          field.italic
                            ? 'bg-primary-100 border-primary-500 text-primary-700'
                            : 'border-gray-300 text-gray-600 hover:bg-gray-100'
                        }`}
                        title="Italic"
                      >
                        <Italic className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Preview */}
                  <div className="bg-gray-50 rounded p-3 border">
                    <p className="text-xs text-gray-500 mb-1">Preview:</p>
                    <p
                      style={{
                        fontFamily: field.fontName || 'Helvetica',
                        fontSize: `${field.fontSize || 12}px`,
                        color: COLOR_OPTIONS.find((c) => c.value === field.fontColor)?.color || '#000',
                        fontWeight: field.bold ? 'bold' : 'normal',
                        fontStyle: field.italic ? 'italic' : 'normal',
                      }}
                      className="truncate"
                    >
                      {field.text || 'Sample Text'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
