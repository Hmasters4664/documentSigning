"""
Email service for sending notifications
"""
import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Optional, List
from dataclasses import dataclass
import logging

logger = logging.getLogger(__name__)


# Email Configuration
SMTP_HOST = os.getenv("SMTP_HOST", "localhost")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL", "noreply@documentsigning.local")
SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "Document Signing Service")
SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").lower() == "true"

# Base URL for links in emails
BASE_URL = os.getenv("BASE_URL", "http://localhost:5173")


@dataclass
class EmailMessage:
    """Email message data class"""
    to_email: str
    to_name: str
    subject: str
    html_body: str
    text_body: Optional[str] = None


class EmailService:
    """Service class for sending emails"""
    
    def __init__(self):
        self.smtp_host = SMTP_HOST
        self.smtp_port = SMTP_PORT
        self.smtp_user = SMTP_USER
        self.smtp_password = SMTP_PASSWORD
        self.from_email = SMTP_FROM_EMAIL
        self.from_name = SMTP_FROM_NAME
        self.use_tls = SMTP_USE_TLS
    
    def send_email(self, message: EmailMessage) -> bool:
        """Send an email message"""
        try:
            # Create message
            msg = MIMEMultipart("alternative")
            msg["Subject"] = message.subject
            msg["From"] = f"{self.from_name} <{self.from_email}>"
            msg["To"] = f"{message.to_name} <{message.to_email}>"
            
            # Add text and HTML parts
            if message.text_body:
                text_part = MIMEText(message.text_body, "plain")
                msg.attach(text_part)
            
            html_part = MIMEText(message.html_body, "html")
            msg.attach(html_part)
            
            # Send email
            if self.smtp_user and self.smtp_password:
                # Authenticated SMTP
                with smtplib.SMTP(self.smtp_host, self.smtp_port) as server:
                    if self.use_tls:
                        server.starttls()
                    server.login(self.smtp_user, self.smtp_password)
                    server.send_message(msg)
            else:
                # Development mode - log email instead of sending
                logger.info(f"[DEV MODE] Would send email to {message.to_email}: {message.subject}")
                logger.info(f"[DEV MODE] HTML Body: {message.html_body[:500]}...")
                return True
            
            logger.info(f"Email sent to {message.to_email}: {message.subject}")
            return True
        
        except Exception as e:
            logger.error(f"Failed to send email to {message.to_email}: {str(e)}")
            return False
    
    def send_signing_request(
        self,
        recipient_email: str,
        recipient_name: str,
        sender_name: str,
        document_name: str,
        signing_link: str,
        message: Optional[str] = None,
        expires_at: Optional[str] = None
    ) -> bool:
        """Send a document signing request email"""
        subject = f"{sender_name} has sent you a document to sign"
        
        custom_message = ""
        if message:
            custom_message = f"""
            <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
                <p style="margin: 0; color: #555;"><strong>Message from {sender_name}:</strong></p>
                <p style="margin: 10px 0 0 0; color: #333;">{message}</p>
            </div>
            """
        
        expiry_notice = ""
        if expires_at:
            expiry_notice = f"""
            <p style="font-size: 12px; color: #999; margin-top: 20px;">
                This link expires on {expires_at}. Please complete the signing before then.
            </p>
            """
        
        html_body = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin-bottom: 10px;">📄 Document Signing Request</h1>
            </div>
            
            <p>Hello {recipient_name},</p>
            
            <p><strong>{sender_name}</strong> has requested your signature on the following document:</p>
            
            <div style="background-color: #e8f4fd; padding: 15px; border-radius: 5px; margin: 20px 0;">
                <p style="margin: 0; font-weight: bold; color: #1e40af;">📎 {document_name}</p>
            </div>
            
            {custom_message}
            
            <div style="text-align: center; margin: 30px 0;">
                <a href="{signing_link}" 
                   style="background-color: #2563eb; color: white; padding: 15px 30px; 
                          text-decoration: none; border-radius: 5px; font-weight: bold;
                          display: inline-block;">
                    Review & Sign Document
                </a>
            </div>
            
            <p style="font-size: 13px; color: #666;">
                If the button doesn't work, copy and paste this link into your browser:<br>
                <a href="{signing_link}" style="color: #2563eb; word-break: break-all;">{signing_link}</a>
            </p>
            
            {expiry_notice}
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
            
            <p style="font-size: 12px; color: #999; text-align: center;">
                This email was sent by Document Signing Service on behalf of {sender_name}.<br>
                If you believe you received this email in error, please ignore it.
            </p>
        </body>
        </html>
        """
        
        text_body = f"""
