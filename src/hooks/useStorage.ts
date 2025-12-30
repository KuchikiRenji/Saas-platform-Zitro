import { useState, useCallback } from 'react';
import { useAuth } from './useAuth';

type BucketName = 'uploads' | 'media' | 'exports' | 'thumbnails';

interface UploadOptions {
  bucket: BucketName;
  path?: string;
  contentType?: string;
  onProgress?: (progress: number) => void;
}

interface StorageFile {
  id: string;
  bucket: string;
  path: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export function useStorage() {
  const { user } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const upload = useCallback(async (
    _file: File,
    _options: UploadOptions
  ): Promise<StorageFile | null> => {
    setError(new Error('Storage is not available. Backend has been removed.'));
    return null;
  }, []);

  const getSignedUrl = useCallback(async (
    _bucket: BucketName,
    _path: string,
    _expiresIn = 3600
  ): Promise<string | null> => {
    return null;
  }, []);

  const getPublicUrl = useCallback((_bucket: BucketName, _path: string): string => {
    return '';
  }, []);

  const deleteFile = useCallback(async (
    _bucket: BucketName,
    _path: string,
    _fileId?: string
  ): Promise<boolean> => {
    return false;
  }, []);

  const listFiles = useCallback(async (
    _bucket: BucketName,
    _folder?: string
  ): Promise<StorageFile[]> => {
    return [];
  }, []);

  return {
    upload,
    getSignedUrl,
    getPublicUrl,
    deleteFile,
    listFiles,
    uploading,
    error,
  };
}
