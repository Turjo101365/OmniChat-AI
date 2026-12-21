import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Trash2, Pencil, Check, X, User, PanelLeftClose, BarChart3 } from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { formatDate, getProviderBadgeInfo, dayGroup } from '../utils/helpers';
import apiService from '../services/api';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import { useAuth } from '../context/AuthContext';

const GROUP_ORDER = ['Today', 'Yesterday', 'This week', 'Earlier'];
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

export default function Sidebar({ isOpen, setIsOpen }) {
  const { user } = useAuth();
  const {
    conversations,
    currentConversationId,
    selectConversation,
    startNewChat,
    deleteConversation,
    renameConversation,
    conversationsLoading,
  } = useChat();

  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [dbStatus, setDbStatus] = useState(null); // null = unknown yet

  useEffect(() => {
    let alive = true;
    apiService
      .getHealth()
      .then((res) => alive && setDbStatus(res?.database === 'connected' ? 'connected' : 'offline'))
      .catch(() => alive && setDbStatus('unreachable'));
    return () => {
      alive = false;
    };
  }, []);

  const closeOnMobile = () => {
    if (window.innerWidth < 768) setIsOpen(false);
  };

  const groups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = conversations.filter((c) => (c.title || '').toLowerCase().includes(q));
    const map = {};
    list.forEach((c) => {
      const g = dayGroup(c.updated_at || c.created_at);
      (map[g] = map[g] || []).push(c);
    });
    return GROUP_ORDER.filter((g) => map[g]).map((g) => [g, map[g]]);
  }, [conversations, searchQuery]);

  const startRenaming = (c, e) => {
    e.stopPropagation();
    setEditingId(c.id);
    setEditTitle(c.title);
  };

  const handleSaveRename = (id, e) => {
    e.stopPropagation();
    if (editTitle.trim()) renameConversation(id, editTitle);
    setEditingId(null);
  };

  const handleCancelRename = (e) => {
    e.stopPropagation();
    setEditingId(null);
  };

  const handleDelete = (id, e) => {
    e.stopPropagation();
    deleteConversation(id);
    setConfirmDeleteId(null);
  };

  const status = {
    connected: { dot: 'bg-ok', text: 'History is being saved' },
    offline: { dot: 'bg-warn', text: 'Database offline, history not saved' },
    unreachable: { dot: 'bg-bad', text: 'Server not reachable' },
  }[dbStatus] || { dot: 'bg-faint', text: 'Checking the server…' };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div onClick={() => setIsOpen(false)} className="fixed inset-0 z-40 bg-ink/30 backdrop-blur-[2px] md:hidden" aria-hidden="true" />
      )}

      <aside
        aria-label="Conversations"
        className={`fixed inset-y-0 left-0 z-50 flex w-[288px] flex-col border-r border-rule bg-soft transition-transform duration-300 ease-out md:static md:translate-x-0 ${
          isOpen ? 'translate-x-0 shadow-lift' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between px-4">
          <Logo />
          <button
            onClick={() => setIsOpen(false)}
            className="rounded-lg p-2 text-mute hover:bg-panel hover:text-ink md:hidden"
            aria-label="Close the conversation list"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>

        {/* New chat + search */}
        <div className="space-y-2.5 px-3 pb-3">
          <button
            onClick={() => {
              startNewChat();
              closeOnMobile();
            }}
            className="btn-primary w-full justify-between py-2.5"
          >
            <span className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              New chat
            </span>
            <kbd className="rounded border border-paper/20 px-1.5 py-0.5 font-mono text-[10px] text-paper/70">
              {isMac ? '⌘K' : 'Ctrl K'}
            </kbd>
          </button>

          <label className="relative block">
            <span className="sr-only">Search chats</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats"
              className="field w-full py-2 pl-8 pr-3 text-sm placeholder:text-faint"
            />
          </label>
        </div>

        {/* Conversation list */}
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {conversationsLoading ? (
            <div className="space-y-2 px-2 pt-2" aria-label="Loading chats">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-11 animate-pulse rounded-xl bg-rule/70" />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <div className="mx-2 mt-2 rounded-xl border border-dashed border-rule-strong px-4 py-6 text-center text-xs leading-5 text-mute">
              {searchQuery ? 'No chats match that search.' : 'Your chats will show up here once you send a message.'}
            </div>
          ) : (
            groups.map(([group, items]) => (
              <div key={group} className="mt-3 first:mt-1">
                <p className="label px-3 pb-1.5 !text-[10px] !text-faint">{group}</p>
                <ul className="space-y-0.5">
                  {items.map((c) => {
                    const isActive = c.id === currentConversationId;
                    const badge = getProviderBadgeInfo(c.provider);
                    return (
                      <li key={c.id}>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            selectConversation(c.id);
                            closeOnMobile();
                          }}
                          onKeyDown={(e) => {
                            if ((e.key === 'Enter' || e.key === ' ') && editingId !== c.id) {
                              e.preventDefault();
                              selectConversation(c.id);
                              closeOnMobile();
                            }
                          }}
                          aria-current={isActive ? 'true' : undefined}
                          className={`group relative flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm transition ${
                            isActive ? 'bg-panel text-ink shadow-card' : 'text-mute hover:bg-panel/70 hover:text-ink'
                          }`}
                        >
                          {isActive && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-accent" />}

                          {editingId === c.id ? (
                            <div className="flex w-full items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="field flex-1 px-2 py-1 text-sm"
                                autoFocus
                                aria-label="New chat name"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveRename(c.id, e);
                                  if (e.key === 'Escape') handleCancelRename(e);
                                }}
                              />
                              <button onClick={(e) => handleSaveRename(c.id, e)} className="rounded-md p-1 text-ok hover:bg-ok-soft" aria-label="Save name">
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button onClick={handleCancelRename} className="rounded-md p-1 text-mute hover:bg-soft" aria-label="Cancel renaming">
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{c.title}</span>
                                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-faint">
                                  <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                                  {badge.short}
                                  <span aria-hidden="true">·</span>
                                  {formatDate(c.updated_at || c.created_at)}
                                </span>
                              </div>

                              <div
                                className={`flex items-center gap-0.5 transition-opacity ${
                                  confirmDeleteId === c.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                                }`}
                              >
                                {confirmDeleteId === c.id ? (
                                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      onClick={(e) => handleDelete(c.id, e)}
                                      className="rounded-md bg-bad px-2 py-0.5 text-[11px] font-semibold text-white hover:opacity-90"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setConfirmDeleteId(null);
                                      }}
                                      className="rounded-md p-1 text-mute hover:text-ink"
                                      aria-label="Keep this chat"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <button
                                      onClick={(e) => startRenaming(c, e)}
                                      className="rounded-md p-1 text-faint hover:bg-soft hover:text-ink"
                                      aria-label={`Rename ${c.title}`}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setConfirmDeleteId(c.id);
                                      }}
                                      className="rounded-md p-1 text-faint hover:bg-bad-soft hover:text-bad"
                                      aria-label={`Delete ${c.title}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        {/* Footer: who and whether history is saved */}
        <div className="flex items-center justify-between gap-2 border-t border-rule px-3 py-3">
          <Link
            to="/account"
            className="flex min-w-0 items-center gap-2.5 rounded-lg p-1 -m-1 hover:bg-soft"
            title={user?.guest ? 'Private guest session: create an account to keep it' : 'Your account'}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-rule-strong bg-panel text-mute">
              <User className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{!user ? 'Account' : user.guest ? 'Guest session' : user.name}</p>
              <p className="flex items-center gap-1.5 truncate text-[11px] text-mute" title={status.text}>
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.dot}`} />
                <span className="truncate">{status.text}</span>
              </p>
            </div>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            <Link
              to="/usage"
              aria-label="Usage"
              title="Tokens and cost"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-rule-strong bg-panel text-mute transition hover:border-ink/30 hover:text-ink"
            >
              <BarChart3 className="h-4 w-4" />
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </aside>
    </>
  );
}
