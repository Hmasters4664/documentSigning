import os
from datetime import datetime, timedelta
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.backends import default_backend


class CertificateService:
    """Service for generating and managing digital certificates"""

    def __init__(self, certs_dir: str = "certificates"):
        self.certs_dir = certs_dir
        os.makedirs(certs_dir, exist_ok=True)
        self.key_path = os.path.join(certs_dir, "private_key.pem")
        self.cert_path = os.path.join(certs_dir, "certificate.pem")
        self.p12_path = os.path.join(certs_dir, "certificate.p12")

    def generate_self_signed_certificate(
        self,
        common_name: str = "Document Signing Service",
        organization: str = "My Organization",
        country: str = "US",
        validity_days: int = 365,
        passphrase: str = "changeit"
    ) -> tuple[str, str, str]:
        """
        Generate a self-signed certificate for document signing.
        
        Returns:
            Tuple of (private_key_path, certificate_path, p12_path)
        """
        # Generate private key
        private_key = rsa.generate_private_key(
            public_exponent=65537,
            key_size=2048,
            backend=default_backend()
        )

        # Build certificate subject
        subject = issuer = x509.Name([
            x509.NameAttribute(NameOID.COUNTRY_NAME, country),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, organization),
            x509.NameAttribute(NameOID.COMMON_NAME, common_name),
        ])

        # Create certificate
        cert = (
            x509.CertificateBuilder()
            .subject_name(subject)
            .issuer_name(issuer)
            .public_key(private_key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(datetime.utcnow())
            .not_valid_after(datetime.utcnow() + timedelta(days=validity_days))
            .add_extension(
                x509.BasicConstraints(ca=True, path_length=0),
                critical=True,
            )
            .add_extension(
                x509.KeyUsage(
                    digital_signature=True,
                    content_commitment=True,  # Non-repudiation
                    key_encipherment=False,
                    data_encipherment=False,
                    key_agreement=False,
                    key_cert_sign=True,
                    crl_sign=True,
                    encipher_only=False,
                    decipher_only=False,
                ),
                critical=True,
            )
            .sign(private_key, hashes.SHA256(), default_backend())
        )

        # Save private key
        with open(self.key_path, "wb") as f:
            f.write(
                private_key.private_bytes(
                    encoding=serialization.Encoding.PEM,
                    format=serialization.PrivateFormat.TraditionalOpenSSL,
                    encryption_algorithm=serialization.BestAvailableEncryption(
                        passphrase.encode()
                    ),
                )
            )

        # Save certificate
        with open(self.cert_path, "wb") as f:
            f.write(cert.public_bytes(serialization.Encoding.PEM))

        # Create PKCS#12 file (needed for PDF signing)
        from cryptography.hazmat.primitives.serialization import pkcs12
        
        p12_data = pkcs12.serialize_key_and_certificates(
            name=common_name.encode(),
            key=private_key,
            cert=cert,
            cas=None,
            encryption_algorithm=serialization.BestAvailableEncryption(
                passphrase.encode()
            ),
        )
        
        with open(self.p12_path, "wb") as f:
            f.write(p12_data)

        return self.key_path, self.cert_path, self.p12_path

    def get_or_create_certificate(
        self,
        common_name: str = "Document Signing Service",
        organization: str = "My Organization",
        passphrase: str = "changeit"
    ) -> tuple[str, str, str]:
        """
        Get existing certificate or create a new one if it doesn't exist.
        """
        if os.path.exists(self.p12_path) and os.path.exists(self.cert_path):
            return self.key_path, self.cert_path, self.p12_path
        
        return self.generate_self_signed_certificate(
            common_name=common_name,
            organization=organization,
            passphrase=passphrase
        )

    def load_p12(self, passphrase: str = "changeit") -> tuple:
        """Load the PKCS#12 file and return key and certificate."""
        with open(self.p12_path, "rb") as f:
            p12_data = f.read()
        
        from cryptography.hazmat.primitives.serialization import pkcs12
        private_key, certificate, _ = pkcs12.load_key_and_certificates(
            p12_data, passphrase.encode(), default_backend()
        )
        
        return private_key, certificate
