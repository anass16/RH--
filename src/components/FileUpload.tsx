import React, { useState, useRef } from 'react';
import { Upload, File, AlertCircle, CheckCircle, Info } from 'lucide-react';
import { parseFile, ValidationResult } from '../utils/fileValidation';

interface FileUploadProps {
  onFileProcessed: (result: ValidationResult, file: File) => void;
  accept?: string;
  multiple?: boolean;
}

const FileUpload: React.FC<FileUploadProps> = ({ 
  onFileProcessed, 
  accept = ".xls,.xlsx,.csv",
  multiple = false 
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      processFile(files[0]);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      processFile(files[0]);
    }
  };

  const processFile = async (file: File) => {
    setIsProcessing(true);
    setUploadStatus(null);

    try {
      const result = await parseFile(file);
      
      if (result.isValid) {
        setUploadStatus({ 
          type: 'success', 
          message: `File uploaded successfully! Detected as ${result.fileType} data.` 
        });
      } else {
        setUploadStatus({ 
          type: 'error', 
          message: result.error || 'Upload failed' 
        });
      }
      
      onFileProcessed(result, file);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      setUploadStatus({ type: 'error', message: errorMessage });
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleBrowseClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="w-full space-y-4">
      {/* Format Information */}
      <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
        <div className="flex items-start space-x-2">
          <Info className="w-5 h-5 text-blue-600 mt-0.5" />
          <div className="text-sm text-blue-800">
            <p className="font-medium mb-2">Supported File Formats:</p>
            <div className="space-y-1">
              <p><strong>ATTENDANCE (SAHAR):</strong> Columns: Matricule., Nom., Temps., E/S., Note., Opération.</p>
              <p><strong>PAYROLL:</strong> Period info in first 2 rows, then: Department, Name, Summary, Status</p>
              <p><strong>PERSONNEL:</strong> Columns: Department, Name, Summary, Status (no period info)</p>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`
          relative border-2 border-dashed rounded-lg p-8 text-center transition-all duration-200
          ${isDragging 
            ? 'border-green-400 bg-green-50' 
            : 'border-gray-300 hover:border-green-400 hover:bg-gray-50'
          }
          ${isProcessing ? 'opacity-50 pointer-events-none' : ''}
        `}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleFileSelect}
          className="hidden"
        />
        
        <div className="space-y-4">
          <div className="flex justify-center">
            {isProcessing ? (
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
            ) : (
              <Upload className="h-12 w-12 text-gray-400" />
            )}
          </div>
          
          <div>
            <p className="text-lg font-medium text-gray-900">
              {isProcessing ? 'Processing file...' : 'Drop files here or browse'}
            </p>
            <p className="text-sm text-gray-500 mt-1">
              Supports .xls, .xlsx, and .csv files
            </p>
          </div>
          
          <button
            onClick={handleBrowseClick}
            disabled={isProcessing}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
          >
            <File className="w-4 h-4 mr-2" />
            Browse Files
          </button>
        </div>
      </div>

      {uploadStatus && (
        <div className={`
          p-4 rounded-md flex items-start space-x-2
          ${uploadStatus.type === 'success' 
            ? 'bg-green-50 text-green-800 border border-green-200' 
            : uploadStatus.type === 'info'
            ? 'bg-blue-50 text-blue-800 border border-blue-200'
            : 'bg-red-50 text-red-800 border border-red-200'
          }
        `}>
          {uploadStatus.type === 'success' ? (
            <CheckCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          ) : uploadStatus.type === 'info' ? (
            <Info className="w-5 h-5 mt-0.5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          )}
          <div className="text-sm">
            <pre className="whitespace-pre-wrap font-medium">{uploadStatus.message}</pre>
          </div>
        </div>
      )}
    </div>
  );
};

export default FileUpload;
