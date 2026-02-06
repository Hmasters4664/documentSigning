import React from 'react';
import { Link } from 'react-router-dom';
import { FileSignature, CheckCircle, Shield, Pen, Tag, PlusCircle, Users } from 'lucide-react';
import { FileUpload } from '../components/FileUpload';
import { Button } from '../components/Button';

interface HomePageProps {
  onFileSelect: (file: File) => void;
  selectedFile: File | null;
  onContinue: (mode?: 'sign' | 'tagged' | 'create-tags') => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onFileSelect,
  selectedFile,
  onContinue,
}) => {
  const features = [
    {
      icon: <Pen className="w-6 h-6" />,
      title: 'Draw Your Signature',
      description: 'Sign documents with your own handwritten signature',
    },
    {
      icon: <CheckCircle className="w-6 h-6" />,
      title: 'Visual Placement',
      description: 'Position your signature exactly where you want it',
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: 'Digital Sealing',
      description: 'Protect documents with cryptographic certificates',
    },
    {
      icon: <Users className="w-6 h-6" />,
      title: 'Send for Signing',
      description: 'Create workflows and send documents to others for signature',
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-white">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center">
                <FileSignature className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Document Signing</h1>
            </div>
            <div className="flex items-center gap-4">
              <Link
                to="/login"
                className="text-gray-600 hover:text-gray-900 font-medium"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold text-gray-900 mb-4">
            Sign Documents Securely
          </h2>
          <p className="text-xl text-gray-600 max-w-2xl mx-auto">
            Upload your PDF, position your signature, and create legally binding
            digital documents in seconds.
          </p>
        </div>

        {/* Features */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {features.map((feature, index) => (
            <div
              key={index}
              className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 hover:shadow-md transition-shadow"
            >
              <div className="w-12 h-12 bg-primary-100 rounded-xl flex items-center justify-center text-primary-600 mb-4">
                {feature.icon}
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                {feature.title}
              </h3>
              <p className="text-gray-600">{feature.description}</p>
            </div>
          ))}
        </div>

        {/* File Upload Section */}
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <h3 className="text-xl font-semibold text-gray-900 mb-6 text-center">
            Get Started
          </h3>
          <FileUpload onFileSelect={onFileSelect} selectedFile={selectedFile} />

          {selectedFile && (
            <div className="mt-6 space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Button onClick={() => onContinue('sign')} size="lg">
                  <Pen className="w-5 h-5 mr-2" />
                  Sign Document Manually
                </Button>
                <Button onClick={() => onContinue('tagged')} size="lg" variant="outline">
                  <Tag className="w-5 h-5 mr-2" />
                  Fill Tagged Document
                </Button>
                <Button onClick={() => onContinue('create-tags')} size="lg" variant="secondary">
                  <PlusCircle className="w-5 h-5 mr-2" />
                  Create Tags
                </Button>
              </div>
              <p className="text-center text-sm text-gray-500">
                Use "Fill Tagged Document" if your PDF has pre-defined fields, or "Create Tags" to add form fields to the document
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="mt-12 text-center text-gray-500 text-sm">
          <p>Secure document signing powered by digital certificates</p>
        </footer>
      </main>
    </div>
  );
};
