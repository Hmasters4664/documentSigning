import io
import json
import base64
from typing import Optional, List
from fastapi import FastAPI, File, UploadFile, Form, HTTPException, Depends, Request
from fastapi.responses import StreamingResponse, JSONResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from app.models import (
    SignatureResponse, SealedDocumentResponse, TextField, 
    DocumentAnnotationResponse, DocumentTag, TaggedDocumentResponse,
    DetectTagsResponse, DetectedTag
)
from app.signature_service import SignatureService
from app.certificate_service import CertificateService
from app.tagging_service import TaggingService
from app.database import get_db, init_db
from app.auth_service import (
    AuthService, UserCreate, UserUpdate, UserResponse, Token, PasswordChange,
    get_current_user, get_current_user_optional
)
from app.workflow_service import (
    WorkflowService, WorkflowCreate, WorkflowUpdate, WorkflowResponse,
    DocumentCreate, DocumentResponse, RecipientCreate, RecipientResponse,
    SigningContext
)
from app.email_service import email_service
from app.db_models import User, Workflow, Document, WorkflowStatus, SigningToken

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

# Initialize database on startup
@app.on_event("startup")
async def startup_event():
    init_db()

# Certificate passphrase (in production, use environment variables)
CERT_PASSPHRASE = "documentSigningPass123"


# ============================================================================
# Authentication Endpoints
# ============================================================================

