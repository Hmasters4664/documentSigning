import io
import os
import ntplib
from datetime import datetime, timezone
from typing import Optional, List
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter
from reportlab.lib.colors import black, red, blue, green, HexColor, Color
from PyPDF2 import PdfReader, PdfWriter
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.hazmat.backends import default_backend


# NTP Servers (Google's public NTP servers)
NTP_SERVERS = [
    "time.google.com",
    "time1.google.com",
    "time2.google.com",
    "time3.google.com",
    "time4.google.com",
]


def get_ntp_time() -> datetime:
    """
    Fetch accurate time from Google's NTP servers.
    
    Tries multiple NTP servers in order and falls back to local system time
    if all servers are unreachable.
    
    Returns:
        datetime: UTC datetime from NTP server, or local UTC time as fallback
    """
    ntp_client = ntplib.NTPClient()
    
    for server in NTP_SERVERS:
        try:
            response = ntp_client.request(server, version=3, timeout=5)
            # Convert NTP time to datetime (NTP returns Unix timestamp)
            ntp_datetime = datetime.fromtimestamp(response.tx_time, tz=timezone.utc)
            print(f"Successfully fetched time from NTP server: {server}")
            return ntp_datetime
        except (ntplib.NTPException, OSError) as e:
            print(f"Failed to fetch time from {server}: {e}")
            continue
    
    # Fallback to local system time if all NTP servers fail
    print("Warning: All NTP servers unreachable, using local system time")
    return datetime.now(timezone.utc)


def parse_color(color_str: str) -> Color:
    """Parse color string to reportlab Color object"""
    color_map = {
        "black": black,
        "red": red,
        "blue": blue,
        "green": green,
    }
    if color_str.lower() in color_map:
        return color_map[color_str.lower()]
    elif color_str.startswith("#"):
        return HexColor(color_str)
    else:
        return black


