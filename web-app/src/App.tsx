import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { SigningPage } from './pages/SigningPage';
import { TaggedSigningPage } from './pages/TaggedSigningPage';
import { TagCreatorPage } from './pages/TagCreatorPage';
import {
  LoginPage,
  RegisterPage,
  DashboardPage,
  CreateWorkflowPage,
  WorkflowDetailPage,
  SignDocumentPage,
  UploadDocumentPage,
} from './pages';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { documentSigningService } from './services/documentSigningService';
import { Loader2, AlertCircle } from 'lucide-react';

// Protected Route Component
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

// Legacy Document Signing Flow (for local signing without workflow)
function LegacySigningFlow() {
  const [appState, setAppState] = useState<'loading' | 'error' | 'home' | 'signing' | 'tagged-signing' | 'tag-creator'>('loading');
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

  if (appState === 'signing' && selectedFile) {
    return <SigningPage file={selectedFile} onBack={handleBack} />;
  }

  if (appState === 'tagged-signing' && selectedFile) {
    return <TaggedSigningPage file={selectedFile} onBack={handleBack} />;
  }

  if (appState === 'tag-creator' && selectedFile) {
    return <TagCreatorPage file={selectedFile} onBack={handleBack} />;
  }

  return (
    <HomePage
      onFileSelect={handleFileSelect}
      selectedFile={selectedFile}
      onContinue={handleContinue}
    />
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<LegacySigningFlow />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Public Signing Route (for recipients) */}
          <Route path="/sign/:token" element={<SignDocumentPage />} />

          {/* Protected Routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/workflows/new"
            element={
              <ProtectedRoute>
                <CreateWorkflowPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/workflows/:id"
            element={
              <ProtectedRoute>
                <WorkflowDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/documents/upload"
            element={
              <ProtectedRoute>
                <UploadDocumentPage />
              </ProtectedRoute>
            }
          />

          {/* Catch all - redirect to home */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </Router>
  );
}

export default App;
