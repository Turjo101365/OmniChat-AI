import { useCallback, useEffect, useState } from 'react';
import apiService from '../services/api';

/** The AI providers, the models of the chosen one, and the choice itself. */
export function useModels() {
  const [providers, setProviders] = useState([]);
  const [selectedProvider, setSelectedProvider] = useState('openrouter');
  const [selectedModel, setSelectedModel] = useState('liquid/lfm-2.5-2.6b:free');
  const [availableModels, setAvailableModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  // Fetch supported providers on mount
  const fetchProviders = useCallback(async () => {
    try {
      const res = await apiService.getProviders();
      if (res.success && res.data) {
        setProviders(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch providers:', err.message);
    }
  }, []);

  // Fetch models when selectedProvider changes
  const fetchModels = useCallback(async (provider) => {
    setModelsLoading(true);
    try {
      const res = await apiService.getProviderModels(provider);
      if (res.success && res.data) {
        setAvailableModels(res.data);
        const exists = res.data.some((m) => m.id === selectedModel);
        if (!exists && res.data.length > 0) {
          setSelectedModel(res.data[0].id);
        }
      }
    } catch (err) {
      console.warn(`Failed to fetch models for ${provider}:`, err.message);
      setAvailableModels([]);
    } finally {
      setModelsLoading(false);
    }
  }, [selectedModel]);

  useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

  useEffect(() => {
    fetchModels(selectedProvider);
  }, [selectedProvider, fetchModels]);

  return {
    providers,
    availableModels,
    modelsLoading,
    selectedProvider,
    setSelectedProvider,
    selectedModel,
    setSelectedModel,
  };
}
