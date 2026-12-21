import React from 'react';
import { Loader2 } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { formatModelName } from '../utils/helpers';
import Select from './Select';

export default function ModelSelector() {
  const { selectedProvider, selectedModel, setSelectedModel, availableModels, modelsLoading } = useChat();

  if (selectedProvider === 'botpress') {
    return (
      <span className="inline-flex items-center gap-2 rounded-lg border border-rule bg-soft px-3 py-1.5 text-sm text-mute">
        <span className="label !text-[10px]">Bot</span>
        Cloud flow
      </span>
    );
  }

  if (modelsLoading) {
    return (
      <span className="inline-flex items-center gap-2 rounded-lg border border-rule bg-soft px-3 py-1.5 text-sm text-mute" role="status">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading models
      </span>
    );
  }

  return (
    <Select label="Model" value={selectedModel} onChange={setSelectedModel} selectClassName="max-w-[220px] sm:max-w-[260px] font-mono !text-[13px]">
      {availableModels.length > 0 ? (
        availableModels.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name || formatModelName(m.id)}
            {m.isFree ? ' · free' : ''}
          </option>
        ))
      ) : (
        <option value={selectedModel}>{formatModelName(selectedModel)}</option>
      )}
    </Select>
  );
}
