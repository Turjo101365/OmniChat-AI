import { Network, Globe, Boxes, Workflow, Sparkles } from 'lucide-react';

export function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } else if (diffDays === 1) {
    return 'Yesterday';
  } else if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// Which day group a conversation belongs to in the sidebar
export function dayGroup(dateString) {
  if (!dateString) return 'Earlier';
  const date = new Date(dateString);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const diff = Math.floor((start - date) / (1000 * 60 * 60 * 24));
  if (date >= start) return 'Today';
  if (diff < 1) return 'Yesterday';
  if (diff < 7) return 'This week';
  return 'Earlier';
}

const PROVIDERS = {
  langgraph: { label: 'LangGraph Agent', short: 'LangGraph', Icon: Network, dot: 'bg-violet-500' },
  openrouter: { label: 'OpenRouter', short: 'OpenRouter', Icon: Globe, dot: 'bg-indigo-500' },
  huggingface: { label: 'Hugging Face', short: 'Hugging Face', Icon: Boxes, dot: 'bg-amber-500' },
  botpress: { label: 'Botpress', short: 'Botpress', Icon: Workflow, dot: 'bg-teal-500' },
};

// Display info for a provider id. Accepts values like "langchain (openrouter)".
export function getProviderBadgeInfo(provider) {
  const p = (provider || '').toLowerCase();
  const key = Object.keys(PROVIDERS).find((k) => p.includes(k));
  const info = key ? PROVIDERS[key] : { label: provider || 'AI', short: provider || 'AI', Icon: Sparkles, dot: 'bg-faint' };
  return { ...info, id: key || p, viaLangChain: p.includes('langchain') };
}

export function formatModelName(modelId) {
  if (!modelId) return '';
  const parts = modelId.split('/');
  return parts[parts.length - 1] || modelId;
}
