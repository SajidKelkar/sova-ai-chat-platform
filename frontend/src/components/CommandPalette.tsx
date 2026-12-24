import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CornerDownLeft,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  PenSquare,
  Search,
  Sun,
} from 'lucide-react';
import type { NormalizedChat } from '@/api/chat';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  chats: NormalizedChat[];
  activeChatId: string | null;
  isAuthenticated: boolean;
  theme: 'light' | 'dark';
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onToggleTheme: () => void;
  onLogin: () => void;
  onLogout: () => void;
}

interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  keywords: string;
  run: () => void;
}

const MAX_RESULTS = 12;

// Ctrl/Cmd + K: jump to a chat or run an action without touching the mouse.
export function CommandPalette({
  open,
  onClose,
  chats,
  activeChatId,
  isAuthenticated,
  theme,
  onSelectChat,
  onNewChat,
  onToggleTheme,
  onLogin,
  onLogout,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const commands = useMemo<Command[]>(() => {
    const actions: Command[] = [
      {
        id: 'new-chat',
        label: 'New chat',
        icon: <PenSquare className="h-4 w-4" />,
        keywords: 'new chat start conversation compose',
        run: onNewChat,
      },
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        icon: theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
        keywords: 'theme dark light appearance mode',
        run: onToggleTheme,
      },
      isAuthenticated
        ? {
            id: 'logout',
            label: 'Log out',
            icon: <LogOut className="h-4 w-4" />,
            keywords: 'logout sign out account',
            run: onLogout,
          }
        : {
            id: 'login',
            label: 'Log in',
            icon: <LogIn className="h-4 w-4" />,
            keywords: 'login sign in account',
            run: onLogin,
          },
    ];

    const chatCommands: Command[] = isAuthenticated
      ? chats.map((chat) => ({
          id: `chat-${chat.id}`,
          label: chat.title,
          hint: chat.id === activeChatId ? 'Current chat' : undefined,
          icon: <MessageSquare className="h-4 w-4" />,
          keywords: chat.title.toLowerCase(),
          run: () => onSelectChat(chat.id),
        }))
      : [];

    return [...actions, ...chatCommands];
  }, [
    chats,
    activeChatId,
    isAuthenticated,
    theme,
    onSelectChat,
    onNewChat,
    onToggleTheme,
    onLogin,
    onLogout,
  ]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = needle
      ? commands.filter(
          (command) =>
            command.label.toLowerCase().includes(needle) || command.keywords.includes(needle),
        )
      : commands;
    return matches.slice(0, MAX_RESULTS);
  }, [commands, query]);

  // Start fresh every time the palette opens.
  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  // Escape closes the menu even if keyboard focus has moved out of it.
  useEffect(() => {
    if (!open) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);

  // Keep the highlighted row in range and visible while arrowing through results.
  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(results.length - 1, 0)));
  }, [results.length]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, results]);

  if (!open) return null;

  const runCommand = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (results.length ? (index + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (results.length ? (index - 1 + results.length) % results.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runCommand(results[activeIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command menu"
      onKeyDown={handleKeyDown}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[10px]" onClick={onClose} />

      <div className="fade-up relative w-full max-w-[560px] overflow-hidden rounded-2xl border border-gray-200/80 bg-white/90 backdrop-blur-2xl shadow-[0_30px_90px_rgba(0,0,0,0.3)] dark:border-white/[0.1] dark:bg-[#1c1c1f]/85">
        <div className="flex items-center gap-3 border-b border-gray-100 px-4 dark:border-white/[0.07]">
          <Search className="h-4 w-4 flex-shrink-0 text-gray-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search chats or type a command…"
            aria-label="Search chats or type a command"
            className="h-14 w-full bg-transparent text-[15px] text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
          />
          <span className="kbd flex-shrink-0 text-gray-400">Esc</span>
        </div>

        <ul ref={listRef} className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {results.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
              Nothing matches “{query.trim()}”.
            </li>
          )}

          {results.map((command, index) => {
            const isActive = index === activeIndex;
            return (
              <li key={command.id} role="option" aria-selected={isActive}>
                <button
                  type="button"
                  data-active={isActive}
                  onMouseMove={() => setActiveIndex(index)}
                  onClick={() => runCommand(command)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition-colors ${
                    isActive
                      ? 'bg-brand-1/10 text-gray-900 dark:bg-brand-1/20 dark:text-white'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  <span className={isActive ? 'text-brand-1' : 'text-gray-400'}>{command.icon}</span>
                  <span className="min-w-0 flex-1 truncate">{command.label}</span>
                  {command.hint && (
                    <span className="text-xs text-gray-400 dark:text-gray-500">{command.hint}</span>
                  )}
                  {isActive && <CornerDownLeft className="h-3.5 w-3.5 text-gray-400" />}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-4 border-t border-gray-100 px-4 py-2.5 text-[11px] text-gray-400 dark:border-white/[0.07] dark:text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="kbd">↑</span>
            <span className="kbd">↓</span> to move
          </span>
          <span className="flex items-center gap-1.5">
            <span className="kbd">↵</span> to open
          </span>
        </div>
      </div>
    </div>
  );
}
