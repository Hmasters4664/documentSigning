import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import SignatureScreen, { SignatureViewRef } from 'react-native-signature-canvas';
import { Button } from './Button';

interface SignaturePadProps {
  visible: boolean;
  onClose: () => void;
  onSave: (signature: string) => void;
  signerName: string;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const SignaturePad: React.FC<SignaturePadProps> = ({
  visible,
  onClose,
  onSave,
  signerName,
}) => {
  const signatureRef = useRef<SignatureViewRef>(null);
  const [isSigning, setIsSigning] = useState(false);

  const handleClear = () => {
    signatureRef.current?.clearSignature();
    setIsSigning(false);
  };

  const handleSave = () => {
    signatureRef.current?.readSignature();
  };

  const handleSignature = (signature: string) => {
    if (signature) {
      onSave(signature);
      onClose();
    }
  };

  const handleEmpty = () => {
    console.log('Signature is empty');
  };

  const handleBegin = () => {
    setIsSigning(true);
  };

  const style = `
    .m-signature-pad {
      box-shadow: none;
      border: none;
      background-color: #FFFFFF;
    }
    .m-signature-pad--body {
      border: 2px dashed #D1D5DB;
      border-radius: 12px;
      background-color: #FFFFFF;
    }
    .m-signature-pad--footer {
      display: none;
    }
    body, html {
      background-color: #F3F4F6;
    }
  `;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Draw Your Signature</Text>
          <View style={styles.placeholder} />
        </View>

        <View style={styles.signerInfo}>
          <Text style={styles.signerLabel}>Signing as:</Text>
          <Text style={styles.signerName}>{signerName}</Text>
        </View>

        <View style={styles.signatureContainer}>
          <SignatureScreen
            ref={signatureRef}
            onOK={handleSignature}
            onEmpty={handleEmpty}
            onBegin={handleBegin}
            webStyle={style}
            backgroundColor="#FFFFFF"
            penColor="#1F2937"
            minWidth={2}
            maxWidth={4}
            trimWhitespace={true}
            imageType="image/png"
          />
        </View>

        <Text style={styles.instructions}>
          Sign in the box above using your finger
        </Text>

        <View style={styles.buttonContainer}>
          <Button
            title="Clear"
            onPress={handleClear}
            variant="outline"
            style={styles.button}
          />
          <Button
            title="Use Signature"
            onPress={handleSave}
            variant="primary"
            disabled={!isSigning}
            style={styles.button}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  closeButton: {
    padding: 8,
  },
  closeButtonText: {
    color: '#4F46E5',
    fontSize: 16,
    fontWeight: '500',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
  },
  placeholder: {
    width: 60,
  },
  signerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 16,
  },
  signerLabel: {
    fontSize: 14,
    color: '#6B7280',
    marginRight: 8,
  },
  signerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
  },
  signatureContainer: {
    flex: 1,
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  instructions: {
    textAlign: 'center',
    color: '#6B7280',
    fontSize: 14,
    marginTop: 16,
    marginBottom: 8,
  },
  buttonContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 32,
    paddingTop: 16,
    gap: 12,
  },
  button: {
    flex: 1,
  },
});
