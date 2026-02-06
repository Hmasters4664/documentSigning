import React, { useRef, useState, useEffect } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { Button } from './Button';
import { Eraser, Check, X, Pen, Type } from 'lucide-react';

interface SignaturePadProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (signatureDataUrl: string) => void;
  signerName: string;
}

type SignatureMode = 'draw' | 'type';

// Signature font styles
const SIGNATURE_FONTS = [
  { name: 'Elegant', fontFamily: 'cursive', style: 'italic' },
  { name: 'Classic', fontFamily: 'Georgia, serif', style: 'italic' },
  { name: 'Modern', fontFamily: 'Brush Script MT, cursive', style: 'normal' },
  { name: 'Simple', fontFamily: 'Times New Roman, serif', style: 'italic' },
  { name: 'Bold', fontFamily: 'Palatino, serif', style: 'italic' },
];

export const SignaturePad: React.FC<SignaturePadProps> = ({
  isOpen,
  onClose,
  onSave,
  signerName,
}) => {
  const signatureRef = useRef<SignatureCanvas>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isEmpty, setIsEmpty] = useState(true);
  const [mode, setMode] = useState<SignatureMode>('draw');
  const [selectedFont, setSelectedFont] = useState(0);
  const [typedName, setTypedName] = useState(signerName);

  // Update typed name when signer name changes
  useEffect(() => {
    setTypedName(signerName);
  }, [signerName]);

  // Generate font signature on canvas
  useEffect(() => {
    if (mode === 'type' && canvasRef.current && typedName.trim()) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Clear canvas
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Configure text
        const font = SIGNATURE_FONTS[selectedFont];
        ctx.fillStyle = '#1f2937';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Calculate font size to fit
        let fontSize = 48;
        ctx.font = `${font.style} ${fontSize}px ${font.fontFamily}`;
        
        // Reduce font size if text is too wide
        while (ctx.measureText(typedName).width > canvas.width - 40 && fontSize > 20) {
          fontSize -= 2;
          ctx.font = `${font.style} ${fontSize}px ${font.fontFamily}`;
        }

        // Draw text
        ctx.fillText(typedName, canvas.width / 2, canvas.height / 2);

        // Draw underline
        const textWidth = ctx.measureText(typedName).width;
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo((canvas.width - textWidth) / 2 - 10, canvas.height / 2 + fontSize / 2 + 5);
        ctx.lineTo((canvas.width + textWidth) / 2 + 10, canvas.height / 2 + fontSize / 2 + 5);
        ctx.stroke();
      }
    }
  }, [mode, typedName, selectedFont]);

  const handleClear = () => {
    if (mode === 'draw') {
      signatureRef.current?.clear();
      setIsEmpty(true);
    } else {
      setTypedName('');
    }
  };

  const handleSave = () => {
    if (mode === 'draw') {
      if (signatureRef.current && !signatureRef.current.isEmpty()) {
        const dataUrl = signatureRef.current.toDataURL('image/png');
        onSave(dataUrl);
        onClose();
      }
    } else {
      if (canvasRef.current && typedName.trim()) {
        const dataUrl = canvasRef.current.toDataURL('image/png');
        onSave(dataUrl);
        onClose();
      }
    }
  };

  const handleEnd = () => {
    setIsEmpty(signatureRef.current?.isEmpty() ?? true);
  };

  const canSave = mode === 'draw' ? !isEmpty : typedName.trim().length > 0;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div>
            <h3 className="text-xl font-semibold text-gray-900">
              Create Your Signature
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              Signing as: <span className="font-medium">{signerName}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b">
          <button
            onClick={() => setMode('draw')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 font-medium transition-colors ${
              mode === 'draw'
                ? 'text-primary-600 border-b-2 border-primary-600 bg-primary-50'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Pen className="w-4 h-4" />
            Draw Signature
          </button>
          <button
            onClick={() => setMode('type')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 font-medium transition-colors ${
              mode === 'type'
                ? 'text-primary-600 border-b-2 border-primary-600 bg-primary-50'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Type className="w-4 h-4" />
            Type Signature
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {mode === 'draw' ? (
            <>
              {/* Draw Signature Canvas */}
              <div className="border-2 border-dashed border-gray-300 rounded-xl overflow-hidden bg-white">
                <SignatureCanvas
                  ref={signatureRef}
                  canvasProps={{
                    className: 'w-full h-48 cursor-crosshair',
                    style: { width: '100%', height: '200px' },
                  }}
                  penColor="#1f2937"
                  minWidth={1.5}
                  maxWidth={3}
                  onEnd={handleEnd}
                />
              </div>
              <p className="text-center text-sm text-gray-500 mt-3">
                Sign using your mouse or touchpad
              </p>
            </>
          ) : (
            <>
              {/* Type Signature */}
              <div className="space-y-4">
                {/* Name Input */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={typedName}
                    onChange={(e) => setTypedName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  />
                </div>

                {/* Font Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select Signature Style
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {SIGNATURE_FONTS.map((font, index) => (
                      <button
                        key={font.name}
                        onClick={() => setSelectedFont(index)}
                        className={`p-3 rounded-lg border-2 transition-all ${
                          selectedFont === index
                            ? 'border-primary-500 bg-primary-50'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <span
                          className="text-lg text-gray-800 block truncate"
                          style={{
                            fontFamily: font.fontFamily,
                            fontStyle: font.style,
                          }}
                        >
                          {typedName || 'Abc'}
                        </span>
                        <span className="text-xs text-gray-500 mt-1 block">
                          {font.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Preview Canvas */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Preview
                  </label>
                  <div className="border-2 border-dashed border-gray-300 rounded-xl overflow-hidden bg-white">
                    <canvas
                      ref={canvasRef}
                      width={600}
                      height={150}
                      className="w-full"
                      style={{ height: '150px' }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 bg-gray-50 border-t">
          <Button
            variant="ghost"
            onClick={handleClear}
            icon={<Eraser className="w-4 h-4" />}
          >
            Clear
          </Button>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSave}
              disabled={!canSave}
              icon={<Check className="w-4 h-4" />}
            >
              Use Signature
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
