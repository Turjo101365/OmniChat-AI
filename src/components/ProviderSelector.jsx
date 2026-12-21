import React from 'react';
import { useChat } from '../hooks/useChat';
import Select from './Select';

const FALLBACK = [
  { id: 'langgraph', name: 'LangGraph Agent', configured: true },
  { id: 'openrouter', name: 'OpenRouter', configured: true },
  { id: 'huggingface', name: 'Hugging Face', configured: false },
  { id: 'botpress', name: 'Botpress', configured: false },
];

export default function ProviderSelector() {
  const { providers, selectedProvider, setSelectedProvider } = useChat();
  const list = providers.length > 0 ? providers : FALLBACK;
  const current = list.find((p) => p.id === selectedProvider);
  const ready = current ? current.configured : true;

  return (
    <Select
      label="AI provider"
      value={selectedProvider}
      onChange={setSelectedProvider}
      title={ready ? 'Provider key is set on the server' : 'Set this provider’s key in the server .env to use it'}
      leading={<span className={`h-2 w-2 rounded-full ${ready ? 'bg-ok' : 'bg-warn'}`} />}
      selectClassName="max-w-[240px]"
    >
      {list.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {p.configured ? '' : ' (needs a key)'}
        </option>
      ))}
    </Select>
  );
}
