import { FileText, Search, Quote, KeyRound, History, Code2, Gauge, Network, Puzzle } from 'lucide-react';

export const PROVIDER_CARDS = [
  {
    id: 'langgraph',
    text: 'A four-step agent: it classifies your message, retrieves from your documents when needed, writes, then refines the answer.',
    endpoint: '/api/langgraph/chat',
    always: true,
  },
  {
    id: 'openrouter',
    text: 'One gateway to GPT-4o, Claude, Gemini, DeepSeek and free open-weight models, with token use saved per message.',
    endpoint: '/api/chat/openrouter',
    key: 'OPENROUTER_API_KEY',
  },
  {
    id: 'huggingface',
    text: 'Hugging Face inference for Llama 3, Mistral, Qwen 2.5 and Phi models, called from the server.',
    endpoint: '/api/chat/huggingface',
    key: 'HF_API_KEY',
  },
  {
    id: 'botpress',
    text: 'Botpress Cloud bots with their own flows and knowledge base, in the same chat window.',
    endpoint: '/api/chat/botpress',
    key: 'BOTPRESS_BOT_ID',
  },
];

export const STEPS = [
  {
    n: '01',
    Icon: FileText,
    title: 'Upload a file',
    text: 'PDF, TXT or Markdown. The text is split into 1,000-character chunks that overlap by 200, then indexed.',
  },
  {
    n: '02',
    Icon: Search,
    title: 'Ask a question',
    text: 'The four chunks closest to your question are pulled from the index and handed to the model you picked.',
  },
  {
    n: '03',
    Icon: Quote,
    title: 'Read the sources',
    text: 'The model may answer only from those chunks. Each answer lists the file and page it came from.',
  },
];

export const FEATURES = [
  { Icon: KeyRound, title: 'Keys stay on the server', text: 'The browser only talks to the Express backend. Provider keys live in its environment, and errors are cleaned before they reach you.' },
  { Icon: History, title: 'History you can search', text: 'Conversations and messages are saved in MySQL, with search, rename and delete from the sidebar.' },
  { Icon: Network, title: 'LangGraph flow', text: 'Classifier, retriever, generator and refiner run as a graph, and the state of each thread can be inspected.' },
  { Icon: Code2, title: 'Markdown and code', text: 'Tables, lists and fenced code render properly, and every code block has its own copy button.' },
  { Icon: Gauge, title: 'Rate limits built in', text: 'Separate limits for the API and for chat keep one client from flooding the providers.' },
  { Icon: Puzzle, title: 'Room for more providers', text: 'Each provider is its own module behind a provider manager, so Gemini, Groq or Ollama can slot in beside them.' },
];

export const STACK = ['React 18', 'Vite', 'Tailwind CSS', 'Express', 'LangChain.js', 'LangGraph', 'MySQL 8', 'LangSmith'];
