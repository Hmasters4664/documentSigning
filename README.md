# PDF Document Signing API

A Python FastAPI application that applies digital signatures to PDF documents with support for user accounts and document signing workflows.

## Features

### Document Signing
- Apply digital signatures to PDF documents via REST API
- Support for text-based signatures (using signer's name in stylized font)
- Support for image-based signatures (upload your own signature image)
- Configurable signature placement (page, x/y coordinates, size)
- Automatic timestamp on signatures
- **Cryptographic sealing with self-signed certificates** to prevent tampering
- Download signed PDF or save to server

### User Accounts & Workflows (NEW!)
- **User Registration & Authentication** - Create accounts and login with JWT tokens
- **Document Management** - Upload, save, and manage documents
- **Signing Workflows** - Create workflows to send documents for signature
- **Email Notifications** - Recipients receive email with signing link
- **Signature Tracking** - Track when documents are viewed and signed
- **Completion Alerts** - Get notified when all signatures are collected

## Installation

1. Create a virtual environment:
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

## Running the Application

Start the server:
```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at `http://localhost:8000`

## API Documentation

Once the server is running, visit:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## API Endpoints

### GET /
Health check endpoint.

### POST /sign
Sign a PDF document and return the signed PDF as a download (visual signature only).

### POST /sign-and-save
Sign a PDF document and save it to the server (visual signature only).

### POST /sign-and-seal ⭐ NEW
Sign a PDF document with a visible signature AND seal it with a digital certificate.
This creates a tamper-evident document that PDF readers can verify.

**Form Parameters:**
- `pdf_file` (file, required): The PDF document to sign
- `signer_name` (string, required): Name of the person signing
- `page_number` (integer, default: 1): Page number for signature placement (1-indexed)
- `x_position` (float, default: 100): X coordinate for signature
- `y_position` (float, default: 100): Y coordinate for signature
- `width` (float, default: 200): Width of signature area
- `height` (float, default: 50): Height of signature area
- `signature_image` (file, optional): Image file to use as signature
- `reason` (string, default: "Document digitally signed"): Reason for signing
- `location` (string, default: "Unknown"): Location of signing

### POST /sign-seal-and-save ⭐ NEW
Sign, seal, and save the document to the server.

### POST /generate-certificate
Generate a new self-signed certificate for document signing.

## Example API Requests

### Sign and Seal (with curl)
```bash
curl -X POST "http://localhost:8000/sign-and-seal" \
  -F "pdf_file=@document.pdf" \
  -F "signer_name=John Doe" \
  -F "page_number=1" \
  -F "x_position=350" \
  -F "y_position=100" \
  -F "reason=Contract Agreement" \
  -F "location=New York, USA" \
  --output sealed_document.pdf
```

### Sign and Seal with Image Signature
```bash
curl -X POST "http://localhost:8000/sign-and-seal" \
  -F "pdf_file=@document.pdf" \
  -F "signer_name=John Doe" \
  -F "signature_image=@signature.png" \
  -F "page_number=1" \
  -F "x_position=350" \
  -F "y_position=100" \
  -F "reason=Approved" \
  --output sealed_document.pdf
```

### Sign, Seal, and Save
```bash
curl -X POST "http://localhost:8000/sign-seal-and-save" \
  -F "pdf_file=@document.pdf" \
  -F "signer_name=John Doe" \
  -F "page_number=1" \
  -F "x_position=350" \
  -F "y_position=100"
```

**Response:**
```json
{
  "success": true,
  "message": "Document signed and sealed successfully by John Doe",
  "signed_filename": "sealed_20260205_120000.pdf",
  "is_sealed": true,
  "certificate_info": {
    "issuer": "Document Signing Service",
    "subject": "Document Signing - John Doe",
    "reason": "Document digitally signed",
    "location": "Unknown"
  }
}
```

## Postman Setup

1. Create a new POST request
2. Set URL to `http://localhost:8000/sign-and-seal`
3. Go to **Body** tab → Select **form-data**
4. Add fields:
   - `pdf_file` (Type: File) - Upload your PDF
   - `signer_name` (Type: Text) - e.g., "John Doe"
   - `page_number` (Type: Text) - e.g., "1"
   - `x_position` (Type: Text) - e.g., "350"
   - `y_position` (Type: Text) - e.g., "100"
   - `reason` (Type: Text) - e.g., "Contract Agreement"
   - `location` (Type: Text) - e.g., "New York"
   - `signature_image` (Type: File, optional) - Upload signature image
5. Click **Send**
6. Save the response as a PDF file

## Signature Placement

- Coordinates are in PDF points (1 point = 1/72 inch)
- Origin (0, 0) is at the bottom-left corner of the page
- Standard US Letter page is 612 x 792 points
- Standard A4 page is 595 x 842 points

## Project Structure

```
documentSigning/
├── app/
│   ├── __init__.py
│   ├── main.py                # FastAPI application
│   ├── models.py              # Pydantic models
│   ├── signature_service.py   # Signature logic
│   ├── certificate_service.py # Certificate generation
│   ├── tagging_service.py     # Document tagging
│   ├── database.py            # Database configuration
│   ├── db_models.py           # SQLAlchemy database models
│   ├── auth_service.py        # Authentication service
│   ├── workflow_service.py    # Workflow management
│   └── email_service.py       # Email notifications
├── certificates/              # Auto-generated certificates
├── documents/                 # Uploaded documents
├── signed_documents/          # Output directory for saved PDFs
├── web-app/                   # React frontend
├── mobile-app/                # React Native mobile app
├── requirements.txt
└── README.md
```

## New API Endpoints

### Authentication

- `POST /auth/register` - Register a new user account
- `POST /auth/login` - Login and get access token
- `POST /auth/refresh` - Refresh access token
- `GET /auth/me` - Get current user info
- `PUT /auth/me` - Update user info
- `POST /auth/change-password` - Change password

### Document Management

- `POST /documents` - Upload a new document
- `GET /documents` - List all documents
- `GET /documents/{id}` - Get document details
- `GET /documents/{id}/download` - Download document
- `PUT /documents/{id}/tags` - Update document tags
- `DELETE /documents/{id}` - Delete document

### Workflow Management

- `POST /workflows` - Create a new signing workflow
- `GET /workflows` - List all workflows
- `GET /workflows/{id}` - Get workflow details
- `PUT /workflows/{id}` - Update workflow
- `POST /workflows/{id}/send` - Send workflow for signing
- `POST /workflows/{id}/cancel` - Cancel workflow
- `DELETE /workflows/{id}` - Delete workflow
- `GET /workflows/{id}/download` - Download signed document
- `POST /workflows/{id}/recipients` - Add recipient
- `DELETE /workflows/{id}/recipients/{recipient_id}` - Remove recipient

### Public Signing (for recipients)

- `GET /signing/{token}` - Get signing context
- `GET /signing/{token}/document` - Get document for signing
- `POST /signing/{token}/complete` - Complete signing

## Workflow Process

1. **User uploads a document** or selects from saved documents
2. **User creates a workflow** with document, recipients, and message
3. **User sends the workflow** - emails are sent to all recipients
4. **Recipients click the link** in the email to view the document
5. **Recipients sign the document** using the web interface
6. **Sender receives notification** when document is signed
7. **Document is marked complete** when all recipients have signed

## Environment Variables

```bash
# Database
DATABASE_URL=sqlite:///./document_signing.db

# Authentication
SECRET_KEY=your-secret-key-change-in-production

# Email (optional - logs emails in dev mode if not set)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
SMTP_FROM_EMAIL=noreply@yourdomain.com
SMTP_FROM_NAME=Document Signing Service
SMTP_USE_TLS=true

# Base URL for email links
BASE_URL=http://localhost:5173
```

## Digital Signature Verification

After signing with `/sign-and-seal`, the PDF will contain a cryptographic signature that:
- Can be verified in Adobe Acrobat Reader (shows signature panel)
- Detects any modifications made after signing
- Contains signer information, timestamp, and reason

**Note:** Since this uses a self-signed certificate, PDF readers will show the signature as "not verified" until you add the certificate to your trusted certificates.

## License

MIT License
