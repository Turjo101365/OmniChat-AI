import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import ChatWindow from '../components/ChatWindow';
import { useChat } from '../hooks/useChat';

export default function Chat() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { startNewChat } = useChat();

  // Ctrl+K or Cmd+K starts a new chat, as the sidebar hint says
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        startNewChat();
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startNewChat]);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-paper text-ink">
      <Sidebar isOpen={isSidebarOpen} setIsOpen={setIsSidebarOpen} />
      <ChatWindow onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)} />
    </div>
  );
}
