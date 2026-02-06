"""
Document Tagging Service

This service handles:
1. Adding tags (placeholders) to PDF documents for text fields and signatures
2. Detecting/extracting tags from tagged PDF documents
3. Tags are embedded as invisible annotations that can be detected by the frontend
"""

import io
import json
import re
from typing import List, Dict, Tuple, Optional
from PyPDF2 import PdfReader, PdfWriter
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib.colors import Color, HexColor
from reportlab.lib.utils import ImageReader


# Tag marker format: {{TAG:type:id:label:required:placeholder}}
TAG_PATTERN = r'\{\{TAG:([^:]+):([^:]+):([^:]+):([^:]+):([^}]*)\}\}'

# Visual tag colors
TAG_COLORS = {
    "text": HexColor("#E3F2FD"),      # Light blue
    "signature": HexColor("#FFF3E0"),  # Light orange
    "date": HexColor("#E8F5E9"),       # Light green
    "initial": HexColor("#FCE4EC"),    # Light pink
}

TAG_BORDER_COLORS = {
    "text": HexColor("#1976D2"),       # Blue
    "signature": HexColor("#E65100"),  # Orange
    "date": HexColor("#388E3C"),       # Green
    "initial": HexColor("#C2185B"),    # Pink
}


class TaggingService:
    """Service for tagging PDF documents with form field placeholders"""

    def __init__(self):
        self.output_dir = "tagged_documents"

    def add_tags_to_pdf(
        self,
        pdf_data: bytes,
        tags: List[Dict],
    ) -> Tuple[bytes, str, List[Dict]]:
        """
        Add visual tags to a PDF document.
        
        Args:
            pdf_data: The original PDF as bytes
            tags: List of tag dictionaries with:
                - tag_id: Unique identifier
                - tag_type: "text", "signature", "date", or "initial"
                - label: Display label
                - page_number: 1-indexed page number
                - x_position: X coordinate
                - y_position: Y coordinate
                - width: Tag width (default 200)
                - height: Tag height (default 30)
                - required: Whether field is required
                - placeholder: Optional placeholder text
        
        Returns:
            Tuple of (tagged_pdf_bytes, output_filename, processed_tags)
        """
        # Read the original PDF
        pdf_reader = PdfReader(io.BytesIO(pdf_data))
        pdf_writer = PdfWriter()
        
        processed_tags = []
        
        # Group tags by page
        tags_by_page = {}
        for tag in tags:
            page_num = tag.get("page_number", 1)
            if page_num not in tags_by_page:
                tags_by_page[page_num] = []
            tags_by_page[page_num].append(tag)
        
        # Process each page
        for page_num in range(len(pdf_reader.pages)):
            page = pdf_reader.pages[page_num]
            page_width = float(page.mediabox.width)
            page_height = float(page.mediabox.height)
            
            # Create overlay with tags for this page
            page_tags = tags_by_page.get(page_num + 1, [])
            
            if page_tags:
                overlay_pdf = self._create_tag_overlay(
                    page_width, page_height, page_tags
                )
                overlay_reader = PdfReader(io.BytesIO(overlay_pdf))
                overlay_page = overlay_reader.pages[0]
                
                # Merge the overlay onto the original page
                page.merge_page(overlay_page)
                
                # Add processed tags
                for tag in page_tags:
                    processed_tags.append({
                        **tag,
                        "page_number": page_num + 1,
                    })
            
            pdf_writer.add_page(page)
        
        # Add metadata with tag information for detection
        metadata = {
            "/DocumentTags": json.dumps(processed_tags),
            "/TagVersion": "1.0",
        }
        pdf_writer.add_metadata(metadata)
        
        # Write the tagged PDF
        output_buffer = io.BytesIO()
        pdf_writer.write(output_buffer)
        output_buffer.seek(0)
        
        output_filename = "tagged_document.pdf"
        
        return output_buffer.getvalue(), output_filename, processed_tags

    def _create_tag_overlay(
        self,
        page_width: float,
        page_height: float,
        tags: List[Dict],
    ) -> bytes:
        """Create a PDF overlay with visual tag placeholders"""
        buffer = io.BytesIO()
        c = canvas.Canvas(buffer, pagesize=(page_width, page_height))
        
        for tag in tags:
            tag_type = tag.get("tag_type", "text")
            tag_id = tag.get("tag_id", "")
            label = tag.get("label", "Field")
            x = tag.get("x_position", 100)
            y = tag.get("y_position", 100)
            width = tag.get("width", 200)
            height = tag.get("height", 30)
            required = tag.get("required", True)
            placeholder = tag.get("placeholder", "")
            
            # Get colors for this tag type
            fill_color = TAG_COLORS.get(tag_type, TAG_COLORS["text"])
            border_color = TAG_BORDER_COLORS.get(tag_type, TAG_BORDER_COLORS["text"])
            
            # Draw the tag background
            c.setFillColor(fill_color)
            c.setStrokeColor(border_color)
            c.setLineWidth(1.5)
            c.roundRect(x, y, width, height, 4, fill=1, stroke=1)
            
            # Draw dashed border to indicate it's a placeholder
            c.setDash([3, 3])
            c.setStrokeColor(border_color)
            c.roundRect(x, y, width, height, 4, fill=0, stroke=1)
            c.setDash([])
            
            # Add icon based on tag type
            icon_x = x + 8
            icon_y = y + height / 2 - 5
            
            c.setFillColor(border_color)
            if tag_type == "signature":
                # Draw pen icon (simplified)
                c.setFont("Helvetica", 10)
                c.drawString(icon_x, icon_y, "✍")
            elif tag_type == "date":
                c.setFont("Helvetica", 10)
                c.drawString(icon_x, icon_y, "📅")
            elif tag_type == "initial":
                c.setFont("Helvetica-Bold", 8)
                c.drawString(icon_x, icon_y, "INI")
            else:
                c.setFont("Helvetica", 10)
                c.drawString(icon_x, icon_y, "T")
            
            # Add label text
            text_x = x + 25
            text_y = y + height / 2 - 4
            
            c.setFillColor(HexColor("#333333"))
            c.setFont("Helvetica-Bold" if required else "Helvetica", 9)
            
            display_text = label
            if placeholder:
                display_text = f"{label}: {placeholder}"
            if required:
                display_text += " *"
            
            # Truncate if too long
            max_chars = int((width - 30) / 5)
            if len(display_text) > max_chars:
                display_text = display_text[:max_chars-3] + "..."
            
            c.drawString(text_x, text_y, display_text)
            
            # Add hidden marker text (very small, same color as background)
            # This embeds the tag data in the PDF for detection
            marker = f"{{{{TAG:{tag_type}:{tag_id}:{label}:{required}:{placeholder}}}}}"
            c.setFillColor(fill_color)  # Same as background (invisible)
            c.setFont("Helvetica", 1)  # Very small
            c.drawString(x + 2, y + 2, marker)
        
        c.save()
        buffer.seek(0)
        return buffer.getvalue()

    def detect_tags_from_pdf(
        self,
        pdf_data: bytes,
    ) -> Tuple[List[Dict], int]:
        """
        Detect tags from a tagged PDF document.
        
        This method tries multiple approaches:
        1. Read tags from PDF metadata (preferred)
        2. Extract text and search for tag markers
        
        Args:
            pdf_data: The PDF document as bytes
        
        Returns:
            Tuple of (list of detected tags, total pages)
        """
        pdf_reader = PdfReader(io.BytesIO(pdf_data))
        total_pages = len(pdf_reader.pages)
        
        # Try to get tags from metadata first
        metadata = pdf_reader.metadata
        if metadata and "/DocumentTags" in metadata:
            try:
                tags_json = metadata["/DocumentTags"]
                tags = json.loads(tags_json)
                return tags, total_pages
            except (json.JSONDecodeError, TypeError):
                pass
        
        # Fall back to text extraction and pattern matching
        detected_tags = []
        
        for page_num in range(total_pages):
            page = pdf_reader.pages[page_num]
            text = page.extract_text() or ""
            
            # Find all tag markers
            matches = re.finditer(TAG_PATTERN, text)
            
            for match in matches:
                tag_type, tag_id, label, required, placeholder = match.groups()
                
                # We found a tag, but we don't have exact position from text extraction
                # The position would need to come from the visual layout
                detected_tags.append({
                    "tag_id": tag_id,
                    "tag_type": tag_type,
                    "label": label,
                    "page_number": page_num + 1,
                    "x_position": 100,  # Default - should be refined
                    "y_position": 100,  # Default - should be refined
                    "width": 200,
                    "height": 30 if tag_type != "signature" else 50,
                    "required": required.lower() == "true",
                    "placeholder": placeholder if placeholder else None,
                })
        
        return detected_tags, total_pages

    def fill_tagged_document(
        self,
        pdf_data: bytes,
        field_values: Dict[str, str],
        signature_data: Optional[Dict] = None,
    ) -> Tuple[bytes, str]:
        """
        Fill a tagged document with provided values.
        
        Args:
            pdf_data: The tagged PDF document
            field_values: Dictionary mapping tag_id to field value
            signature_data: Optional dict with signature info:
                - tag_id: The signature tag to fill
                - signer_name: Name of signer
                - signature_image: Optional signature image bytes
        
        Returns:
            Tuple of (filled_pdf_bytes, output_filename)
        """
        # First detect the tags
        tags, _ = self.detect_tags_from_pdf(pdf_data)
        
        # Read the PDF
        pdf_reader = PdfReader(io.BytesIO(pdf_data))
        pdf_writer = PdfWriter()
        
        # Group tags by page
        tags_by_page = {}
        for tag in tags:
            page_num = tag.get("page_number", 1)
            if page_num not in tags_by_page:
                tags_by_page[page_num] = []
            tags_by_page[page_num].append(tag)
        
        # Process each page
        for page_num in range(len(pdf_reader.pages)):
            page = pdf_reader.pages[page_num]
            page_width = float(page.mediabox.width)
            page_height = float(page.mediabox.height)
            
            page_tags = tags_by_page.get(page_num + 1, [])
            
            if page_tags:
                # Create overlay with filled values
                overlay_pdf = self._create_fill_overlay(
                    page_width, page_height, page_tags, 
                    field_values, signature_data
                )
                overlay_reader = PdfReader(io.BytesIO(overlay_pdf))
                overlay_page = overlay_reader.pages[0]
                
                page.merge_page(overlay_page)
            
            pdf_writer.add_page(page)
        
        # Remove tag metadata from filled document
        pdf_writer.add_metadata({"/DocumentTags": "", "/TagVersion": ""})
        
        output_buffer = io.BytesIO()
        pdf_writer.write(output_buffer)
        output_buffer.seek(0)
        
        return output_buffer.getvalue(), "filled_document.pdf"

    def _create_fill_overlay(
        self,
        page_width: float,
        page_height: float,
        tags: List[Dict],
        field_values: Dict[str, str],
        signature_data: Optional[Dict],
    ) -> bytes:
        """Create overlay with filled field values"""
        buffer = io.BytesIO()
        c = canvas.Canvas(buffer, pagesize=(page_width, page_height))
        
        for tag in tags:
            tag_id = tag.get("tag_id", "")
            tag_type = tag.get("tag_type", "text")
            x = tag.get("x_position", 100)
            y = tag.get("y_position", 100)
            width = tag.get("width", 200)
            height = tag.get("height", 30)
            
            # Cover the original tag with white
            c.setFillColor(HexColor("#FFFFFF"))
            c.setStrokeColor(HexColor("#FFFFFF"))
            c.roundRect(x - 1, y - 1, width + 2, height + 2, 4, fill=1, stroke=1)
            
            if tag_type == "signature" and signature_data and signature_data.get("tag_id") == tag_id:
                # Draw signature
                signer_name = signature_data.get("signer_name", "")
                sig_image = signature_data.get("signature_image")
                
                if sig_image:
                    # Draw signature image
                    try:
                        img = ImageReader(io.BytesIO(sig_image))
                        c.drawImage(img, x + 5, y + 5, width - 10, height - 10, 
                                   preserveAspectRatio=True, mask='auto')
                    except Exception:
                        # Fall back to text
                        self._draw_text_signature(c, signer_name, x, y, width, height)
                else:
                    # Draw text signature
                    self._draw_text_signature(c, signer_name, x, y, width, height)
                    
            elif tag_id in field_values:
                # Draw text value
                value = field_values[tag_id]
                c.setFillColor(HexColor("#000000"))
                c.setFont("Helvetica", 11)
                
                # Center text vertically
                text_y = y + height / 2 - 4
                c.drawString(x + 5, text_y, value[:int(width / 6)])  # Truncate if needed
        
        c.save()
        buffer.seek(0)
        return buffer.getvalue()

    def _draw_text_signature(
        self, c: canvas.Canvas, name: str, x: float, y: float, 
        width: float, height: float
    ):
        """Draw a text-based signature"""
        from datetime import datetime
        
        # Draw signature line
        c.setStrokeColor(HexColor("#333333"))
        c.setLineWidth(0.5)
        c.line(x + 5, y + 15, x + width - 5, y + 15)
        
        # Draw name in cursive-like font
        c.setFillColor(HexColor("#1a237e"))
        c.setFont("Helvetica-Oblique", 14)
        c.drawString(x + 10, y + 20, name)
        
        # Draw date
        c.setFont("Helvetica", 8)
        c.setFillColor(HexColor("#666666"))
        date_str = datetime.now().strftime("%Y-%m-%d %H:%M")
        c.drawString(x + 10, y + 5, f"Signed: {date_str}")


# Singleton instance
tagging_service = TaggingService()
