import { useCallback, useState } from 'react';
import apiService from '../services/api';

/** The uploaded documents of a conversation and the one the answers are taken from. */
export function useDocuments(currentConversationId, setError) {
  const [documents, setDocuments] = useState([]);
  const [activeDocument, setActiveDocument] = useState(null);
  const [uploadingDocument, setUploadingDocument] = useState(false);

  // Fetch uploaded documents
  const fetchDocuments = useCallback(async () => {
    try {
      const res = await apiService.getDocuments(currentConversationId);
      if (res.success && res.data) {
        setDocuments(res.data);
        if (!activeDocument && res.data.length > 0) {
          setActiveDocument(res.data[0]);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch documents:', err.message);
    }
  }, [currentConversationId, activeDocument]);

  const clearDocuments = useCallback(() => {
    setDocuments([]);
    setActiveDocument(null);
  }, []);

  // Document upload handler
  const uploadDocumentFile = async (file) => {
    if (!file) return;
    setUploadingDocument(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('document', file);
      if (currentConversationId) {
        formData.append('conversationId', currentConversationId);
      }

      const res = await apiService.uploadDocument(formData);
      if (res.success) {
        await fetchDocuments();
        // The upload response uses camelCase fields; map it to the shape of a listed document
        const d = res.data || {};
        setActiveDocument({
          ...d,
          id: d.id ?? d.documentId,
          filename: d.filename,
          original_filename: d.original_filename ?? d.originalFilename ?? d.filename,
          file_size: d.file_size ?? file.size,
        });
        return res.data;
      }
    } catch (err) {
      setError(`Document upload failed: ${err.message}`);
      throw err;
    } finally {
      setUploadingDocument(false);
    }
  };

  // Delete document
  const deleteDocumentFile = async (id) => {
    try {
      await apiService.deleteDocument(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      if (activeDocument?.id === id) {
        setActiveDocument(null);
      }
    } catch (err) {
      setError(`Failed to delete document: ${err.message}`);
    }
  };

  return {
    documents,
    activeDocument,
    setActiveDocument,
    uploadingDocument,
    fetchDocuments,
    clearDocuments,
    uploadDocumentFile,
    deleteDocumentFile,
  };
}