Hello {recipient_name},

{sender_name} has requested your signature on the following document:

Document: {document_name}

{f"Message: {message}" if message else ""}

Click the link below to review and sign the document:
{signing_link}

{f"This link expires on {expires_at}." if expires_at else ""}

---
This email was sent by Document Signing Service on behalf of {sender_name}.
        """
        
        email_msg = EmailMessage(
            to_email=recipient_email,
            to_name=recipient_name,
            subject=subject,
            html_body=html_body,
            text_body=text_body
        )
        
        return self.send_email(email_msg)
    
    def send_signing_completed_notification(
        self,
        owner_email: str,
        owner_name: str,
        signer_name: str,
        document_name: str,
        workflow_completed: bool = False,
        view_link: Optional[str] = None
    ) -> bool:
        """Send notification when a document has been signed"""
        if workflow_completed:
            subject = f"All signatures collected - {document_name}"
            status_message = "All required signatures have been collected!"
            status_color = "#10b981"  # Green
        else:
            subject = f"{signer_name} has signed {document_name}"
            status_message = f"{signer_name} has signed the document."
            status_color = "#2563eb"  # Blue
        
        view_button = ""
        if view_link:
            view_button = f"""
            <div style="text-align: center; margin: 30px 0;">
                <a href="{view_link}" 
                   style="background-color: {status_color}; color: white; padding: 15px 30px; 
                          text-decoration: none; border-radius: 5px; font-weight: bold;
                          display: inline-block;">
                    View Document
                </a>
            </div>
            """
        
        html_body = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: {status_color}; margin-bottom: 10px;">
                    {"✅" if workflow_completed else "📝"} Signing Update
                </h1>
            </div>
            
            <p>Hello {owner_name},</p>
            
            <div style="background-color: #f0fdf4; padding: 15px; border-radius: 5px; margin: 20px 0; border-left: 4px solid {status_color};">
                <p style="margin: 0; color: #166534;">{status_message}</p>
            </div>
            
            <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
                <p style="margin: 0 0 10px 0;"><strong>Document:</strong> {document_name}</p>
                <p style="margin: 0;"><strong>Signed by:</strong> {signer_name}</p>
            </div>
            
            {view_button}
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
            
            <p style="font-size: 12px; color: #999; text-align: center;">
                This notification was sent by Document Signing Service.
            </p>
        </body>
        </html>
        """
        
        text_body = f"""
Hello {owner_name},

{status_message}

Document: {document_name}
Signed by: {signer_name}

{f"View the document: {view_link}" if view_link else ""}

---
This notification was sent by Document Signing Service.
        """
        
        email_msg = EmailMessage(
            to_email=owner_email,
            to_name=owner_name,
            subject=subject,
            html_body=html_body,
            text_body=text_body
        )
        
        return self.send_email(email_msg)
    
    def send_welcome_email(
        self,
        user_email: str,
        user_name: str
    ) -> bool:
        """Send welcome email to new user"""
        subject = "Welcome to Document Signing Service"
        
        html_body = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #2563eb; margin-bottom: 10px;">🎉 Welcome!</h1>
            </div>
            
            <p>Hello {user_name},</p>
            
            <p>Welcome to Document Signing Service! Your account has been successfully created.</p>
            
            <p>You can now:</p>
            <ul>
                <li>Upload and save documents</li>
                <li>Create document templates with signing fields</li>
                <li>Send documents for signature</li>
                <li>Track signing progress</li>
                <li>Download completed documents</li>
            </ul>
            
            <div style="text-align: center; margin: 30px 0;">
                <a href="{BASE_URL}/dashboard" 
                   style="background-color: #2563eb; color: white; padding: 15px 30px; 
                          text-decoration: none; border-radius: 5px; font-weight: bold;
                          display: inline-block;">
                    Go to Dashboard
                </a>
            </div>
            
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
            
            <p style="font-size: 12px; color: #999; text-align: center;">
                Thank you for choosing Document Signing Service.
            </p>
        </body>
        </html>
        """
        
        text_body = f"""
Hello {user_name},

Welcome to Document Signing Service! Your account has been successfully created.

You can now:
- Upload and save documents
- Create document templates with signing fields
- Send documents for signature
- Track signing progress
- Download completed documents

Visit your dashboard: {BASE_URL}/dashboard

---
Thank you for choosing Document Signing Service.
        """
        
        email_msg = EmailMessage(
            to_email=user_email,
            to_name=user_name,
            subject=subject,
            html_body=html_body,
            text_body=text_body
        )
        
        return self.send_email(email_msg)


# Global email service instance
email_service = EmailService()
