"""
Workflow service for managing document signing workflows
"""
import os
import uuid
import secrets
import shutil
from datetime import datetime, timedelta
from typing import Optional, List
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr

from app.db_models import (
    Document, Workflow, WorkflowRecipient, SigningToken, AuditLog,
    WorkflowStatus, RecipientStatus
)


# Configuration
DOCUMENTS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "documents")
SIGNED_DOCUMENTS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "signed_documents")
SIGNING_LINK_EXPIRE_DAYS = 7
BASE_URL = os.getenv("BASE_URL", "http://localhost:5173")


# Ensure directories exist
os.makedirs(DOCUMENTS_DIR, exist_ok=True)
os.makedirs(SIGNED_DOCUMENTS_DIR, exist_ok=True)


# Pydantic models
class RecipientCreate(BaseModel):
    """Model for creating a workflow recipient"""
    email: EmailStr
    name: str
    order: int = 1


class WorkflowCreate(BaseModel):
    """Model for creating a new workflow"""
    name: str
    description: Optional[str] = None
    message: Optional[str] = None
    tags: Optional[List[dict]] = None
    recipients: List[RecipientCreate]
    expires_in_days: Optional[int] = 7


class WorkflowUpdate(BaseModel):
    """Model for updating a workflow"""
    name: Optional[str] = None
    description: Optional[str] = None
    message: Optional[str] = None
    tags: Optional[List[dict]] = None


class DocumentCreate(BaseModel):
    """Model for creating a saved document"""
    original_filename: str
    is_template: bool = False
    tags: Optional[List[dict]] = None


class RecipientResponse(BaseModel):
    """Response model for a recipient"""
    id: int
    email: str
    name: str
    order: int
    status: str
    signed_at: Optional[datetime] = None
    viewed_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True


class DocumentResponse(BaseModel):
    """Response model for a document"""
    id: int
    filename: str
    original_filename: str
    file_size: Optional[int] = None
    is_template: bool
    tags: Optional[List[dict]] = None
    created_at: datetime
    
    class Config:
        from_attributes = True


class WorkflowResponse(BaseModel):
    """Response model for a workflow"""
    id: int
    name: str
    description: Optional[str] = None
    status: str
    message: Optional[str] = None
    tags: Optional[List[dict]] = None
    expires_at: Optional[datetime] = None
    created_at: datetime
    completed_at: Optional[datetime] = None
    document: Optional[DocumentResponse] = None
    recipients: List[RecipientResponse] = []
    
    class Config:
        from_attributes = True


class SigningContext(BaseModel):
    """Context for signing a document"""
    workflow_id: int
    workflow_name: str
    document_id: int
    document_filename: str
    recipient_id: int
    recipient_name: str
    recipient_email: str
    sender_name: str
    sender_email: str
    message: Optional[str] = None
    tags: Optional[List[dict]] = None


