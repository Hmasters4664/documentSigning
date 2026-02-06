# React Native Document Signing App

A mobile application for signing PDF documents using the Document Signing API.

## Features

- 📄 Select PDF documents from your device
- 👆 Visual signature placement - drag to position your signature
- ✍️ Draw your signature using touch
- 📝 Type-based signature using your name
- 🔐 Digital certificate sealing for tamper protection
- 📤 Share signed documents

## Prerequisites

- Node.js 18+ and npm
- Expo CLI (`npm install -g expo-cli`)
- iOS Simulator (Mac) or Android Emulator
- The Document Signing API server running

## Installation

1. Navigate to the mobile app directory:
```bash
cd mobile-app
```

2. Install dependencies:
```bash
npm install
```

3. Configure the API URL:

Edit `src/config/api.ts` and update the API URL to match your server:

```typescript
// For iOS Simulator
const DEV_API_URL = 'http://localhost:8000';

// For Android Emulator
const ANDROID_EMULATOR_API_URL = 'http://10.0.2.2:8000';

// For physical device, use your computer's IP address
// const DEV_API_URL = 'http://192.168.1.xxx:8000';
```

## Running the App

1. **Make sure the API server is running first:**
```bash
cd ..
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

2. **Start the Expo development server:**
```bash
npm start
# or
npx expo start
```

3. **Run on your preferred platform:**
- Press `i` for iOS Simulator
- Press `a` for Android Emulator
- Scan QR code with Expo Go app on your physical device

## Usage

1. **Select Document**: Tap "Select PDF Document" to choose a PDF from your device

2. **Position Signature**: Drag the signature placeholder to where you want your signature to appear

3. **Create Signature**: 
   - Tap "Draw Signature" to hand-draw your signature
   - Or leave empty to use a typed signature with your name

4. **Fill Details**:
   - Enter your name (required)
   - Optionally specify page number, location, and reason
   - Toggle "Seal with Digital Certificate" for tamper protection

5. **Sign**: Tap "Sign & Seal Document" to process

6. **Share**: Use the share option to send or save the signed document

## Project Structure

```
mobile-app/
├── App.tsx                      # Main app entry
├── src/
│   ├── components/
│   │   ├── Button.tsx           # Reusable button component
│   │   ├── SignaturePad.tsx     # Signature drawing modal
│   │   └── SignaturePlacement.tsx # Draggable signature box
│   ├── config/
│   │   └── api.ts               # API configuration
│   ├── navigation/
│   │   └── AppNavigator.tsx     # Navigation setup
│   ├── screens/
│   │   ├── HomeScreen.tsx       # Document selection screen
│   │   └── DocumentViewerScreen.tsx # PDF viewer and signing
│   └── services/
│       └── documentSigningService.ts # API integration
├── assets/                      # App icons and splash screen
├── app.json                     # Expo configuration
├── package.json
└── tsconfig.json
```

## Troubleshooting

### "Connection Error" on app launch
- Ensure the API server is running on port 8000
- Check the API URL configuration in `src/config/api.ts`
- For physical devices, use your computer's local IP address

### PDF not loading
- Make sure the PDF file is accessible
- Try a different PDF file
- Check the browser console for errors

### Signature not appearing
- Ensure you've entered your name
- Check that the page number is valid
- Verify the API server is responding

## Dependencies

- **expo** - Development framework
- **react-navigation** - Navigation
- **react-native-signature-canvas** - Signature drawing
- **react-native-webview** - PDF rendering
- **expo-document-picker** - File selection
- **expo-file-system** - File management
- **expo-sharing** - Document sharing
- **axios** - HTTP client
