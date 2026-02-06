from pydantic import BaseModel
from typing import Optional, List, Literal


class TextField(BaseModel):
    """Model for a text field to be added to the document"""
    text: str
    page_number: int = 1  # 1-indexed page number
    x_position: float
    y_position: float
    font_size: float = 12
    font_name: str = "Helvetica"
    font_color: str = "black"  # black, red, blue, green, or hex color
    bold: bool = False
    italic: bool = False
    max_width: Optional[float] = None  # For text wrapping


class DocumentTag(BaseModel):
    """Model for a document tag/placeholder"""
    tag_id: str  # Unique identifier for the tag
    tag_type: Literal["text", "signature", "date", "initial"]  # Type of tag
    label: str  # Display label for the tag (e.g., "Full Name", "Signature")
    page_number: int = 1  # 1-indexed page number
    x_position: float  # X coordinate
    y_position: float  # Y coordinate
    width: float = 200  # Width of the tag area
    height: float = 30  # Height of the tag area
    required: bool = True  # Whether this field is required
    placeholder: Optional[str] = None  # Placeholder text to display


class DetectedTag(BaseModel):
    """Model for a detected tag in a document"""
    tag_id: str
    tag_type: str
    label: str
    page_number: int
    x_position: float
    y_position: float
    width: float
    height: float
    required: bool
    placeholder: Optional[str] = None


class TaggedDocumentResponse(BaseModel):
    """Response model for a tagged document"""
    success: bool
    message: str
    filename: Optional[str] = None
    tags_added: int = 0
    tags: List[DocumentTag] = []


class DetectTagsResponse(BaseModel):
    """Response model for detected tags in a document"""
    success: bool
    message: str
    tags: List[DetectedTag] = []
    total_pages: int = 0


class SignatureRequest(BaseModel):
    """Request model for signature placement"""
    signer_name: str
    page_number: int = 1  # 1-indexed page number
    x_position: float = 100  # X coordinate for signature placement
    y_position: float = 100  # Y coordinate for signature placement
    width: float = 200  # Width of signature
    height: float = 50  # Height of signature


class SignatureResponse(BaseModel):
    """Response model for signed document"""
    success: bool
    message: str
    signed_filename: Optional[str] = None


class SealedDocumentResponse(BaseModel):
    """Response model for sealed document"""
    success: bool
    message: str
    signed_filename: Optional[str] = None
    is_sealed: bool = False
    certificate_info: Optional[dict] = None


class TextFieldsRequest(BaseModel):
    """Request model for adding multiple text fields"""
    text_fields: List[TextField]


class DocumentAnnotationResponse(BaseModel):
    """Response model for document with annotations"""
    success: bool
    message: str
    filename: Optional[str] = None
    fields_added: int = 0
