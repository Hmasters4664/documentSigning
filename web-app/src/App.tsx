import { useState, useEffect } from 'react';
import { HomePage } from './pages/HomePage';
import { SigningPage } from './pages/SigningPage';
import { TaggedSigningPage } from './pages/TaggedSigningPage';
import { TagCreatorPage } from './pages/TagCreatorPage';
import { documentSigningService } from './services/documentSigningService';
import { Loader2, AlertCircle } from 'lucide-react';

type AppState = 'loading' | 'error' | 'home' | 'signing' | 'tagged-signing' | 'tag-creator';

function App() {
  const [appState, setAppState] = useState<AppState>('loading');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  useEffect(() => {
    checkServerConnection();
  }, []);

  const checkServerConnection = async () => {
    setAppState('loading');
    const isConnected = await documentSigningService.healthCheck();
    setAppState(isConnected ? 'home' : 'error');
  };

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);
  };

  const handleContinue = (mode: 'sign' | 'tagged' | 'create-tags' = 'sign') => {
    if (selectedFile) {
      if (mode === 'tagged') {
        setAppState('tagged-signing');
      } else if (mode === 'create-tags') {
        setAppState('tag-creator');
      } else {
        setAppState('signing');
      }
    }
  };

  const handleBack = () => {
    setSelectedFile(null);
    setAppState('home');
  };

  // Loading State
  if (appState === 'loading') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-primary-600 animate-spin mx-auto mb-4" />
          <p className="text-lg text-gray-600">Connecting to server...</p>
        </div>
      </div>
    );
  }

  // Error State
  if (appState === 'error') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Connection Error</h2>
          <p className="text-gray-600 mb-6">
            Unable to connect to the document signing server. Please make sure the API server is running.
          </p>
          <button
            onClick={checkServerConnection}
            className="px-6 py-3 bg-primary-600 text-white rounded-xl font-semibold hover:bg-primary-700 transition-colors"
          >
            Try Again
          </button>
          <p className="text-sm text-gray-500 mt-4">
            Server should be running at http://localhost:8000
          </p>
        </div>
      </div>
    );
  }

  // Signing Page
  if (appState === 'signing' && selectedFile) {
    return <SigningPage file={selectedFile} onBack={handleBack} />;
  }

  // Tagged Signing Page
  if (appState === 'tagged-signing' && selectedFile) {
    return <TaggedSigningPage file={selectedFile} onBack={handleBack} />;
  }

  // Tag Creator Page
  if (appState === 'tag-creator' && selectedFile) {
    return <TagCreatorPage file={selectedFile} onBack={handleBack} />;
  }

  // Home Page
  return (
    <HomePage
      onFileSelect={handleFileSelect}
      selectedFile={selectedFile}
      onContinue={handleContinue}
    />
  );
}

export default App;
