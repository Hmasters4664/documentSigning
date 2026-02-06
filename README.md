# PDF Document Signing API

A Python FastAPI application that applies digital signatures to PDF documents.

## Features

- Apply digital signatures to PDF documents via REST API
- Support for text-based signatures (using signer's name in stylized font)
- Support for image-based signatures (upload your own signature image)
- Configurable signature placement (page, x/y coordinates, size)
- Automatic timestamp on signatures
- **Cryptographic sealing with self-signed certificates** to prevent tampering
- Download signed PDF or save to server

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
│   └── certificate_service.py # Certificate generation
├── certificates/              # Auto-generated certificates
├── signed_documents/          # Output directory for saved PDFs
├── requirements.txt
└── README.md
```

## Digital Signature Verification

After signing with `/sign-and-seal`, the PDF will contain a cryptographic signature that:
- Can be verified in Adobe Acrobat Reader (shows signature panel)
- Detects any modifications made after signing
- Contains signer information, timestamp, and reason

**Note:** Since this uses a self-signed certificate, PDF readers will show the signature as "not verified" until you add the certificate to your trusted certificates.

## License

MIT License
