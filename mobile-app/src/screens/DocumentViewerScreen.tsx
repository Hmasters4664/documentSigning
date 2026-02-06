import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Dimensions,
  Alert,
  TextInput,
  Switch,
  ActivityIndicator,
  Image,
} from 'react-native';
import { WebView } from 'react-native-webview';
import * as Sharing from 'expo-sharing';
import { Button, SignaturePad, SignaturePlacement } from '../components';
import { documentSigningService } from '../services/documentSigningService';

interface DocumentViewerScreenProps {
  route: {
    params: {
      documentUri: string;
      documentName: string;
    };
  };
  navigation: any;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const PDF_VIEWER_WIDTH = SCREEN_WIDTH - 32;
const PDF_VIEWER_HEIGHT = SCREEN_HEIGHT * 0.45;

export const DocumentViewerScreen: React.FC<DocumentViewerScreenProps> = ({
  route,
  navigation,
}) => {
  const { documentUri, documentName } = route.params;

  // Form state
  const [signerName, setSignerName] = useState('');
  const [pageNumber, setPageNumber] = useState('1');
  const [reason, setReason] = useState('Document digitally signed');
  const [location, setLocation] = useState('');
  const [sealDocument, setSealDocument] = useState(true);

  // Signature state
  const [signaturePosition, setSignaturePosition] = useState({ x: 100, y: 100 });
  const [signatureImage, setSignatureImage] = useState<string | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPlacement, setShowPlacement] = useState(true);

  const handlePositionChange = useCallback((x: number, y: number) => {
    // Convert screen coordinates to PDF coordinates
    // PDF coordinates have origin at bottom-left, so we need to flip Y
    const pdfX = (x / PDF_VIEWER_WIDTH) * 612; // Standard US Letter width
    const pdfY = ((PDF_VIEWER_HEIGHT - y - 50) / PDF_VIEWER_HEIGHT) * 792; // Flip Y axis
    setSignaturePosition({ x: pdfX, y: pdfY });
  }, []);

  const handleSaveSignature = (signature: string) => {
    setSignatureImage(signature);
    setShowSignaturePad(false);
  };

  const validateForm = (): boolean => {
    if (!signerName.trim()) {
      Alert.alert('Error', 'Please enter your name');
      return false;
    }
    const page = parseInt(pageNumber, 10);
    if (isNaN(page) || page < 1) {
      Alert.alert('Error', 'Please enter a valid page number');
      return false;
    }
    return true;
  };

  const handleSignDocument = async () => {
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const result = await documentSigningService.signDocument({
        pdfUri: documentUri,
        signerName: signerName.trim(),
        pageNumber: parseInt(pageNumber, 10),
        xPosition: signaturePosition.x,
        yPosition: signaturePosition.y,
        signatureImage: signatureImage || undefined,
        reason: reason.trim(),
        location: location.trim(),
        seal: sealDocument,
      });

      if (result.success && result.signedFileUri) {
        Alert.alert(
          'Success',
          result.message,
          [
            {
              text: 'Share',
              onPress: async () => {
                if (await Sharing.isAvailableAsync()) {
                  await Sharing.shareAsync(result.signedFileUri!);
                }
              },
            },
            {
              text: 'Done',
              onPress: () => navigation.goBack(),
            },
          ]
        );
      } else {
        Alert.alert('Error', result.error || 'Failed to sign document');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'An error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Create HTML to display PDF using PDF.js
  const pdfViewerHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
          background-color: #E5E7EB; 
          display: flex; 
          justify-content: center; 
          align-items: center; 
          min-height: 100vh;
        }
        #pdf-container {
          background: white;
          box-shadow: 0 4px 6px rgba(0,0,0,0.1);
          max-width: 100%;
        }
        canvas { max-width: 100%; height: auto; }
        .loading {
          text-align: center;
          padding: 40px;
          color: #6B7280;
          font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        }
        .error {
          text-align: center;
          padding: 40px;
          color: #EF4444;
          font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        }
      </style>
    </head>
    <body>
      <div id="pdf-container">
        <div class="loading">Loading PDF...</div>
      </div>
      <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
      <script>
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        
        async function loadPDF() {
          try {
            const loadingTask = pdfjsLib.getDocument('${documentUri}');
            const pdf = await loadingTask.promise;
            const page = await pdf.getPage(${pageNumber || 1});
            
            const container = document.getElementById('pdf-container');
            container.innerHTML = '';
            
            const canvas = document.createElement('canvas');
            container.appendChild(canvas);
            
            const context = canvas.getContext('2d');
            const viewport = page.getViewport({ scale: 1.5 });
            
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            
            await page.render({
              canvasContext: context,
              viewport: viewport
            }).promise;
          } catch (error) {
            document.getElementById('pdf-container').innerHTML = 
              '<div class="error">Failed to load PDF. Please try again.</div>';
          }
        }
        