class WorkflowService:
    """Service class for workflow management"""
    
    # Document Management
    @staticmethod
    def save_document(
        db: Session,
        user_id: int,
        file_data: bytes,
        original_filename: str,
        is_template: bool = False,
        tags: Optional[List[dict]] = None
    ) -> Document:
        """Save a document to the filesystem and database"""
        # Generate unique filename
        file_ext = os.path.splitext(original_filename)[1] or ".pdf"
        unique_filename = f"{uuid.uuid4().hex}{file_ext}"
        file_path = os.path.join(DOCUMENTS_DIR, unique_filename)
        
        # Save file
        with open(file_path, "wb") as f:
            f.write(file_data)
        
        # Create database record
        document = Document(
            owner_id=user_id,
            filename=unique_filename,
            original_filename=original_filename,
            file_path=file_path,
            file_size=len(file_data),
            is_template=is_template,
            tags=tags
        )
        db.add(document)
        db.commit()
        db.refresh(document)
        
        return document
    
    @staticmethod
    def get_document(db: Session, document_id: int, user_id: int) -> Optional[Document]:
        """Get a document by ID for a specific user"""
        return db.query(Document).filter(
            Document.id == document_id,
            Document.owner_id == user_id
        ).first()
    
    @staticmethod
    def get_documents(db: Session, user_id: int, templates_only: bool = False) -> List[Document]:
        """Get all documents for a user"""
        query = db.query(Document).filter(Document.owner_id == user_id)
        if templates_only:
            query = query.filter(Document.is_template == True)
        return query.order_by(Document.created_at.desc()).all()
    
    @staticmethod
    def update_document_tags(
        db: Session,
        document_id: int,
        user_id: int,
        tags: List[dict]
    ) -> Optional[Document]:
        """Update document tags"""
        document = WorkflowService.get_document(db, document_id, user_id)
        if not document:
            return None
        
        document.tags = tags
        db.commit()
        db.refresh(document)
        return document
    
    @staticmethod
    def delete_document(db: Session, document_id: int, user_id: int) -> bool:
        """Delete a document"""
        document = WorkflowService.get_document(db, document_id, user_id)
        if not document:
            return False
        
        # Delete file
        if os.path.exists(document.file_path):
            os.remove(document.file_path)
        
        db.delete(document)
        db.commit()
        return True
    
    @staticmethod
    def get_document_content(db: Session, document_id: int, user_id: int) -> Optional[bytes]:
        """Get document file content"""
        document = WorkflowService.get_document(db, document_id, user_id)
        if not document or not os.path.exists(document.file_path):
            return None
        
        with open(document.file_path, "rb") as f:
            return f.read()
    
    # Workflow Management
    @staticmethod
    def create_workflow(
        db: Session,
        user_id: int,
        document_id: int,
        workflow_data: WorkflowCreate
    ) -> Workflow:
        """Create a new signing workflow"""
        # Verify document exists and belongs to user
        document = db.query(Document).filter(
            Document.id == document_id,
            Document.owner_id == user_id
        ).first()
        
        if not document:
            raise ValueError("Document not found")
        
        # Calculate expiration date
        expires_at = None
        if workflow_data.expires_in_days:
            expires_at = datetime.utcnow() + timedelta(days=workflow_data.expires_in_days)
        
        # Create workflow
        workflow = Workflow(
            owner_id=user_id,
            document_id=document_id,
            name=workflow_data.name,
            description=workflow_data.description,
            message=workflow_data.message,
            tags=workflow_data.tags or document.tags,
            status=WorkflowStatus.DRAFT.value,
            expires_at=expires_at
        )
        db.add(workflow)
        db.flush()  # Get workflow ID
        
        # Add recipients
        for recipient_data in workflow_data.recipients:
            recipient = WorkflowRecipient(
                workflow_id=workflow.id,
                email=recipient_data.email,
                name=recipient_data.name,
                order=recipient_data.order
            )
            db.add(recipient)
        
        db.commit()
        db.refresh(workflow)
        
        return workflow
    
    @staticmethod
    def get_workflow(db: Session, workflow_id: int, user_id: int) -> Optional[Workflow]:
        """Get a workflow by ID for a specific user"""
        return db.query(Workflow).filter(
            Workflow.id == workflow_id,
            Workflow.owner_id == user_id
        ).first()
    
    @staticmethod
    def get_workflows(
        db: Session,
        user_id: int,
        status: Optional[str] = None
    ) -> List[Workflow]:
        """Get all workflows for a user"""
        query = db.query(Workflow).filter(Workflow.owner_id == user_id)
        if status:
            query = query.filter(Workflow.status == status)
        return query.order_by(Workflow.created_at.desc()).all()
    
    @staticmethod
    def update_workflow(
        db: Session,
        workflow_id: int,
        user_id: int,
        workflow_data: WorkflowUpdate
    ) -> Optional[Workflow]:
        """Update a workflow"""
        workflow = WorkflowService.get_workflow(db, workflow_id, user_id)
        if not workflow:
            return None
        
        if workflow.status != WorkflowStatus.DRAFT.value:
            raise ValueError("Can only update draft workflows")
        
        update_data = workflow_data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(workflow, field, value)
        
        db.commit()
        db.refresh(workflow)
        return workflow
    
    @staticmethod
    def _generate_signing_token_for_recipient(
        db: Session,
        recipient: WorkflowRecipient,
        workflow: Workflow
    ) -> dict:
        """Generate a signing token and link for a single recipient."""
        token = secrets.token_urlsafe(32)
        expires_at = datetime.utcnow() + timedelta(days=SIGNING_LINK_EXPIRE_DAYS)

        signing_token = SigningToken(
            recipient_id=recipient.id,
            token=token,
            expires_at=expires_at
        )
        db.add(signing_token)

        recipient.status = RecipientStatus.SENT.value

        signing_link = f"{BASE_URL}/sign/{token}"
        return {
            "recipient_id": recipient.id,
            "recipient_email": recipient.email,
            "recipient_name": recipient.name,
            "signing_link": signing_link
        }

    @staticmethod
    def send_workflow(db: Session, workflow_id: int, user_id: int) -> Workflow:
        """Send a workflow for signing — sequential order.
        
        Only generates a signing token and email for the FIRST recipient
        (lowest order). Subsequent recipients are activated when the
        previous one completes signing.
        """
        workflow = WorkflowService.get_workflow(db, workflow_id, user_id)
        if not workflow:
            raise ValueError("Workflow not found")
        
        if workflow.status != WorkflowStatus.DRAFT.value:
            raise ValueError("Workflow has already been sent")
        
        if not workflow.recipients:
            raise ValueError("Workflow must have at least one recipient")
        
        # Update workflow status
        workflow.status = WorkflowStatus.PENDING.value
        
        # Only activate the first recipient (lowest order)
        sorted_recipients = sorted(workflow.recipients, key=lambda r: r.order)
        first_recipient = sorted_recipients[0]

        signing_links = []
        link_data = WorkflowService._generate_signing_token_for_recipient(
            db, first_recipient, workflow
        )
        signing_links.append(link_data)
        
        db.commit()
        db.refresh(workflow)
        
        # Return signing links for email sending
        workflow._signing_links = signing_links
        
        return workflow
    
    @staticmethod
    def cancel_workflow(db: Session, workflow_id: int, user_id: int) -> Optional[Workflow]:
        """Cancel a workflow"""
        workflow = WorkflowService.get_workflow(db, workflow_id, user_id)
        if not workflow:
            return None
        
        if workflow.status == WorkflowStatus.COMPLETED.value:
            raise ValueError("Cannot cancel completed workflow")
        
        workflow.status = WorkflowStatus.CANCELLED.value
        db.commit()
        db.refresh(workflow)
        return workflow
    
    @staticmethod
    def delete_workflow(db: Session, workflow_id: int, user_id: int) -> bool:
        """Delete a workflow"""
        workflow = WorkflowService.get_workflow(db, workflow_id, user_id)
        if not workflow:
            return False
        
        if workflow.status not in [WorkflowStatus.DRAFT.value, WorkflowStatus.CANCELLED.value]:
            raise ValueError("Can only delete draft or cancelled workflows")
        
        db.delete(workflow)
        db.commit()
        return True
    
    # Pending Signatures
    @staticmethod
    def get_pending_signatures(db: Session, email: str) -> List[dict]:
        """Get all pending signing requests for a given email address.
        
        Only returns entries where it is actually the user's turn to sign
        (all previous-order recipients must have completed).
        """
        recipients = db.query(WorkflowRecipient).filter(
            WorkflowRecipient.email == email,
            WorkflowRecipient.status.in_([
                RecipientStatus.PENDING.value,
                RecipientStatus.SENT.value,
                RecipientStatus.VIEWED.value,
            ])
        ).all()

        results = []
        for recipient in recipients:
            workflow = recipient.workflow
            # Skip workflows that are not active
            if workflow.status not in [
                WorkflowStatus.PENDING.value,
                WorkflowStatus.IN_PROGRESS.value,
            ]:
                continue

            # Sequential order check: skip if earlier recipients haven't signed
            earlier_unsigned = any(
                r.order < recipient.order and r.status != RecipientStatus.SIGNED.value
                for r in workflow.recipients
            )
            if earlier_unsigned:
                continue

            # Find the active signing token for this recipient
            signing_token = db.query(SigningToken).filter(
                SigningToken.recipient_id == recipient.id,
                SigningToken.is_used == False,
                SigningToken.expires_at > datetime.utcnow()
            ).first()

            document = workflow.document
            owner = workflow.owner

            results.append({
                "workflow_id": workflow.id,
                "workflow_name": workflow.name,
                "document_name": document.original_filename if document else "Unknown",
                "sender_name": owner.full_name if owner else "Unknown",
                "sender_email": owner.email if owner else "Unknown",
                "recipient_status": recipient.status,
                "message": workflow.message,
                "expires_at": workflow.expires_at.isoformat() if workflow.expires_at else None,
                "created_at": workflow.created_at.isoformat() if workflow.created_at else None,
                "signing_token": signing_token.token if signing_token else None,
            })

        return results

    # Signing Token Management
    @staticmethod
    def get_signing_context(db: Session, token: str) -> Optional[SigningContext]:
        """Get signing context from a signing token.
        
        Also validates sequential order — if any earlier recipient
        has not signed yet, this returns None (not your turn).
        """
        signing_token = db.query(SigningToken).filter(
            SigningToken.token == token,
            SigningToken.is_used == False
        ).first()
        
        if not signing_token:
            return None
        
        # Check if token is expired
        if signing_token.expires_at < datetime.utcnow():
            return None
        
        recipient = signing_token.recipient
        workflow = recipient.workflow
        document = workflow.document
        owner = workflow.owner
        
        # Sequential order check: all recipients with a lower order must
        # have already signed before this recipient can proceed.
        for r in workflow.recipients:
            if r.order < recipient.order and r.status != RecipientStatus.SIGNED.value:
                return None
        
        # Mark as viewed if not already
        if recipient.status == RecipientStatus.SENT.value:
            recipient.status = RecipientStatus.VIEWED.value
            recipient.viewed_at = datetime.utcnow()
            
            # Update workflow status if needed
            if workflow.status == WorkflowStatus.PENDING.value:
                workflow.status = WorkflowStatus.IN_PROGRESS.value
            
            db.commit()
        
        return SigningContext(
            workflow_id=workflow.id,
            workflow_name=workflow.name,
            document_id=document.id,
            document_filename=document.original_filename,
            recipient_id=recipient.id,
            recipient_name=recipient.name,
            recipient_email=recipient.email,
            sender_name=owner.full_name,
            sender_email=owner.email,
            message=workflow.message,
            tags=workflow.tags
        )
    
    @staticmethod
    def get_document_for_signing(db: Session, token: str) -> Optional[tuple]:
        """Get document content for signing.
        
        For sequential signing, this returns the PDF produced by the
        previous signer so that signatures accumulate.  If no one has
        signed yet, the original document is returned.
        """
        signing_token = db.query(SigningToken).filter(
            SigningToken.token == token,
            SigningToken.is_used == False
        ).first()
        
        if not signing_token or signing_token.expires_at < datetime.utcnow():
            return None
        
        recipient = signing_token.recipient
        workflow = recipient.workflow
        document = workflow.document
        
        # Find the most recent signer who already signed (by order)
        sorted_recipients = sorted(workflow.recipients, key=lambda r: r.order)
        latest_signed_path = None
        for r in sorted_recipients:
            if r.status == RecipientStatus.SIGNED.value:
                candidate = os.path.join(
                    SIGNED_DOCUMENTS_DIR,
                    f"signed_{workflow.id}_{r.id}_{document.filename}"
                )
                if os.path.exists(candidate):
                    latest_signed_path = candidate
        
        # Serve the latest signed version, or the original if nobody signed yet
        file_path = latest_signed_path or document.file_path
        if not os.path.exists(file_path):
            return None
        
        with open(file_path, "rb") as f:
            content = f.read()
        
        return content, document.original_filename
    
    @staticmethod
    def complete_signing(
        db: Session,
        token: str,
        signed_pdf_data: bytes,
        ip_address: Optional[str] = None
    ) -> dict:
        """Complete the signing process for a recipient.
        
        After saving the signed PDF, automatically activates the next
        recipient in order and returns their signing link so the caller
        can send the notification email.
        """
        signing_token = db.query(SigningToken).filter(
            SigningToken.token == token,
            SigningToken.is_used == False
        ).first()
        
        if not signing_token:
            raise ValueError("Invalid or expired signing token")
        
        if signing_token.expires_at < datetime.utcnow():
            raise ValueError("Signing token has expired")
        
        recipient = signing_token.recipient
        workflow = recipient.workflow
        document = workflow.document
        owner = workflow.owner
        
        # Save signed document
        signed_filename = f"signed_{workflow.id}_{recipient.id}_{document.filename}"
        signed_path = os.path.join(SIGNED_DOCUMENTS_DIR, signed_filename)
        
        with open(signed_path, "wb") as f:
            f.write(signed_pdf_data)
        
        # Update recipient status
        recipient.status = RecipientStatus.SIGNED.value
        recipient.signed_at = datetime.utcnow()
        recipient.ip_address = ip_address
        
        # Mark token as used
        signing_token.is_used = True
        signing_token.used_at = datetime.utcnow()
        
        # Check if all recipients have signed
        all_signed = all(
            r.status == RecipientStatus.SIGNED.value
            for r in workflow.recipients
        )
        
        # Activate next recipient in order if not all signed
        next_signing_link = None
        if all_signed:
            workflow.status = WorkflowStatus.COMPLETED.value
            workflow.completed_at = datetime.utcnow()
        else:
            # Find the next unsigned recipient by order
            sorted_recipients = sorted(workflow.recipients, key=lambda r: r.order)
            for next_r in sorted_recipients:
                if next_r.status in [
                    RecipientStatus.PENDING.value,
                ]:
                    link_data = WorkflowService._generate_signing_token_for_recipient(
                        db, next_r, workflow
                    )
                    next_signing_link = link_data
                    break
        
        # Create audit log
        audit_log = AuditLog(
            user_id=None,
            workflow_id=workflow.id,
            action="document_signed",
            details={
                "recipient_id": recipient.id,
                "recipient_email": recipient.email,
                "signed_filename": signed_filename
            },
            ip_address=ip_address
        )
        db.add(audit_log)
        
        db.commit()
        
        return {
            "success": True,
            "workflow_completed": all_signed,
            "sender_email": owner.email,
            "sender_name": owner.full_name,
            "recipient_name": recipient.name,
            "document_name": document.original_filename,
            "signed_filename": signed_filename,
            "next_signing_link": next_signing_link
        }
    
    @staticmethod
    def add_recipient(
        db: Session,
        workflow_id: int,
        user_id: int,
        recipient_data: RecipientCreate
    ) -> WorkflowRecipient:
        """Add a recipient to a workflow"""
        workflow = WorkflowService.get_workflow(db, workflow_id, user_id)
        if not workflow:
            raise ValueError("Workflow not found")
        
        if workflow.status != WorkflowStatus.DRAFT.value:
            raise ValueError("Cannot add recipients to non-draft workflow")
        
        recipient = WorkflowRecipient(
            workflow_id=workflow_id,
            email=recipient_data.email,
            name=recipient_data.name,
            order=recipient_data.order
        )
        db.add(recipient)
        db.commit()
        db.refresh(recipient)
        
        return recipient
    
    @staticmethod
    def remove_recipient(
        db: Session,
        workflow_id: int,
        recipient_id: int,
        user_id: int
    ) -> bool:
        """Remove a recipient from a workflow"""
        workflow = WorkflowService.get_workflow(db, workflow_id, user_id)
        if not workflow:
            return False
        
        if workflow.status != WorkflowStatus.DRAFT.value:
            raise ValueError("Cannot remove recipients from non-draft workflow")
        
        recipient = db.query(WorkflowRecipient).filter(
            WorkflowRecipient.id == recipient_id,
            WorkflowRecipient.workflow_id == workflow_id
        ).first()
        
        if not recipient:
            return False
        
        db.delete(recipient)
        db.commit()
        return True
    
    @staticmethod
    def get_signed_document(db: Session, workflow_id: int, user_id: int) -> Optional[tuple]:
        """Get the signed document for a completed workflow"""
        workflow = WorkflowService.get_workflow(db, workflow_id, user_id)
        if not workflow:
            return None
        
        if workflow.status != WorkflowStatus.COMPLETED.value:
            return None
        
        # Find the signed document
        document = workflow.document
        last_recipient = sorted(workflow.recipients, key=lambda r: r.signed_at or datetime.min)[-1]
        signed_filename = f"signed_{workflow.id}_{last_recipient.id}_{document.filename}"
        signed_path = os.path.join(SIGNED_DOCUMENTS_DIR, signed_filename)
        
        if not os.path.exists(signed_path):
            return None
        
        with open(signed_path, "rb") as f:
            content = f.read()
        
        return content, f"signed_{document.original_filename}"
