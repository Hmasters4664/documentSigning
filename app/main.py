import io
import json
from typing import Optional, List
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.responses import StreamingResponse, JSONResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from app.models import (
    SignatureResponse, SealedDocumentResponse, TextField, 
    DocumentAnnotationResponse, DocumentTag, TaggedDocumentResponse,
    DetectTagsResponse, DetectedTag
)
from app.signature_service import SignatureService
from app.certificate_service import CertificateService
from app.tagging_service import TaggingService

app = FastAPI(
    title="PDF Document Signing API",
    description="API for applying digital signatures and text fields to PDF documents",
    version="1.1.0"
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins (adjust for production)
    allow_credentials=True,
    allow_methods=["*"],  # Allow all methods
    allow_headers=["*"],  # Allow all headers
)

signature_service = SignatureService()
certificate_service = CertificateService()
tagging_service = TaggingService()

# Certificate passphrase (in production, use environment variables)
CERT_PASSPHRASE = "documentSigningPass123"


@app.get("/")
async def root():
    """Health check endpoint"""
    return {"message": "PDF Document Signing API is running", "version": "1.0.0"}


@app.post("/sign", response_class=StreamingResponse)
async def sign_document(
    pdf_file: UploadFile = File(..., description="The PDF file to sign"),
    signer_name: str = Form(..., description="Name of the signer"),
    page_number: int = Form(1, description="Page number where signature should be placed (1-indexed)"),
    x_position: float = Form(100, description="X coordinate for signature placement"),
    y_position: float = Form(100, description="Y coordinate for signature placement"),
    width: float = Form(200, description="Width of the signature area"),
    height: float = Form(50, description="Height of the signature area"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image file")
):
    """
    Sign a PDF document with a digital signature.
    
    - **pdf_file**: The PDF document to sign (required)
    - **signer_name**: Name of the person signing the document (required)
    - **page_number**: Page number where the signature should be placed (1-indexed, default: 1)
    - **x_position**: X coordinate for signature placement (default: 100)
    - **y_position**: Y coordinate for signature placement (default: 100)
    - **width**: Width of the signature area (default: 200)
    - **height**: Height of the signature area (default: 50)
    - **signature_image**: Optional image file to use as signature (PNG, JPG, etc.)
    
    Returns the signed PDF document as a downloadable file.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Read signature image if provided
        signature_image_data = None
        if signature_image and signature_image.filename:
            signature_image_data = await signature_image.read()
        
        # Apply the signature
        signed_pdf_data, output_filename = signature_service.apply_signature_to_pdf(
            pdf_data=pdf_content,
            signer_name=signer_name,
            page_number=page_number,
            x_position=x_position,
            y_position=y_position,
            width=width,
            height=height,
            signature_image=signature_image_data
        )
        
        # Return the signed PDF as a streaming response
        return StreamingResponse(
            io.BytesIO(signed_pdf_data),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename={output_filename}"
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error signing document: {str(e)}")


@app.post("/sign-and-save", response_model=SignatureResponse)
async def sign_and_save_document(
    pdf_file: UploadFile = File(..., description="The PDF file to sign"),
    signer_name: str = Form(..., description="Name of the signer"),
    page_number: int = Form(1, description="Page number where signature should be placed (1-indexed)"),
    x_position: float = Form(100, description="X coordinate for signature placement"),
    y_position: float = Form(100, description="Y coordinate for signature placement"),
    width: float = Form(200, description="Width of the signature area"),
    height: float = Form(50, description="Height of the signature area"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image file")
):
    """
    Sign a PDF document and save it to the server.
    
    Returns information about the signed document including the filename.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Read signature image if provided
        signature_image_data = None
        if signature_image and signature_image.filename:
            signature_image_data = await signature_image.read()
        
        # Apply the signature
        signed_pdf_data, output_filename = signature_service.apply_signature_to_pdf(
            pdf_data=pdf_content,
            signer_name=signer_name,
            page_number=page_number,
            x_position=x_position,
            y_position=y_position,
            width=width,
            height=height,
            signature_image=signature_image_data
        )
        
        # Save the signed PDF
        saved_path = signature_service.save_signed_pdf(signed_pdf_data, output_filename)
        
        return SignatureResponse(
            success=True,
            message=f"Document signed successfully by {signer_name}",
            signed_filename=output_filename
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error signing document: {str(e)}")


@app.post("/sign-and-seal", response_class=StreamingResponse)
async def sign_and_seal_document(
    pdf_file: UploadFile = File(..., description="The PDF file to sign and seal"),
    signer_name: str = Form(..., description="Name of the signer"),
    page_number: int = Form(1, description="Page number where signature should be placed (1-indexed)"),
    x_position: float = Form(100, description="X coordinate for signature placement"),
    y_position: float = Form(100, description="Y coordinate for signature placement"),
    width: float = Form(200, description="Width of the signature area"),
    height: float = Form(50, description="Height of the signature area"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image file"),
    reason: str = Form("Document digitally signed", description="Reason for signing"),
    location: str = Form("Unknown", description="Location of signing")
):
    """
    Sign a PDF document with a visible signature AND seal it with a digital certificate.
    
    This endpoint:
    1. Places a visible signature (text or image) at the specified location
    2. Applies a cryptographic digital signature to prevent tampering
    3. Returns the sealed PDF that can be verified by PDF readers
    
    - **pdf_file**: The PDF document to sign (required)
    - **signer_name**: Name of the person signing the document (required)
    - **page_number**: Page number where the signature should be placed (1-indexed, default: 1)
    - **x_position**: X coordinate for signature placement (default: 100)
    - **y_position**: Y coordinate for signature placement (default: 100)
    - **width**: Width of the signature area (default: 200)
    - **height**: Height of the signature area (default: 50)
    - **signature_image**: Optional image file to use as signature (PNG, JPG, etc.)
    - **reason**: Reason for signing the document
    - **location**: Location where the document is being signed
    
    Returns the sealed PDF document as a downloadable file.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Ensure certificate exists
        _, _, p12_path = certificate_service.get_or_create_certificate(
            common_name=f"Document Signing - {signer_name}",
            organization="Document Signing Service",
            passphrase=CERT_PASSPHRASE
        )
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Read signature image if provided
        signature_image_data = None
        if signature_image and signature_image.filename:
            signature_image_data = await signature_image.read()
        
        # Apply the signature and seal
        sealed_pdf_data, output_filename = signature_service.apply_signature_and_seal(
            pdf_data=pdf_content,
            signer_name=signer_name,
            page_number=page_number,
            x_position=x_position,
            y_position=y_position,
            p12_path=p12_path,
            passphrase=CERT_PASSPHRASE,
            width=width,
            height=height,
            signature_image=signature_image_data,
            reason=reason,
            location=location
        )
        
        # Return the sealed PDF as a streaming response
        return StreamingResponse(
            io.BytesIO(sealed_pdf_data),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename={output_filename}"
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error signing and sealing document: {str(e)}")


@app.post("/sign-seal-and-save", response_model=SealedDocumentResponse)
async def sign_seal_and_save_document(
    pdf_file: UploadFile = File(..., description="The PDF file to sign and seal"),
    signer_name: str = Form(..., description="Name of the signer"),
    page_number: int = Form(1, description="Page number where signature should be placed (1-indexed)"),
    x_position: float = Form(100, description="X coordinate for signature placement"),
    y_position: float = Form(100, description="Y coordinate for signature placement"),
    width: float = Form(200, description="Width of the signature area"),
    height: float = Form(50, description="Height of the signature area"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image file"),
    reason: str = Form("Document digitally signed", description="Reason for signing"),
    location: str = Form("Unknown", description="Location of signing")
):
    """
    Sign a PDF document, seal it with a digital certificate, and save it to the server.
    
    Returns information about the sealed document including the filename.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Ensure certificate exists
        _, cert_path, p12_path = certificate_service.get_or_create_certificate(
            common_name=f"Document Signing - {signer_name}",
            organization="Document Signing Service",
            passphrase=CERT_PASSPHRASE
        )
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Read signature image if provided
        signature_image_data = None
        if signature_image and signature_image.filename:
            signature_image_data = await signature_image.read()
        
        # Apply the signature and seal
        sealed_pdf_data, output_filename = signature_service.apply_signature_and_seal(
            pdf_data=pdf_content,
            signer_name=signer_name,
            page_number=page_number,
            x_position=x_position,
            y_position=y_position,
            p12_path=p12_path,
            passphrase=CERT_PASSPHRASE,
            width=width,
            height=height,
            signature_image=signature_image_data,
            reason=reason,
            location=location
        )
        
        # Save the sealed PDF
        saved_path = signature_service.save_signed_pdf(sealed_pdf_data, output_filename)
        
        return SealedDocumentResponse(
            success=True,
            message=f"Document signed and sealed successfully by {signer_name}",
            signed_filename=output_filename,
            is_sealed=True,
            certificate_info={
                "issuer": "Document Signing Service",
                "subject": f"Document Signing - {signer_name}",
                "reason": reason,
                "location": location
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error signing and sealing document: {str(e)}")


@app.post("/generate-certificate")
async def generate_new_certificate(
    common_name: str = Form("Document Signing Service", description="Certificate common name"),
    organization: str = Form("My Organization", description="Organization name"),
    country: str = Form("US", description="Country code (2 letters)")
):
    """
    Generate a new self-signed certificate for document signing.
    
    This will replace any existing certificate.
    """
    try:
        key_path, cert_path, p12_path = certificate_service.generate_self_signed_certificate(
            common_name=common_name,
            organization=organization,
            country=country,
            passphrase=CERT_PASSPHRASE
        )
        
        return {
            "success": True,
            "message": "Certificate generated successfully",
            "certificate_path": cert_path,
            "valid_for_days": 365
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating certificate: {str(e)}")


@app.post("/add-text-fields", response_class=StreamingResponse)
async def add_text_fields(
    pdf_file: UploadFile = File(..., description="The PDF file to annotate"),
    text_fields: str = Form(..., description="JSON array of text field objects")
):
    """
    Add text fields to a PDF document.
    
    - **pdf_file**: The PDF document to annotate (required)
    - **text_fields**: JSON array of text field objects. Each object should have:
        - text: The text content (required)
        - page_number: Page number, 1-indexed (default: 1)
        - x_position: X coordinate (required)
        - y_position: Y coordinate (required)
        - font_size: Font size (default: 12)
        - font_name: Font name - Helvetica, Times-Roman, Courier (default: Helvetica)
        - font_color: Color - black, red, blue, green, or hex like #FF0000 (default: black)
        - bold: Boolean for bold text (default: false)
        - italic: Boolean for italic text (default: false)
        - max_width: Optional max width for text wrapping
    
    Example text_fields JSON:
    ```json
    [
        {"text": "John Doe", "page_number": 1, "x_position": 100, "y_position": 500, "font_size": 14},
        {"text": "2024-01-15", "page_number": 1, "x_position": 100, "y_position": 480, "font_size": 12, "font_color": "blue"}
    ]
    ```
    
    Returns the annotated PDF document.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Parse text fields JSON
        try:
            fields_list = json.loads(text_fields)
            if not isinstance(fields_list, list):
                raise ValueError("text_fields must be a JSON array")
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON in text_fields: {str(e)}")
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Add text fields
        annotated_pdf_data, output_filename = signature_service.add_text_fields_to_pdf(
            pdf_data=pdf_content,
            text_fields=fields_list
        )
        
        # Return the annotated PDF as a streaming response
        return StreamingResponse(
            io.BytesIO(annotated_pdf_data),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename={output_filename}"
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error adding text fields: {str(e)}")


@app.post("/sign-with-text-fields", response_class=StreamingResponse)
async def sign_with_text_fields(
    pdf_file: UploadFile = File(..., description="The PDF file to sign"),
    signer_name: str = Form(..., description="Name of the signer"),
    page_number: int = Form(1, description="Page number where signature should be placed (1-indexed)"),
    x_position: float = Form(100, description="X coordinate for signature placement"),
    y_position: float = Form(100, description="Y coordinate for signature placement"),
    width: float = Form(200, description="Width of the signature area"),
    height: float = Form(50, description="Height of the signature area"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image file"),
    text_fields: str = Form("[]", description="JSON array of text field objects")
):
    """
    Sign a PDF document with text fields filled in.
    
    This endpoint allows you to:
    1. Fill in multiple text fields at specified locations
    2. Apply a signature (text or image) at the specified location
    
    - **pdf_file**: The PDF document to sign (required)
    - **signer_name**: Name of the person signing (required)
    - **page_number**: Page for signature placement (default: 1)
    - **x_position**: X coordinate for signature (default: 100)
    - **y_position**: Y coordinate for signature (default: 100)
    - **width**: Signature width (default: 200)
    - **height**: Signature height (default: 50)
    - **signature_image**: Optional signature image
    - **text_fields**: JSON array of text field objects (see /add-text-fields for format)
    
    Returns the signed PDF with text fields.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Parse text fields JSON
        try:
            fields_list = json.loads(text_fields) if text_fields else []
            if not isinstance(fields_list, list):
                raise ValueError("text_fields must be a JSON array")
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON in text_fields: {str(e)}")
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Read signature image if provided
        signature_image_data = None
        if signature_image and signature_image.filename:
            signature_image_data = await signature_image.read()
        
        # Apply text fields and signature
        signed_pdf_data, output_filename = signature_service.apply_signature_with_text_fields(
            pdf_data=pdf_content,
            signer_name=signer_name,
            page_number=page_number,
            x_position=x_position,
            y_position=y_position,
            text_fields=fields_list,
            width=width,
            height=height,
            signature_image=signature_image_data
        )
        
        # Return the signed PDF
        return StreamingResponse(
            io.BytesIO(signed_pdf_data),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename={output_filename}"
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error signing document: {str(e)}")


@app.post("/signature-preview")
async def get_signature_preview(
    signer_name: str = Form(..., description="Name of the signer"),
    width: float = Form(200, description="Width of the signature preview"),
    height: float = Form(50, description="Height of the signature preview"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image file")
):
    """
    Generate a preview of the signature before signing.
    
    - **signer_name**: Name of the signer (required)
    - **width**: Width of signature area (default: 200)
    - **height**: Height of signature area (default: 50)
    - **signature_image**: Optional signature image to preview
    
    Returns a PNG image of how the signature will look.
    """
    try:
        # Read signature image if provided
        signature_image_data = None
        if signature_image and signature_image.filename:
            signature_image_data = await signature_image.read()
        
        # Generate preview
        preview_image = signature_service.generate_signature_preview(
            signer_name=signer_name,
            width=width,
            height=height,
            signature_image=signature_image_data
        )
        
        return Response(
            content=preview_image,
            media_type="image/png",
            headers={
                "Content-Disposition": f"inline; filename=signature_preview.png"
            }
        )
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating preview: {str(e)}")


@app.post("/sign-seal-with-text-fields", response_class=StreamingResponse)
async def sign_seal_with_text_fields(
    pdf_file: UploadFile = File(..., description="The PDF file to sign and seal"),
    signer_name: str = Form(..., description="Name of the signer"),
    page_number: int = Form(1, description="Page number where signature should be placed"),
    x_position: float = Form(100, description="X coordinate for signature placement"),
    y_position: float = Form(100, description="Y coordinate for signature placement"),
    width: float = Form(200, description="Width of the signature area"),
    height: float = Form(50, description="Height of the signature area"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image file"),
    text_fields: str = Form("[]", description="JSON array of text field objects"),
    reason: str = Form("Document digitally signed", description="Reason for signing"),
    location: str = Form("Unknown", description="Location of signing")
):
    """
    Fill text fields, sign, and seal a PDF with a digital certificate.
    
    This endpoint combines all features:
    1. Fill in text fields
    2. Apply visible signature
    3. Seal with digital certificate for tamper protection
    
    Returns the sealed PDF document.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Parse text fields JSON
        try:
            fields_list = json.loads(text_fields) if text_fields else []
            if not isinstance(fields_list, list):
                raise ValueError("text_fields must be a JSON array")
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON in text_fields: {str(e)}")
        
        # Ensure certificate exists
        _, _, p12_path = certificate_service.get_or_create_certificate(
            common_name=f"Document Signing - {signer_name}",
            organization="Document Signing Service",
            passphrase=CERT_PASSPHRASE
        )
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Read signature image if provided
        signature_image_data = None
        if signature_image and signature_image.filename:
            signature_image_data = await signature_image.read()
        
        # First add text fields if any
        if fields_list:
            pdf_content, _ = signature_service.add_text_fields_to_pdf(pdf_content, fields_list)
        
        # Apply the signature and seal
        sealed_pdf_data, output_filename = signature_service.apply_signature_and_seal(
            pdf_data=pdf_content,
            signer_name=signer_name,
            page_number=page_number,
            x_position=x_position,
            y_position=y_position,
            p12_path=p12_path,
            passphrase=CERT_PASSPHRASE,
            width=width,
            height=height,
            signature_image=signature_image_data,
            reason=reason,
            location=location
        )
        
        # Return the sealed PDF
        return StreamingResponse(
            io.BytesIO(sealed_pdf_data),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename={output_filename}"
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error signing and sealing document: {str(e)}")


# ============================================================================
# DOCUMENT TAGGING API ENDPOINTS
# ============================================================================

@app.post("/tag-document", response_class=StreamingResponse)
async def tag_document(
    pdf_file: UploadFile = File(..., description="The PDF file to tag"),
    tags: str = Form(..., description="JSON array of tag objects")
):
    """
    Add tags/placeholders to a PDF document for later filling.
    
    Tags are visual placeholders that indicate where users should enter information.
    When a tagged document is uploaded, the frontend can detect these tags and
    place interactive form fields over them.
    
    - **pdf_file**: The PDF document to tag (required)
    - **tags**: JSON array of tag objects. Each object should have:
        - tag_id: Unique identifier for the tag (required)
        - tag_type: Type of tag - "text", "signature", "date", or "initial" (required)
        - label: Display label (e.g., "Full Name", "Date of Birth") (required)
        - page_number: Page number, 1-indexed (default: 1)
        - x_position: X coordinate (required)
        - y_position: Y coordinate (required)
        - width: Width of tag area (default: 200)
        - height: Height of tag area (default: 30, 50 for signature)
        - required: Whether field is required (default: true)
        - placeholder: Optional placeholder text
    
    Example tags JSON:
    ```json
    [
        {"tag_id": "name", "tag_type": "text", "label": "Full Name", "page_number": 1, "x_position": 100, "y_position": 700, "required": true},
        {"tag_id": "sig1", "tag_type": "signature", "label": "Signature", "page_number": 1, "x_position": 100, "y_position": 200, "width": 250, "height": 60},
        {"tag_id": "date1", "tag_type": "date", "label": "Date", "page_number": 1, "x_position": 400, "y_position": 200}
    ]
    ```
    
    Returns the tagged PDF document with visual placeholders.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Parse tags JSON
        try:
            tags_list = json.loads(tags)
            if not isinstance(tags_list, list):
                raise ValueError("tags must be a JSON array")
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON in tags: {str(e)}")
        
        # Validate required fields in tags
        for i, tag in enumerate(tags_list):
            if "tag_id" not in tag:
                raise HTTPException(status_code=400, detail=f"Tag {i} missing required field 'tag_id'")
            if "tag_type" not in tag:
                raise HTTPException(status_code=400, detail=f"Tag {i} missing required field 'tag_type'")
            if tag["tag_type"] not in ["text", "signature", "date", "initial"]:
                raise HTTPException(status_code=400, detail=f"Tag {i} has invalid tag_type. Must be 'text', 'signature', 'date', or 'initial'")
            if "label" not in tag:
                raise HTTPException(status_code=400, detail=f"Tag {i} missing required field 'label'")
            if "x_position" not in tag:
                raise HTTPException(status_code=400, detail=f"Tag {i} missing required field 'x_position'")
            if "y_position" not in tag:
                raise HTTPException(status_code=400, detail=f"Tag {i} missing required field 'y_position'")
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Add tags to the PDF
        tagged_pdf, output_filename, processed_tags = tagging_service.add_tags_to_pdf(
            pdf_data=pdf_content,
            tags=tags_list
        )
        
        # Return the tagged PDF
        return StreamingResponse(
            io.BytesIO(tagged_pdf),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename={output_filename}",
                "X-Tags-Count": str(len(processed_tags)),
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error tagging document: {str(e)}")


@app.post("/detect-tags", response_model=DetectTagsResponse)
async def detect_tags(
    pdf_file: UploadFile = File(..., description="The tagged PDF file to analyze")
):
    """
    Detect tags/placeholders in a tagged PDF document.
    
    This endpoint analyzes a PDF that was previously tagged with /tag-document
    and returns information about all detected tags, including their positions.
    
    The frontend can use this information to:
    1. Place interactive text input fields over text tags
    2. Place signature buttons over signature tags
    3. Validate required fields before submission
    
    - **pdf_file**: The tagged PDF document to analyze (required)
    
    Returns:
        - success: Whether detection was successful
        - message: Status message
        - tags: Array of detected tags with positions
        - total_pages: Total number of pages in the document
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Detect tags
        tags, total_pages = tagging_service.detect_tags_from_pdf(pdf_content)
        
        # Convert to response model
        detected_tags = [
            DetectedTag(
                tag_id=tag.get("tag_id", ""),
                tag_type=tag.get("tag_type", "text"),
                label=tag.get("label", ""),
                page_number=tag.get("page_number", 1),
                x_position=tag.get("x_position", 0),
                y_position=tag.get("y_position", 0),
                width=tag.get("width", 200),
                height=tag.get("height", 30),
                required=tag.get("required", True),
                placeholder=tag.get("placeholder"),
            )
            for tag in tags
        ]
        
        return DetectTagsResponse(
            success=True,
            message=f"Found {len(detected_tags)} tags in document",
            tags=detected_tags,
            total_pages=total_pages
        )
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error detecting tags: {str(e)}")


@app.post("/fill-tagged-document", response_class=StreamingResponse)
async def fill_tagged_document(
    pdf_file: UploadFile = File(..., description="The tagged PDF file to fill"),
    field_values: str = Form(..., description="JSON object mapping tag_id to value"),
    signer_name: Optional[str] = Form(None, description="Name of the signer for signature tags"),
    signature_tag_id: Optional[str] = Form(None, description="The tag_id of the signature field to fill"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image")
):
    """
    Fill a tagged document with provided values and optionally sign it.
    
    - **pdf_file**: The tagged PDF document to fill (required)
    - **field_values**: JSON object mapping tag_id to the value to fill. Example:
        ```json
        {"name": "John Doe", "date1": "2024-01-15", "address": "123 Main St"}
        ```
    - **signer_name**: Name of the signer (required if filling a signature tag)
    - **signature_tag_id**: The tag_id of the signature tag to fill
    - **signature_image**: Optional signature image file
    
    Returns the filled PDF document.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Parse field values JSON
        try:
            values = json.loads(field_values)
            if not isinstance(values, dict):
                raise ValueError("field_values must be a JSON object")
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON in field_values: {str(e)}")
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Prepare signature data if provided
        signature_data = None
        if signature_tag_id and signer_name:
            signature_image_data = None
            if signature_image and signature_image.filename:
                signature_image_data = await signature_image.read()
            
            signature_data = {
                "tag_id": signature_tag_id,
                "signer_name": signer_name,
                "signature_image": signature_image_data,
            }
        
        # Fill the document
        filled_pdf, output_filename = tagging_service.fill_tagged_document(
            pdf_data=pdf_content,
            field_values=values,
            signature_data=signature_data
        )
        
        return StreamingResponse(
            io.BytesIO(filled_pdf),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename={output_filename}"
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error filling document: {str(e)}")


@app.post("/fill-and-seal-tagged-document", response_class=StreamingResponse)
async def fill_and_seal_tagged_document(
    pdf_file: UploadFile = File(..., description="The tagged PDF file to fill and seal"),
    field_values: str = Form(..., description="JSON object mapping tag_id to value"),
    signer_name: str = Form(..., description="Name of the signer"),
    signature_tag_id: Optional[str] = Form(None, description="The tag_id of the signature field"),
    signature_image: Optional[UploadFile] = File(None, description="Optional signature image"),
    reason: str = Form("Document digitally signed", description="Reason for signing"),
    location: str = Form("Unknown", description="Location of signing")
):
    """
    Fill a tagged document, sign it, and seal with a digital certificate.
    
    This is the complete workflow for processing a tagged document:
    1. Fill all text fields with provided values
    2. Apply signature to signature tags
    3. Seal with digital certificate for tamper protection
    
    - **pdf_file**: The tagged PDF document (required)
    - **field_values**: JSON object mapping tag_id to value
    - **signer_name**: Name of the signer (required)
    - **signature_tag_id**: The tag_id of the signature field
    - **signature_image**: Optional signature image
    - **reason**: Reason for signing
    - **location**: Location of signing
    
    Returns the sealed PDF document.
    """
    try:
        # Validate PDF file
        if not pdf_file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF document")
        
        # Parse field values JSON
        try:
            values = json.loads(field_values)
            if not isinstance(values, dict):
                raise ValueError("field_values must be a JSON object")
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON in field_values: {str(e)}")
        
        # Read the PDF content
        pdf_content = await pdf_file.read()
        
        # Read signature image if provided
        signature_image_data = None
        if signature_image and signature_image.filename:
            signature_image_data = await signature_image.read()
        
        # Prepare signature data
        signature_data = None
        if signature_tag_id:
            signature_data = {
                "tag_id": signature_tag_id,
                "signer_name": signer_name,
                "signature_image": signature_image_data,
            }
        
        # First fill the document
        filled_pdf, _ = tagging_service.fill_tagged_document(
            pdf_data=pdf_content,
            field_values=values,
            signature_data=signature_data
        )
        
        # Ensure certificate exists
        _, _, p12_path = certificate_service.get_or_create_certificate(
            common_name=f"Document Signing - {signer_name}",
            organization="Document Signing Service",
            passphrase=CERT_PASSPHRASE
        )
        
        # Get signature position from tags if available
        tags, _ = tagging_service.detect_tags_from_pdf(pdf_content)
        sig_tag = next((t for t in tags if t.get("tag_id") == signature_tag_id), None)
        
        sig_x = sig_tag.get("x_position", 100) if sig_tag else 100
        sig_y = sig_tag.get("y_position", 100) if sig_tag else 100
        sig_page = sig_tag.get("page_number", 1) if sig_tag else 1
        sig_width = sig_tag.get("width", 200) if sig_tag else 200
        sig_height = sig_tag.get("height", 50) if sig_tag else 50
        
        # Seal the filled document
        sealed_pdf, output_filename = signature_service.apply_signature_and_seal(
            pdf_data=filled_pdf,
            signer_name=signer_name,
            page_number=sig_page,
            x_position=sig_x,
            y_position=sig_y,
            p12_path=p12_path,
            passphrase=CERT_PASSPHRASE,
            width=sig_width,
            height=sig_height,
            signature_image=signature_image_data,
            reason=reason,
            location=location
        )
        
        return StreamingResponse(
            io.BytesIO(sealed_pdf),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"attachment; filename=sealed_{output_filename}"
            }
        )
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing document: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
