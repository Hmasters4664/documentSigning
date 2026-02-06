# React Document Signing Web App

A modern React web application for signing PDF documents using the Document Signing API.

## Features

- 📄 Drag & drop PDF upload
- 👁️ PDF preview with zoom and page navigation
- 👆 Visual signature placement - drag to position
- ✍️ Draw signature with mouse/trackpad
- 📝 Type-based signature option
- 🔐 Digital certificate sealing for tamper protection
- 💾 Download signed PDFs

## Prerequisites

- Node.js 18+
- The Document Signing API server running on port 8000

## Installation

1. Navigate to the web app directory:
```bash
cd web-app
```

2. Install dependencies:
```bash
npm install
```

## Running the Application

1. **Make sure the API server is running first:**
```bash
cd ..
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

2. **Start the development server:**
```bash
npm run dev
```

3. **Open your browser:**
Navigate to http://localhost:3000

## Building for Production

```bash
npm run build
```

The built files will be in the `dist` directory.

## Usage

1. **Upload Document**: Drag & drop a PDF or click to browse

2. **Position Signature**: Drag the signature box on the PDF preview

3. **Create Signature**:
   - Click "Draw Signature" to draw with your mouse
   - Or just enter your name for a text signature

4. **Fill Details**:
   - Enter your name (required)
   - Optionally set page number, location, and reason
   - Enable "Digital Certificate" for tamper protection

5. **Sign**: Click "Sign & Seal" to process the document

6. **Download**: Save the signed PDF to your computer

## Project Structure

```
web-app/
├── src/
│   ├── components/
│   │   ├── Button.tsx           # Reusable button
│   │   ├── FileUpload.tsx       # Drag & drop upload
│   │   ├── PDFViewer.tsx        # PDF display with controls
│   │   ├── SignaturePad.tsx     # Signature drawing modal
│   │   └── SignaturePlacement.tsx # Draggable signature box
│   ├── config/
│   │   └── api.ts               # API configuration
│   ├── pages/
│   │   ├── HomePage.tsx         # Document selection
│   │   └── SigningPage.tsx      # Signing interface
│   ├── services/
│   │   └── documentSigningService.ts # API integration
│   ├── App.tsx                  # Main app component
│   ├── main.tsx                 # Entry point
│   └── index.css                # Global styles
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

## Configuration

To change the API server URL, edit `src/config/api.ts` or set the environment variable:

```bash
VITE_API_URL=http://your-server:8000 npm run dev
```

## Tech Stack

- **React 18** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **react-pdf** - PDF rendering
- **react-signature-canvas** - Signature drawing
- **react-dropzone** - File upload
- **Lucide React** - Icons
- **Axios** - HTTP client