        loadPDF();
      </script>
    </body>
    </html>
  `;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Document Info */}
        <View style={styles.documentInfo}>
          <Text style={styles.documentName} numberOfLines={1}>
            {documentName}
          </Text>
        </View>

        {/* PDF Viewer with Signature Placement */}
        <View style={styles.pdfContainer}>
          <WebView
            source={{ html: pdfViewerHtml }}
            style={styles.pdfViewer}
            scrollEnabled={false}
            javaScriptEnabled={true}
          />
          {showPlacement && (
            <View style={styles.placementOverlay}>
              <SignaturePlacement
                pageWidth={PDF_VIEWER_WIDTH}
                pageHeight={PDF_VIEWER_HEIGHT}
                onPositionChange={handlePositionChange}
                initialX={50}
                initialY={PDF_VIEWER_HEIGHT - 100}
              />
            </View>
          )}
        </View>

        {/* Signature Options */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Signature</Text>
          {signatureImage ? (
            <View style={styles.signaturePreview}>
              <Image 
                source={{ uri: signatureImage }} 
                style={styles.signatureImage}
                resizeMode="contain"
              />
              <Button
                title="Change Signature"
                onPress={() => setShowSignaturePad(true)}
                variant="outline"
                style={styles.changeButton}
              />
            </View>
          ) : (
            <View style={styles.signatureButtons}>
              <Button
                title="Draw Signature"
                onPress={() => setShowSignaturePad(true)}
                variant="primary"
                style={styles.signatureButton}
              />
              <Text style={styles.orText}>or use typed name</Text>
            </View>
          )}
        </View>

        {/* Signer Details Form */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Signer Details</Text>
          
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Your Name *</Text>
            <TextInput
              style={styles.input}
              value={signerName}
              onChangeText={setSignerName}
              placeholder="Enter your full name"
              placeholderTextColor="#9CA3AF"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Page Number</Text>
            <TextInput
              style={styles.input}
              value={pageNumber}
              onChangeText={setPageNumber}
              placeholder="1"
              placeholderTextColor="#9CA3AF"
              keyboardType="number-pad"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Location</Text>
            <TextInput
              style={styles.input}
              value={location}
              onChangeText={setLocation}
              placeholder="City, Country"
              placeholderTextColor="#9CA3AF"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Reason for Signing</Text>
            <TextInput
              style={styles.input}
              value={reason}
              onChangeText={setReason}
              placeholder="Document digitally signed"
              placeholderTextColor="#9CA3AF"
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchLabel}>
              <Text style={styles.label}>Seal with Digital Certificate</Text>
              <Text style={styles.switchDescription}>
                Adds tamper protection
              </Text>
            </View>
            <Switch
              value={sealDocument}
              onValueChange={setSealDocument}
              trackColor={{ false: '#D1D5DB', true: '#A5B4FC' }}
              thumbColor={sealDocument ? '#4F46E5' : '#9CA3AF'}
            />
          </View>
        </View>

        {/* Sign Button */}
        <View style={styles.submitContainer}>
          <Button
            title={sealDocument ? "Sign & Seal Document" : "Sign Document"}
            onPress={handleSignDocument}
            loading={isSubmitting}
            disabled={!signerName.trim()}
            style={styles.submitButton}
          />
        </View>
      </ScrollView>

      {/* Signature Pad Modal */}
      <SignaturePad
        visible={showSignaturePad}
        onClose={() => setShowSignaturePad(false)}
        onSave={handleSaveSignature}
        signerName={signerName || 'Signer'}
      />

      {/* Loading Overlay */}
      {isSubmitting && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#4F46E5" />
            <Text style={styles.loadingText}>Signing document...</Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  documentInfo: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  documentName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
  },
  pdfContainer: {
    margin: 16,
    height: PDF_VIEWER_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
    position: 'relative',
  },
  pdfViewer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  placementOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  section: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 16,
  },
  signaturePreview: {
    alignItems: 'center',
  },
  signatureImage: {
    width: '100%',
    height: 80,
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    marginBottom: 12,
  },
  changeButton: {
    paddingVertical: 10,
  },
  signatureButtons: {
    alignItems: 'center',
  },
  signatureButton: {
    width: '100%',
  },
  orText: {
    marginTop: 12,
    color: '#6B7280',
    fontSize: 14,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1F2937',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  switchLabel: {
    flex: 1,
    marginRight: 16,
  },
  switchDescription: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  submitContainer: {
    paddingHorizontal: 16,
  },
  submitButton: {
    paddingVertical: 18,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#374151',
    fontWeight: '500',
  },
});