@app.post("/auth/register", response_model=UserResponse, tags=["Authentication"])
async def register_user(user_data: UserCreate, db: Session = Depends(get_db)):
    """
    Register a new user account.
    
    - **email**: User's email address (must be unique)
    - **password**: User's password
    - **full_name**: User's full name
    - **company**: Optional company name
    """
    try:
        user = AuthService.create_user(db, user_data)
        # Send welcome email
        email_service.send_welcome_email(user.email, user.full_name)
        return user
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/auth/login", response_model=Token, tags=["Authentication"])
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    """
    Login to get access token.
    
    - **username**: User's email address
    - **password**: User's password
    """
    user = AuthService.authenticate_user(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token = AuthService.create_access_token(
        data={"sub": str(user.id), "email": user.email}
    )
    refresh_token = AuthService.create_refresh_token(
        data={"sub": str(user.id), "email": user.email}
    )
    
    return Token(access_token=access_token, refresh_token=refresh_token)


@app.post("/auth/refresh", response_model=Token, tags=["Authentication"])
async def refresh_token(refresh_token: str, db: Session = Depends(get_db)):
    """Refresh access token using refresh token."""
    token_data = AuthService.decode_token(refresh_token)
    if not token_data:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    
    user = AuthService.get_user_by_id(db, token_data.user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    
    access_token = AuthService.create_access_token(
        data={"sub": str(user.id), "email": user.email}
    )
    new_refresh_token = AuthService.create_refresh_token(
        data={"sub": str(user.id), "email": user.email}
    )
    
    return Token(access_token=access_token, refresh_token=new_refresh_token)


@app.get("/auth/me", response_model=UserResponse, tags=["Authentication"])
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    """Get current user information."""
    return current_user


@app.put("/auth/me", response_model=UserResponse, tags=["Authentication"])
async def update_current_user(
    user_data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update current user information."""
    user = AuthService.update_user(db, current_user.id, user_data)
    return user


@app.post("/auth/change-password", tags=["Authentication"])
async def change_password(
    password_data: PasswordChange,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Change current user's password."""
    success = AuthService.change_password(
        db, current_user.id,
        password_data.current_password,
        password_data.new_password
    )
    if not success:
        raise HTTPException(status_code=400, detail="Invalid current password")
    return {"message": "Password changed successfully"}


# ============================================================================
# Document Management Endpoints
# ============================================================================

@app.post("/documents", response_model=DocumentResponse, tags=["Documents"])
async def upload_document(
    file: UploadFile = File(..., description="PDF document to upload"),
    is_template: bool = Form(False, description="Save as template"),
    tags: Optional[str] = Form(None, description="JSON array of document tags"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Upload and save a document.
    
    - **file**: PDF file to upload
    - **is_template**: Whether to save as a reusable template
    - **tags**: Optional JSON array of document tags/fields
    """
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail="File must be a PDF document")
    
    file_data = await file.read()
    
    parsed_tags = None
    if tags:
        try:
            parsed_tags = json.loads(tags)
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Invalid tags JSON")
    
    document = WorkflowService.save_document(
        db=db,
        user_id=current_user.id,
        file_data=file_data,
        original_filename=file.filename,
        is_template=is_template,
        tags=parsed_tags
    )
    
    return document


@app.get("/documents", response_model=List[DocumentResponse], tags=["Documents"])
async def list_documents(
    templates_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get all documents for the current user."""
    documents = WorkflowService.get_documents(db, current_user.id, templates_only)
    return documents


@app.get("/documents/{document_id}", response_model=DocumentResponse, tags=["Documents"])
async def get_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get a specific document by ID."""
    document = WorkflowService.get_document(db, document_id, current_user.id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    return document


@app.get("/documents/{document_id}/download", tags=["Documents"])
async def download_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Download a document file."""
    document = WorkflowService.get_document(db, document_id, current_user.id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    content = WorkflowService.get_document_content(db, document_id, current_user.id)
    if not content:
        raise HTTPException(status_code=404, detail="Document file not found")
    
    return StreamingResponse(
        io.BytesIO(content),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"inline; filename={document.original_filename}"
        }
    )


@app.get("/documents/{document_id}/content", tags=["Documents"])
async def get_document_content(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get document content as base64 JSON (avoids browser download interception)."""
    document = WorkflowService.get_document(db, document_id, current_user.id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    content = WorkflowService.get_document_content(db, document_id, current_user.id)
    if not content:
        raise HTTPException(status_code=404, detail="Document file not found")
    
    b64 = base64.b64encode(content).decode("utf-8")
    return {"filename": document.original_filename, "content": b64, "content_type": "application/pdf"}


@app.put("/documents/{document_id}/tags", response_model=DocumentResponse, tags=["Documents"])
async def update_document_tags(
    document_id: int,
    tags: List[dict],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update document tags/fields."""
    document = WorkflowService.update_document_tags(db, document_id, current_user.id, tags)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    return document


@app.delete("/documents/{document_id}", tags=["Documents"])
async def delete_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Delete a document."""
    success = WorkflowService.delete_document(db, document_id, current_user.id)
    if not success:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"message": "Document deleted successfully"}


# ============================================================================
# Workflow Management Endpoints
# ============================================================================

@app.post("/workflows", response_model=WorkflowResponse, tags=["Workflows"])
async def create_workflow(
    document_id: int,
    workflow_data: WorkflowCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Create a new document signing workflow.
    
    - **document_id**: ID of the document to send for signing
    - **name**: Workflow name
    - **description**: Optional description
    - **message**: Optional message to include in email
    - **tags**: Optional list of document tags/fields
    - **recipients**: List of recipients with email, name, and order
    - **expires_in_days**: Days until the signing links expire
    """
    try:
        workflow = WorkflowService.create_workflow(
            db=db,
            user_id=current_user.id,
            document_id=document_id,
            workflow_data=workflow_data
        )
        return workflow
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/workflows", response_model=List[WorkflowResponse], tags=["Workflows"])
async def list_workflows(
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get all workflows for the current user."""
    workflows = WorkflowService.get_workflows(db, current_user.id, status)
    return workflows


@app.get("/workflows/{workflow_id}", response_model=WorkflowResponse, tags=["Workflows"])
async def get_workflow(
    workflow_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get a specific workflow by ID."""
    workflow = WorkflowService.get_workflow(db, workflow_id, current_user.id)
    if not workflow:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return workflow


@app.put("/workflows/{workflow_id}", response_model=WorkflowResponse, tags=["Workflows"])
async def update_workflow(
    workflow_id: int,
    workflow_data: WorkflowUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update a workflow (only draft workflows can be updated)."""
    try:
        workflow = WorkflowService.update_workflow(db, workflow_id, current_user.id, workflow_data)
        if not workflow:
            raise HTTPException(status_code=404, detail="Workflow not found")
        return workflow
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/workflows/{workflow_id}/send", response_model=WorkflowResponse, tags=["Workflows"])
async def send_workflow(
    workflow_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Send a workflow for signing.
    
    This will generate signing links and send emails to all recipients.
    """
    try:
        workflow = WorkflowService.send_workflow(db, workflow_id, current_user.id)
        
        # Send emails to all recipients
        signing_links = getattr(workflow, '_signing_links', [])
        for link_data in signing_links:
            expires_at = workflow.expires_at.strftime("%B %d, %Y") if workflow.expires_at else None
            email_service.send_signing_request(
                recipient_email=link_data["recipient_email"],
                recipient_name=link_data["recipient_name"],
                sender_name=current_user.full_name,
                document_name=workflow.document.original_filename,
                signing_link=link_data["signing_link"],
                message=workflow.message,
                expires_at=expires_at
            )
        
        return workflow
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/workflows/{workflow_id}/cancel", response_model=WorkflowResponse, tags=["Workflows"])
async def cancel_workflow(
    workflow_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Cancel a workflow."""
    try:
        workflow = WorkflowService.cancel_workflow(db, workflow_id, current_user.id)
        if not workflow:
            raise HTTPException(status_code=404, detail="Workflow not found")
        return workflow
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/workflows/{workflow_id}", tags=["Workflows"])
async def delete_workflow(
    workflow_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Delete a workflow (only draft or cancelled workflows)."""
    try:
        success = WorkflowService.delete_workflow(db, workflow_id, current_user.id)
        if not success:
            raise HTTPException(status_code=404, detail="Workflow not found")
        return {"message": "Workflow deleted successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/workflows/{workflow_id}/download", tags=["Workflows"])
async def download_signed_document(
    workflow_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Download the signed document from a completed workflow."""
    result = WorkflowService.get_signed_document(db, workflow_id, current_user.id)
    if not result:
        raise HTTPException(status_code=404, detail="Signed document not found")
    
    content, filename = result
    return StreamingResponse(
        io.BytesIO(content),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename={filename}"
        }
    )


@app.post("/workflows/{workflow_id}/recipients", response_model=RecipientResponse, tags=["Workflows"])
async def add_recipient(
    workflow_id: int,
    recipient_data: RecipientCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Add a recipient to a workflow."""
    try:
        recipient = WorkflowService.add_recipient(db, workflow_id, current_user.id, recipient_data)
        return recipient
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/workflows/{workflow_id}/recipients/{recipient_id}", tags=["Workflows"])
async def remove_recipient(
    workflow_id: int,
    recipient_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Remove a recipient from a workflow."""
    try:
        success = WorkflowService.remove_recipient(db, workflow_id, recipient_id, current_user.id)
        if not success:
            raise HTTPException(status_code=404, detail="Recipient not found")
        return {"message": "Recipient removed successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================================
# Pending Signatures for logged-in user
# ============================================================================

@app.get("/me/pending-signatures", tags=["Auth"])
async def get_pending_signatures(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get all documents awaiting the current user's signature."""
    return WorkflowService.get_pending_signatures(db, current_user.email)


# ============================================================================
# Public Signing Endpoints (for recipients)
# ============================================================================

@app.get("/signing/{token}", tags=["Signing"])
async def get_signing_context(
    token: str,
    db: Session = Depends(get_db)
):
    """
    Get signing context for a recipient.
    
    This is a public endpoint that recipients use to access the document.
    """
    context = WorkflowService.get_signing_context(db, token)
    if not context:
        raise HTTPException(status_code=404, detail="Invalid or expired signing link")
    
    return context


@app.get("/signing/{token}/document", tags=["Signing"])
async def get_document_for_signing(
    token: str,
    db: Session = Depends(get_db)
):
    """
    Get the document for signing as base64 JSON.
    
    This is a public endpoint that returns the PDF document to be signed.
    Returns base64-encoded content to avoid browser download manager interception.
    """
    result = WorkflowService.get_document_for_signing(db, token)
    if not result:
        raise HTTPException(status_code=404, detail="Invalid or expired signing link")
    
    content, filename = result
    b64 = base64.b64encode(content).decode("utf-8")
    return {"filename": filename, "content": b64, "content_type": "application/pdf"}


@app.post("/signing/{token}/complete", tags=["Signing"])
async def complete_signing(
    token: str,
    request: Request,
    pdf_file: UploadFile = File(..., description="The signed PDF document"),
    db: Session = Depends(get_db)
):
    """
    Complete the signing process.
    
    This endpoint receives the signed PDF and marks the signing as complete.
    """
    try:
        # Get client IP
        ip_address = request.client.host if request.client else None
        
        # Read signed PDF
        signed_pdf_data = await pdf_file.read()
        
        # Complete signing
        result = WorkflowService.complete_signing(db, token, signed_pdf_data, ip_address)
        
        # Send notification to document owner
        email_service.send_signing_completed_notification(
            owner_email=result["sender_email"],
            owner_name=result["sender_name"],
            signer_name=result["recipient_name"],
            document_name=result["document_name"],
            workflow_completed=result["workflow_completed"]
        )
        
        # If there is a next recipient in the sequential order, send them the signing email
        next_link = result.get("next_signing_link")
        if next_link:
            # Reload the workflow to get expiry info
            signing_token_obj = db.query(SigningToken).filter(
                SigningToken.token == token
            ).first()
            workflow = signing_token_obj.recipient.workflow if signing_token_obj else None
            expires_at = None
            if workflow and workflow.expires_at:
                expires_at = workflow.expires_at.strftime("%B %d, %Y")

            email_service.send_signing_request(
                recipient_email=next_link["recipient_email"],
                recipient_name=next_link["recipient_name"],
                sender_name=result["sender_name"],
                document_name=result["document_name"],
                signing_link=next_link["signing_link"],
                message=workflow.message if workflow else None,
                expires_at=expires_at
            )
        
        return {
            "success": True,
            "message": "Document signed successfully",
            "workflow_completed": result["workflow_completed"]
        }
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================================
# Original Endpoints
# ============================================================================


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