class SignatureService:
    """Service for applying digital signatures to PDF documents"""

    def __init__(self, output_dir: str = "signed_documents"):
        self.output_dir = output_dir
        os.makedirs(output_dir, exist_ok=True)

    def create_text_signature(
        self,
        signer_name: str,
        width: float,
        height: float
    ) -> io.BytesIO:
        """
        Create a signature overlay using text (signer's name)
        """
        packet = io.BytesIO()
        c = canvas.Canvas(packet, pagesize=(width, height))
        
        # Set font and size
        font_size = min(height * 0.6, 24)
        c.setFont("Helvetica-BoldOblique", font_size)
        c.setFillColor(black)
        
        # Draw the signature text
        text_width = c.stringWidth(signer_name, "Helvetica-BoldOblique", font_size)
        x_offset = (width - text_width) / 2
        y_offset = height * 0.3
        
        c.drawString(x_offset, y_offset, signer_name)
        
        # Add timestamp below signature (using NTP time for accuracy)
        ntp_time = get_ntp_time()
        timestamp = ntp_time.strftime("%Y-%m-%d %H:%M:%S")
        c.setFont("Helvetica", 8)
        timestamp_width = c.stringWidth(timestamp, "Helvetica", 8)
        c.drawString((width - timestamp_width) / 2, 5, timestamp)
        
        c.save()
        packet.seek(0)
        return packet

    def create_image_signature(
        self,
        image_data: bytes,
        width: float,
        height: float,
        signer_name: str
    ) -> io.BytesIO:
        """
        Create a signature overlay using an uploaded image
        """
        # Process the image
        img = Image.open(io.BytesIO(image_data))
        
        # Convert to RGBA if necessary
        if img.mode != 'RGBA':
            img = img.convert('RGBA')
        
        # Resize image to fit within the specified dimensions while maintaining aspect ratio
        img.thumbnail((int(width), int(height - 15)), Image.Resampling.LANCZOS)
        
        # Create a temporary file for the image
        temp_img = io.BytesIO()
        img.save(temp_img, format='PNG')
        temp_img.seek(0)
        
        # Create PDF with the signature image
        packet = io.BytesIO()
        c = canvas.Canvas(packet, pagesize=(width, height))
        
        # Draw the signature image
        from reportlab.lib.utils import ImageReader
        img_reader = ImageReader(temp_img)
        img_width, img_height = img.size
        x_offset = (width - img_width) / 2
        y_offset = 15
        c.drawImage(img_reader, x_offset, y_offset, img_width, img_height, mask='auto')
        
        # Add signer name and timestamp below (using NTP time for accuracy)
        ntp_time = get_ntp_time()
        timestamp = f"{signer_name} - {ntp_time.strftime('%Y-%m-%d %H:%M:%S')}"
        c.setFont("Helvetica", 6)
        timestamp_width = c.stringWidth(timestamp, "Helvetica", 6)
        c.drawString((width - timestamp_width) / 2, 3, timestamp)
        
        c.save()
        packet.seek(0)
        return packet

    def apply_signature_to_pdf(
        self,
        pdf_data: bytes,
        signer_name: str,
        page_number: int,
        x_position: float,
        y_position: float,
        width: float = 200,
        height: float = 50,
        signature_image: Optional[bytes] = None
    ) -> tuple[bytes, str]:
        """
        Apply a signature to a specific page and position in a PDF document
        
        Args:
            pdf_data: The PDF file content as bytes
            signer_name: Name of the signer
            page_number: Page number (1-indexed) where signature should be placed
            x_position: X coordinate for signature placement
            y_position: Y coordinate for signature placement
            width: Width of the signature area
            height: Height of the signature area
            signature_image: Optional signature image bytes
            
        Returns:
            Tuple of (signed PDF bytes, output filename)
        """
        # Read the original PDF
        pdf_reader = PdfReader(io.BytesIO(pdf_data))
        pdf_writer = PdfWriter()
        
        # Validate page number
        total_pages = len(pdf_reader.pages)
        if page_number < 1 or page_number > total_pages:
            raise ValueError(f"Invalid page number. PDF has {total_pages} pages.")
        
        # Create signature overlay
        if signature_image:
            signature_packet = self.create_image_signature(
                signature_image, width, height, signer_name
            )
        else:
            signature_packet = self.create_text_signature(signer_name, width, height)
        
        # Read the signature overlay as a PDF
        signature_pdf = PdfReader(signature_packet)
        signature_page = signature_pdf.pages[0]
        
        # Process each page
        for i, page in enumerate(pdf_reader.pages):
            if i == page_number - 1:  # Apply signature to the specified page
                # Get page dimensions
                page_width = float(page.mediabox.width)
                page_height = float(page.mediabox.height)
                
                # Create a full-page overlay with the signature positioned correctly
                overlay_packet = io.BytesIO()
                overlay_canvas = canvas.Canvas(overlay_packet, pagesize=(page_width, page_height))
                
                # Create the signature content
                if signature_image:
                    sig_packet = self.create_image_signature(
                        signature_image, width, height, signer_name
                    )
                else:
                    sig_packet = self.create_text_signature(signer_name, width, height)
                
                # Read as image and place at correct position
                sig_pdf = PdfReader(sig_packet)
                
                overlay_canvas.save()
                overlay_packet.seek(0)
                
                # Create overlay PDF with correct positioning
                positioned_overlay = io.BytesIO()
                positioned_canvas = canvas.Canvas(positioned_overlay, pagesize=(page_width, page_height))
                
                # Draw signature elements at the specified position
                if signature_image:
                    img = Image.open(io.BytesIO(signature_image))
                    if img.mode != 'RGBA':
                        img = img.convert('RGBA')
                    img.thumbnail((int(width), int(height - 15)), Image.Resampling.LANCZOS)
                    
                    temp_img = io.BytesIO()
                    img.save(temp_img, format='PNG')
                    temp_img.seek(0)
                    
                    from reportlab.lib.utils import ImageReader
                    img_reader = ImageReader(temp_img)
                    img_width, img_height = img.size
                    positioned_canvas.drawImage(
                        img_reader, 
                        x_position + (width - img_width) / 2, 
                        y_position + 15, 
                        img_width, 
                        img_height, 
                        mask='auto'
                    )
                    
                    # Add signer name and timestamp (using NTP time for accuracy)
                    ntp_time = get_ntp_time()
                    timestamp = f"{signer_name} - {ntp_time.strftime('%Y-%m-%d %H:%M:%S')}"
                    positioned_canvas.setFont("Helvetica", 6)
                    timestamp_width = positioned_canvas.stringWidth(timestamp, "Helvetica", 6)
                    positioned_canvas.drawString(
                        x_position + (width - timestamp_width) / 2, 
                        y_position + 3, 
                        timestamp
                    )
                else:
                    # Text signature
                    font_size = min(height * 0.6, 24)
                    positioned_canvas.setFont("Helvetica-BoldOblique", font_size)
                    positioned_canvas.setFillColor(black)
                    
                    text_width = positioned_canvas.stringWidth(signer_name, "Helvetica-BoldOblique", font_size)
                    positioned_canvas.drawString(
                        x_position + (width - text_width) / 2, 
                        y_position + height * 0.3, 
                        signer_name
                    )
                    
                    # Add timestamp (using NTP time for accuracy)
                    ntp_time = get_ntp_time()
                    timestamp = ntp_time.strftime("%Y-%m-%d %H:%M:%S")
                    positioned_canvas.setFont("Helvetica", 8)
                    timestamp_width = positioned_canvas.stringWidth(timestamp, "Helvetica", 8)
                    positioned_canvas.drawString(
                        x_position + (width - timestamp_width) / 2, 
                        y_position + 5, 
                        timestamp
                    )
                
                positioned_canvas.save()
                positioned_overlay.seek(0)
                
                # Merge the overlay with the page
                overlay_pdf = PdfReader(positioned_overlay)
                page.merge_page(overlay_pdf.pages[0])
            
            pdf_writer.add_page(page)
        
        # Write the signed PDF to bytes
        output_buffer = io.BytesIO()
        pdf_writer.write(output_buffer)
        output_buffer.seek(0)
        
        # Generate output filename (using NTP time for consistency)
        ntp_time = get_ntp_time()
        timestamp = ntp_time.strftime("%Y%m%d_%H%M%S")
        output_filename = f"signed_{timestamp}.pdf"
        
        return output_buffer.getvalue(), output_filename

    def add_text_fields_to_pdf(
        self,
        pdf_data: bytes,
        text_fields: List[dict]
    ) -> tuple[bytes, str]:
        """
        Add multiple text fields to a PDF document.
        
        Args:
            pdf_data: The PDF file content as bytes
            text_fields: List of text field dictionaries with:
                - text: The text content
                - page_number: Page number (1-indexed)
                - x_position: X coordinate
                - y_position: Y coordinate
                - font_size: Font size (default: 12)
                - font_name: Font name (default: Helvetica)
                - font_color: Color name or hex (default: black)
                - bold: Boolean for bold text
                - italic: Boolean for italic text
                - max_width: Optional max width for text wrapping
                
        Returns:
            Tuple of (modified PDF bytes, output filename)
        """
        # Read the original PDF
        pdf_reader = PdfReader(io.BytesIO(pdf_data))
        pdf_writer = PdfWriter()
        total_pages = len(pdf_reader.pages)
        
        # Group text fields by page
        fields_by_page = {}
        for field in text_fields:
            page_num = field.get("page_number", 1)
            if page_num < 1 or page_num > total_pages:
                raise ValueError(f"Invalid page number {page_num}. PDF has {total_pages} pages.")
            if page_num not in fields_by_page:
                fields_by_page[page_num] = []
            fields_by_page[page_num].append(field)
        
        # Process each page
        for i, page in enumerate(pdf_reader.pages):
            page_num = i + 1
            
            if page_num in fields_by_page:
                # Get page dimensions
                page_width = float(page.mediabox.width)
                page_height = float(page.mediabox.height)
                
                # Create overlay with text fields
                overlay_packet = io.BytesIO()
                overlay_canvas = canvas.Canvas(overlay_packet, pagesize=(page_width, page_height))
                
                for field in fields_by_page[page_num]:
                    text = field.get("text", "")
                    x_pos = field.get("x_position", 100)
                    y_pos = field.get("y_position", 100)
                    font_size = field.get("font_size", 12)
                    font_name = field.get("font_name", "Helvetica")
                    font_color = field.get("font_color", "black")
                    bold = field.get("bold", False)
                    italic = field.get("italic", False)
                    max_width = field.get("max_width")
                    
                    # Build font name with style
                    if bold and italic:
                        font_name = f"{font_name}-BoldOblique"
                    elif bold:
                        font_name = f"{font_name}-Bold"
                    elif italic:
                        font_name = f"{font_name}-Oblique"
                    
                    # Set font and color
                    try:
                        overlay_canvas.setFont(font_name, font_size)
                    except:
                        overlay_canvas.setFont("Helvetica", font_size)
                    
                    overlay_canvas.setFillColor(parse_color(font_color))
                    
                    # Draw text (with optional wrapping)
                    if max_width and len(text) * font_size * 0.5 > max_width:
                        # Simple text wrapping
                        words = text.split()
                        lines = []
                        current_line = ""
                        for word in words:
                            test_line = f"{current_line} {word}".strip()
                            if overlay_canvas.stringWidth(test_line, font_name, font_size) <= max_width:
                                current_line = test_line
                            else:
                                if current_line:
                                    lines.append(current_line)
                                current_line = word
                        if current_line:
                            lines.append(current_line)
                        
                        # Draw wrapped lines
                        line_height = font_size * 1.2
                        for j, line in enumerate(lines):
                            overlay_canvas.drawString(x_pos, y_pos - (j * line_height), line)
                    else:
                        overlay_canvas.drawString(x_pos, y_pos, text)
                
                overlay_canvas.save()
                overlay_packet.seek(0)
                
                # Merge the overlay with the page
                overlay_pdf = PdfReader(overlay_packet)
                page.merge_page(overlay_pdf.pages[0])
            
            pdf_writer.add_page(page)
        
        # Write the modified PDF to bytes
        output_buffer = io.BytesIO()
        pdf_writer.write(output_buffer)
        output_buffer.seek(0)
        
        # Generate output filename (using NTP time for consistency)
        ntp_time = get_ntp_time()
        timestamp = ntp_time.strftime("%Y%m%d_%H%M%S")
        output_filename = f"annotated_{timestamp}.pdf"
        
        return output_buffer.getvalue(), output_filename

    def apply_signature_with_text_fields(
        self,
        pdf_data: bytes,
        signer_name: str,
        page_number: int,
        x_position: float,
        y_position: float,
        text_fields: List[dict],
        width: float = 200,
        height: float = 50,
        signature_image: Optional[bytes] = None
    ) -> tuple[bytes, str]:
        """
        Apply text fields and signature to a PDF document.
        
        Args:
            pdf_data: The PDF file content as bytes
            signer_name: Name of the signer
            page_number: Page number for signature (1-indexed)
            x_position: X coordinate for signature
            y_position: Y coordinate for signature
            text_fields: List of text field dictionaries
            width: Width of signature area
            height: Height of signature area
            signature_image: Optional signature image bytes
            
        Returns:
            Tuple of (signed PDF bytes, output filename)
        """
        # First add text fields if any
        if text_fields:
            pdf_data, _ = self.add_text_fields_to_pdf(pdf_data, text_fields)
        
        # Then apply signature
        return self.apply_signature_to_pdf(
            pdf_data=pdf_data,
            signer_name=signer_name,
            page_number=page_number,
            x_position=x_position,
            y_position=y_position,
            width=width,
            height=height,
            signature_image=signature_image
        )

    def generate_signature_preview(
        self,
        signer_name: str,
        width: float = 200,
        height: float = 50,
        signature_image: Optional[bytes] = None
    ) -> bytes:
        """
        Generate a preview image of the signature.
        
        Args:
            signer_name: Name of the signer
            width: Width of signature area
            height: Height of signature area
            signature_image: Optional signature image bytes
            
        Returns:
            PNG image bytes of the signature preview
        """
        # Create signature overlay
        if signature_image:
            signature_packet = self.create_image_signature(
                signature_image, width, height, signer_name
            )
        else:
            signature_packet = self.create_text_signature(signer_name, width, height)
        
        # Convert PDF to image using reportlab
        # Read the signature PDF
        sig_pdf = PdfReader(signature_packet)
        
        # Create an image from the signature
        from reportlab.graphics import renderPM
        from reportlab.graphics.shapes import Drawing, String, Image as RLImage
        
        # Create a drawing
        d = Drawing(width, height)
        
        if signature_image:
            # Process image
            img = Image.open(io.BytesIO(signature_image))
            if img.mode != 'RGBA':
                img = img.convert('RGBA')
            img.thumbnail((int(width), int(height - 15)), Image.Resampling.LANCZOS)
            
            # Create white background
            background = Image.new('RGBA', (int(width), int(height)), (255, 255, 255, 255))
            
            # Paste signature image centered
            img_width, img_height = img.size
            x_offset = (int(width) - img_width) // 2
            y_offset = (int(height) - img_height - 15) // 2 + 15
            background.paste(img, (x_offset, y_offset), img)
            
            # Add text (using NTP time for accuracy)
            from PIL import ImageDraw, ImageFont
            draw = ImageDraw.Draw(background)
            ntp_time = get_ntp_time()
            timestamp = f"{signer_name} - {ntp_time.strftime('%Y-%m-%d %H:%M:%S')}"
            try:
                font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 10)
            except:
                font = ImageFont.load_default()
            
            text_bbox = draw.textbbox((0, 0), timestamp, font=font)
            text_width = text_bbox[2] - text_bbox[0]
            draw.text(((int(width) - text_width) // 2, int(height) - 15), timestamp, fill="black", font=font)
            
            # Convert to bytes
            output = io.BytesIO()
            background.save(output, format='PNG')
            output.seek(0)
            return output.getvalue()
        else:
            # Create text signature image
            img = Image.new('RGBA', (int(width), int(height)), (255, 255, 255, 255))
            from PIL import ImageDraw, ImageFont
            draw = ImageDraw.Draw(img)
            
            # Draw signature text
            font_size = min(int(height * 0.5), 24)
            try:
                font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", font_size)
            except:
                font = ImageFont.load_default()
            
            text_bbox = draw.textbbox((0, 0), signer_name, font=font)
            text_width = text_bbox[2] - text_bbox[0]
            text_height = text_bbox[3] - text_bbox[1]
            x_pos = (int(width) - text_width) // 2
            y_pos = (int(height) - text_height) // 2 - 5
            draw.text((x_pos, y_pos), signer_name, fill="black", font=font)
            
            # Draw timestamp (using NTP time for accuracy)
            ntp_time = get_ntp_time()
            timestamp = ntp_time.strftime("%Y-%m-%d %H:%M:%S")
            try:
                small_font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 10)
            except:
                small_font = ImageFont.load_default()
            
            ts_bbox = draw.textbbox((0, 0), timestamp, font=small_font)
            ts_width = ts_bbox[2] - ts_bbox[0]
            draw.text(((int(width) - ts_width) // 2, int(height) - 15), timestamp, fill="gray", font=small_font)
            
            # Convert to bytes
            output = io.BytesIO()
            img.save(output, format='PNG')
            output.seek(0)
            return output.getvalue()

    def save_signed_pdf(self, pdf_data: bytes, filename: str) -> str:
        """Save the signed PDF to the output directory"""
        output_path = os.path.join(self.output_dir, filename)
        with open(output_path, 'wb') as f:
            f.write(pdf_data)
        return output_path

    def apply_digital_seal(
        self,
        pdf_data: bytes,
        p12_path: str,
        passphrase: str,
        signer_name: str,
        reason: str = "Document digitally signed",
        location: str = "Unknown",
        contact: str = ""
    ) -> bytes:
        """
        Apply a cryptographic digital signature to seal the PDF document.
        
        This creates a PAdES-compliant digital signature that:
        - Proves the document hasn't been tampered with
        - Identifies the signer
        - Includes a timestamp
        
        Args:
            pdf_data: The PDF file content as bytes
            p12_path: Path to the PKCS#12 certificate file
            passphrase: Password for the certificate
            signer_name: Name of the signer
            reason: Reason for signing
            location: Location of signing
            contact: Contact information
            
        Returns:
            Digitally sealed PDF bytes
        """
        from endesive.pdf import cms
        
        # Load the PKCS#12 certificate
        with open(p12_path, "rb") as f:
            p12_data = f.read()
        
        private_key, certificate, additional_certs = pkcs12.load_key_and_certificates(
            p12_data, passphrase.encode(), default_backend()
        )
        
        # Get accurate time from Google's NTP server for signing
        ntp_time = get_ntp_time()
        date_str = ntp_time.strftime("D:%Y%m%d%H%M%S+00'00'")
        
        dct = {
            "aligned": 0,
            "sigflags": 3,
            "sigflagsft": 132,
            "sigpage": 0,
            "sigbutton": False,
            "sigfield": "Signature1",
            "auto_sigfield": True,
            "sigandcertify": True,
            "signaturebox": (0, 0, 0, 0),  # Invisible signature
            "signature": signer_name,
            "contact": contact,
            "location": location,
            "signingdate": date_str,
            "reason": reason,
        }
        
        # Create the digital signature using endesive
        # The sign function returns a tuple (datau, datas):
        # - datau: the PDF with signature placeholder
        # - datas: the actual PKCS#7 signature bytes
        datau = cms.sign(
            pdf_data,
            dct,
            private_key,
            certificate,
            additional_certs or [],
            "sha256",
            None  # timestamp URL (optional)
        )
        
        # datau is the complete signed PDF when using newer endesive versions
        # For older versions, it returns a tuple
        
        if isinstance(datau, tuple):
            # Older endesive: returns (prepared_pdf, signature_bytes)
            prepared_pdf, signature_bytes = datau
            return prepared_pdf + signature_bytes
        else:
            # Newer endesive: returns complete signed PDF bytes
            return pdf_data + datau

    def apply_signature_and_seal(
        self,
        pdf_data: bytes,
        signer_name: str,
        page_number: int,
        x_position: float,
        y_position: float,
        p12_path: str,
        passphrase: str,
        width: float = 200,
        height: float = 50,
        signature_image: Optional[bytes] = None,
        reason: str = "Document digitally signed",
        location: str = "Unknown"
    ) -> tuple[bytes, str]:
        """
        Apply a visible signature and then seal the document with a digital certificate.
        
        This combines:
        1. Visual signature (text or image) at the specified location
        2. Cryptographic digital signature to prevent tampering
        
        Args:
            pdf_data: The PDF file content as bytes
            signer_name: Name of the signer
            page_number: Page number (1-indexed) where signature should be placed
            x_position: X coordinate for signature placement
            y_position: Y coordinate for signature placement
            p12_path: Path to the PKCS#12 certificate file
            passphrase: Password for the certificate
            width: Width of the signature area
            height: Height of the signature area
            signature_image: Optional signature image bytes
            reason: Reason for signing
            location: Location of signing
            
        Returns:
            Tuple of (sealed PDF bytes, output filename)
        """
        # First apply the visual signature
        signed_pdf_data, _ = self.apply_signature_to_pdf(
            pdf_data=pdf_data,
            signer_name=signer_name,
            page_number=page_number,
            x_position=x_position,
            y_position=y_position,
            width=width,
            height=height,
            signature_image=signature_image
        )
        
        # Then apply the digital seal
        sealed_pdf_data = self.apply_digital_seal(
            pdf_data=signed_pdf_data,
            p12_path=p12_path,
            passphrase=passphrase,
            signer_name=signer_name,
            reason=reason,
            location=location
        )
        
        # Generate output filename using NTP time for consistency
        ntp_time = get_ntp_time()
        timestamp = ntp_time.strftime("%Y%m%d_%H%M%S")
        output_filename = f"sealed_{timestamp}.pdf"
        
        return sealed_pdf_data, output_filename
