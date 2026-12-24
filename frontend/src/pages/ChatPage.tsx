import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Moon, PanelLeftClose, PanelLeft, PenSquare, Sun, X } from 'lucide-react';
import { Sidebar } from '@/components/Sidebar';
import { MessageList } from '@/components/MessageList';
import { MessageInput, type ComposerSeed } from '@/components/MessageInput';
import { CommandPalette } from '@/components/CommandPalette';
import { ChatMenu } from '@/components/ChatMenu';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import {
  conversationToMarkdown,
  conversationToPlainText,
  downloadTextFile,
  makeFilename,
} from '@/lib/exportChat';
import { EmptyState } from '@/components/EmptyState';
import { BrandMark } from '@/components/BrandMark';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LoginDialog } from '@/components/LoginDialog';
import { SignupDialog } from '@/components/SignupDialog';
import { useAuth } from '@/context/AuthContext';
import {
  getRecentChats,
  deleteChat as apiDeleteChat,
  type NormalizedChat,
} from '@/api/chat';
import {
  getMessages,
  sendMessageToChat,
  sendMessageNew,
  type NormalizedMessage,
} from '@/api/message';
import { logout as apiLogout, deleteAccount as apiDeleteAccount } from '@/api/auth';
import { ApiError, isAuthError } from '@/api/client';
import { generateId } from '@/lib/id';
import { formatDuration, getFirstName } from '@/lib/format';

const APP_TITLE = 'Sova AI: Chat Assistant';

// Fixed positions and timings for the drifting dust in the chat area (the same on every render).
const DUST = Array.from({ length: 18 }, (_, index) => ({
  left: (index * 37 + 11) % 97,
  size: 1.5 + ((index * 13) % 3),
  duration: 16 + ((index * 7) % 14),
  delay: (index * 5) % 22,
  drift: ((index % 2 === 0 ? 1 : -1) * (14 + ((index * 11) % 36))),
}));

// Turns a failed send into a message a person can act on.
function describeSendError(err: unknown): string {
  if (err instanceof ApiError) {
    // The usage-limit response says how long until the limit resets.
    if (err.status === 429 && err.body && typeof err.body === 'object') {
      const retryAfter = (err.body as { retryAfter?: unknown }).retryAfter;
      if (typeof retryAfter === 'number' && retryAfter > 0) {
        return `You've reached your usage limit for now. It resets in about ${formatDuration(retryAfter * 1000)}.`;
      }
    }
    return err.message;
  }

  return err instanceof Error
    ? err.message
    : 'Something went wrong while sending your message.';
}

type AuthModal = 'login' | 'signup' | null;

export function ChatPage() {
  const { status, isAuthenticated, logoutFrontend, authError, user, refreshUser } = useAuth();
  const checkingSession = status === 'checking';
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [chats, setChats] = useState<NormalizedChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<NormalizedMessage[]>([]);
  const [loadingChats, setLoadingChats] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // The sidebar is open whenever the page loads. It can be collapsed while using the app.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [composerSeed, setComposerSeed] = useState<ComposerSeed | undefined>(undefined);
  const composerSeedCounter = useRef(0);

  // Puts text into the message box. Each call gets a new id, so the same text can be set again.
  const seedComposer = useCallback((text: string) => {
    composerSeedCounter.current += 1;
    setComposerSeed({ text, id: composerSeedCounter.current });
  }, []);
  const [authModal, setAuthModal] = useState<AuthModal>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  // Set when login or signup finished successfully, so closing the dialog keeps the pending message.
  const authSucceeded = useRef(false);

  // Confirm dialogs
  const [deleteChatId, setDeleteChatId] = useState<string | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const activeChatRef = useRef<string | null>(null);
  activeChatRef.current = activeChatId;
  const activeViewRevision = useRef(0);
  const messageLoadRevision = useRef(0);
  const chatsLoadRevision = useRef(0);
  const wasAuthenticated = useRef(isAuthenticated);

  const handleAuthError = useCallback(
    (err: unknown) => {
      if (isAuthError(err)) {
        logoutFrontend();
      }
    },
    [logoutFrontend],
  );

  const loadChats = useCallback(
    async (showLoading = true) => {
      // Only the newest request may update the list. A slow, older request (or one that was
      // still running when the user logged out) must not overwrite newer or cleared data.
      const requestRevision = ++chatsLoadRevision.current;

      if (showLoading) {
        setLoadingChats(true);
      }

      try {
        const recent = await getRecentChats();
        if (requestRevision === chatsLoadRevision.current) {
          setChats(recent);
        }
        return recent;
      } catch (err) {
        // A failed background refresh after sending a message is not worth an error banner.
        if (!isAuthError(err) && showLoading && requestRevision === chatsLoadRevision.current) {
          setError('Unable to load conversations. Please try again.');
        }
        handleAuthError(err);
        return [];
      } finally {
        if (showLoading) {
          setLoadingChats(false);
        }
      }
    },
    [handleAuthError],
  );

  const loadMessages = useCallback(
    async (chatId: string) => {
      const requestRevision = ++messageLoadRevision.current;
      setLoadingMessages(true);
      setError(null);
      try {
        const msgs = await getMessages(chatId);
        if (
          requestRevision === messageLoadRevision.current &&
          activeChatRef.current === chatId
        ) {
          setMessages(msgs);
        }
      } catch (err) {
        if (
          requestRevision !== messageLoadRevision.current ||
          activeChatRef.current !== chatId
        ) {
          return;
        }
        if (isAuthError(err)) {
          handleAuthError(err);
          return;
        }
        setError('Unable to load messages. Please try again.');
        setMessages([]);
      } finally {
        if (requestRevision === messageLoadRevision.current) {
          setLoadingMessages(false);
        }
      }
    },
    [handleAuthError],
  );

  // On phones the sidebar is a drawer. Opening a login or signup dialog (or finishing it) must
  // not leave the drawer open on top of the chat.
  useEffect(() => {
    setSidebarOpen(false);
  }, [authModal, isAuthenticated, paletteOpen]);

  // One soft light for the whole window. It eases toward the pointer, so the glow flows across the
  // sidebar and the chat as a single surface. Skipped on touch screens and for reduced motion.
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.3;
    let currentX = targetX;
    let currentY = targetY;
    let frame = 0;

    const tick = () => {
      currentX += (targetX - currentX) * 0.12;
      currentY += (targetY - currentY) * 0.12;

      root.style.setProperty('--gx', `${currentX.toFixed(1)}px`);
      root.style.setProperty('--gy', `${currentY.toFixed(1)}px`);
      root.style.setProperty('--nx', ((currentX / window.innerWidth) * 2 - 1).toFixed(3));
      root.style.setProperty('--ny', ((currentY / window.innerHeight) * 2 - 1).toFixed(3));

      const settled = Math.abs(targetX - currentX) < 0.4 && Math.abs(targetY - currentY) < 0.4;
      frame = settled ? 0 : window.requestAnimationFrame(tick);
    };

    const handleMove = (event: PointerEvent) => {
      targetX = event.clientX;
      targetY = event.clientY;
      if (!frame) frame = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  // Ctrl/Cmd + K opens the quick actions menu (signed-in users only).
  useEffect(() => {
    if (!isAuthenticated) {
      setPaletteOpen(false);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAuthenticated]);

  // Load chats when authenticated
  useEffect(() => {
    if (status === 'authenticated') {
      loadChats();
    }
  }, [status, loadChats]);

  // When user logs out, clear private state
  useEffect(() => {
    if (wasAuthenticated.current && !isAuthenticated) {
      activeViewRevision.current += 1;
      messageLoadRevision.current += 1;
      chatsLoadRevision.current += 1;
      activeChatRef.current = null;
      setChats([]);
      setMessages([]);
      setActiveChatId(null);
      setLoadingMessages(false);
      setError(null);
    }
    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated]);

  // After login via modal completes (isAuthenticated flips to true),
  // send the pending message if one was queued
  useEffect(() => {
    if (isAuthenticated && pendingMessage) {
      const msg = pendingMessage;
      setPendingMessage(null);
      handleSend(msg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, pendingMessage]);

  const handleSelectChat = useCallback(
    (chatId: string) => {
      if (!isAuthenticated) {
        setAuthModal('login');
        return;
      }
      if (chatId === activeChatRef.current) {
        setSidebarOpen(false);
        return;
      }
      activeViewRevision.current += 1;
      activeChatRef.current = chatId;
      setActiveChatId(chatId);
      setMessages([]);
      setError(null);
      setSidebarOpen(false);
      loadMessages(chatId);
    },
    [isAuthenticated, loadMessages],
  );

  const handleNewChat = useCallback(() => {
    if (!isAuthenticated) {
      setAuthModal('login');
      return;
    }
    setSidebarOpen(false);
    activeViewRevision.current += 1;
    messageLoadRevision.current += 1;
    activeChatRef.current = null;
    setActiveChatId(null);
    setMessages([]);
    setLoadingMessages(false);
    setError(null);
    setComposerSeed(undefined);
  }, [isAuthenticated]);

  const handleDeleteChatClick = useCallback((chatId: string) => {
    setDeleteChatId(chatId);
  }, []);

  const confirmDeleteChat = useCallback(async () => {
    if (!deleteChatId) return;
    setDeletingChat(true);
    try {
      await apiDeleteChat(deleteChatId);
      setChats((prev) => prev.filter((c) => c.id !== deleteChatId));
      if (activeChatId === deleteChatId) {
        activeViewRevision.current += 1;
        messageLoadRevision.current += 1;
        activeChatRef.current = null;
        setActiveChatId(null);
        setMessages([]);
        setLoadingMessages(false);
      }
      setDeleteChatId(null);
    } catch (err) {
      if (isAuthError(err)) {
        handleAuthError(err);
        return;
      }
      setError('Unable to delete conversation. Please try again.');
    } finally {
      setDeletingChat(false);
    }
  }, [deleteChatId, activeChatId, handleAuthError]);

  const handleSend = useCallback(
    async (content: string) => {
      if (isSending || !content.trim()) return;

      if (!isAuthenticated) {
        setPendingMessage(content);
        setAuthModal('login');
        return;
      }

      setError(null);
      setComposerSeed(undefined);

      const userMsg: NormalizedMessage = {
        id: generateId(),
        role: 'user',
        content,
      };

      const requestChatId = activeChatRef.current;
      const requestViewRevision = activeViewRevision.current;
      const isRequestViewActive = () =>
        activeViewRevision.current === requestViewRevision;

      if (requestChatId) {
        setMessages((prev) => [...prev, userMsg]);
        setIsSending(true);
        try {
          const responseMsgs = await sendMessageToChat(requestChatId, content);
          if (isRequestViewActive()) {
            setMessages((prev) => [...prev, ...responseMsgs]);
          }
          loadChats(false);
          // Keep the usage meter in the account menu current.
          void refreshUser();
        } catch (err) {
          if (isAuthError(err)) {
            // The session expired while the message was being sent. Keep the text so it is not
            // lost, and ask the user to log in again.
            handleAuthError(err);
            seedComposer(content);
            setAuthModal('login');
            return;
          }
          if (isRequestViewActive()) {
            setMessages((prev) => prev.filter((message) => message.id !== userMsg.id));
            seedComposer(content);
            setError(describeSendError(err));
          }
        } finally {
          setIsSending(false);
        }
      } else {
        setMessages((prev) => [...prev, userMsg]);
        setIsSending(true);
        try {
          const response = await sendMessageNew(content);
          if (isRequestViewActive()) {
            activeChatRef.current = response.chatId;
            setActiveChatId(response.chatId);
            // Keep the id of the message already on screen so it is not re-mounted, which lets the
            // first reply animate like every later one.
            const [serverUserMessage, ...serverReplies] = response.messages;
            setMessages([{ ...serverUserMessage, id: userMsg.id }, ...serverReplies]);
          }
          loadChats(false);
          // Keep the usage meter in the account menu current.
          void refreshUser();
        } catch (err) {
          if (isAuthError(err)) {
            handleAuthError(err);
            seedComposer(content);
            setAuthModal('login');
            return;
          }
          if (isRequestViewActive()) {
            setError(describeSendError(err));
            setMessages((prev) => prev.filter((message) => message.id !== userMsg.id));
            seedComposer(content);
          }
        } finally {
          setIsSending(false);
        }
      }
    },
    [isSending, isAuthenticated, loadChats, handleAuthError, seedComposer, refreshUser],
  );

  const handleExampleClick = useCallback((text: string) => {
    seedComposer(text + ' ');
  }, [seedComposer]);

  // Reply to part of an answer: the start of it is quoted in the message box.
  const handleQuote = useCallback(
    (text: string) => {
      const flat = text.replace(/\s+/g, ' ').trim();
      const excerpt = flat.length > 280 ? `${flat.slice(0, 280)}…` : flat;
      seedComposer(`> ${excerpt}\n\n`);
    },
    [seedComposer],
  );

  // Put one of your own messages back in the box to edit and send again.
  const handleReuse = useCallback((text: string) => seedComposer(text), [seedComposer]);

  const handleLogout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // proceed regardless
    } finally {
      logoutFrontend();
    }
  }, [logoutFrontend]);

  const handleDeleteAccount = useCallback(async () => {
    setDeletingAccount(true);
    try {
      await apiDeleteAccount();
      logoutFrontend();
      setShowDeleteAccount(false);
    } catch (err) {
      if (isAuthError(err)) {
        handleAuthError(err);
        return;
      }
      setError('Unable to delete account. Please try again.');
    } finally {
      setDeletingAccount(false);
    }
  }, [logoutFrontend, handleAuthError]);

  const activeChat = chats.find((c) => c.id === activeChatId);
  const headerTitle = activeChat?.title || 'New Chat';
  const activeChatTitle = activeChat?.title;

  const handleCopyConversation = async () => {
    try {
      await navigator.clipboard.writeText(conversationToPlainText(headerTitle, messages));
      showToast('Conversation copied to clipboard');
    } catch {
      showToast('Could not copy. Your browser blocked clipboard access.', 'error');
    }
  };

  const handleExportConversation = () => {
    downloadTextFile(makeFilename(headerTitle, 'md'), conversationToMarkdown(headerTitle, messages));
    showToast('Chat exported as a Markdown file');
  };

  // Show the conversation name in the browser tab, so several Sova tabs can be told apart.
  useEffect(() => {
    document.title = activeChatTitle ? `${activeChatTitle} · Sova` : APP_TITLE;
  }, [activeChatTitle]);

  const closeAuthModal = () => {
    setAuthModal(null);
    // A successful sign-in keeps the message a visitor typed, because it is sent right after.
    // If the dialog is simply closed, the text goes back into the message box instead of being lost.
    if (!authSucceeded.current && pendingMessage) {
      seedComposer(pendingMessage);
    }
    if (!authSucceeded.current) setPendingMessage(null);
    authSucceeded.current = false;
  };

  const authDialogs = (
    <>
      {authModal === 'login' && (
        <LoginDialog
          onClose={closeAuthModal}
          onSuccess={() => {
            authSucceeded.current = true;
          }}
          onNavigate={(page) => setAuthModal(page)}
        />
      )}
      {authModal === 'signup' && (
        <SignupDialog
          onClose={closeAuthModal}
          onSuccess={() => {
            authSucceeded.current = true;
          }}
          onNavigate={(page) => setAuthModal(page)}
        />
      )}
    </>
  );

  // Not signed in? The visitor can still type. Sending asks them to sign in first.
  const showWelcome = messages.length === 0 && !loadingMessages && !isSending;

  const composer = (
    <MessageInput
      onSend={handleSend}
      disabled={isSending || checkingSession}
      isSending={isSending}
      seed={composerSeed}
    />
  );
  return (
    <div
      ref={rootRef}
      className="surface-app relative flex h-[100dvh] overflow-hidden md:gap-2"
    >
      <div className="atmosphere" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="orb orb-c" />
        <span className="dots" />
        <span className="cursor-light" />
        <span className="grain" />
      </div>

      <div
        className={`shrink-0 md:relative md:z-10 md:flex md:flex-none md:overflow-hidden md:transition-[width,opacity,visibility] md:duration-300 md:ease-[cubic-bezier(0.22,1,0.36,1)] ${
          sidebarCollapsed ? 'md:invisible md:w-0 md:opacity-0' : 'md:w-[296px] md:opacity-100'
        }`}
      >
        <Sidebar
          chats={chats}
          activeChatId={activeChatId}
          onSelectChat={handleSelectChat}
          onNewChat={handleNewChat}
          onDeleteChat={handleDeleteChatClick}
          onLogout={handleLogout}
          onDeleteAccount={() => setShowDeleteAccount(true)}
          onLogin={() => setAuthModal('login')}
          onSignup={() => setAuthModal('signup')}
          isMobileOpen={sidebarOpen}
          onCloseMobile={() => setSidebarOpen(false)}
          loadingChats={loadingChats}
        />
      </div>

      <div className="surface-main panel-in panel-in-late relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden md:my-2 md:mr-2 md:rounded-[22px] md:border md:border-black/[0.06] md:shadow-[0_10px_40px_-18px_rgba(0,0,0,0.25)] dark:md:border-white/[0.06] dark:md:shadow-[0_20px_54px_-20px_rgba(0,0,0,0.85)]">
        <div className="panel-fx" aria-hidden="true">
          <span className="rays" />
          {DUST.map((mote, index) => (
            <span
              key={index}
              className="dust"
              style={
                {
                  left: `${mote.left}%`,
                  '--s': `${mote.size}px`,
                  '--d': `${mote.duration}s`,
                  '--delay': `-${mote.delay}s`,
                  '--dx': `${mote.drift}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* Header: sidebar control, conversation title, and quick actions */}
        <header className="chat-header absolute inset-x-0 top-0 z-20 flex h-14 items-center gap-1 px-2.5">
          <button
            onClick={() => setSidebarOpen(true)}
            className="icon-button md:hidden"
            aria-label="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            onClick={() => setSidebarCollapsed((value) => !value)}
            className="icon-button hidden md:flex"
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? (
              <PanelLeft className="h-[18px] w-[18px]" />
            ) : (
              <PanelLeftClose className="h-[18px] w-[18px]" />
            )}
          </button>
          {sidebarCollapsed && (
            <button
              onClick={handleNewChat}
              className="icon-button hidden md:flex"
              aria-label="Start a new chat"
              title="New chat"
            >
              <PenSquare className="h-[18px] w-[18px]" />
            </button>
          )}

          <div className="ml-1.5 flex min-w-0 flex-1 items-center">
            {activeChatId ? (
              <span
                key={activeChatId}
                className="fade-up truncate text-[13.5px] font-medium tracking-[-0.01em] text-gray-800 dark:text-gray-100"
              >
                {headerTitle}
              </span>
            ) : (
              <span className="flex items-center gap-2 text-[13.5px] font-medium tracking-[-0.01em] text-gray-500 dark:text-gray-400">
                <BrandMark className="h-[18px] w-[18px]" />
                Sova AI
              </span>
            )}
          </div>

          <div className="flex flex-shrink-0 items-center gap-0.5">
            {activeChatId && messages.length > 0 && (
              <ChatMenu
                onCopy={handleCopyConversation}
                onExport={handleExportConversation}
                onDelete={() => handleDeleteChatClick(activeChatId)}
              />
            )}
            <button
              onClick={toggleTheme}
              className="icon-button"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" />
              ) : (
                <Moon className="h-[18px] w-[18px]" />
              )}
            </button>
            <button onClick={handleNewChat} className="icon-button md:hidden" aria-label="New chat">
              <PenSquare className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>
        <div className="relative z-[1] flex min-h-0 w-full min-w-0 flex-1 flex-col">
          {showWelcome ? (
            <EmptyState
              onExampleClick={handleExampleClick}
              name={isAuthenticated ? getFirstName(user?.name) : undefined}
            >
              {composer}
            </EmptyState>
          ) : (
            <MessageList
              messages={messages}
              isLoadingResponse={isSending}
              errorMessage={error}
              onDismissError={() => setError(null)}
              onFollowUp={handleSend}
              onQuote={handleQuote}
              onReuse={handleReuse}
            />
          )}

          {loadingMessages && messages.length === 0 && (
            <div className="flex flex-1 items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-gray-400">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
                <span className="text-sm">Loading messages…</span>
              </div>
            </div>
          )}

          {(error || authError) && messages.length === 0 && !loadingMessages && (
            <div className="mx-auto mb-3 w-full max-w-3xl px-4 sm:px-6" role="alert">
              <div className="flex items-start gap-3 rounded-lg border border-error-200 bg-error-50 px-4 py-3 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400">
                <span className="min-w-0 flex-1">{error || authError}</span>
                {error && (
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="-mr-1 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md opacity-70 transition-opacity hover:opacity-100"
                    aria-label="Dismiss message"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {!showWelcome && composer}
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        chats={chats}
        activeChatId={activeChatId}
        isAuthenticated={isAuthenticated}
        theme={theme}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onToggleTheme={toggleTheme}
        onLogin={() => setAuthModal('login')}
        onLogout={handleLogout}
      />

      {authDialogs}

      {/* Delete chat confirmation */}
      <ConfirmDialog
        open={deleteChatId !== null}
        title="Delete conversation?"
        message="This conversation and all its messages will be permanently deleted."
        confirmLabel="Delete"
        variant="danger"
        loading={deletingChat}
        onConfirm={confirmDeleteChat}
        onCancel={() => setDeleteChatId(null)}
      />

      {/* Delete account confirmation */}
      <ConfirmDialog
        open={showDeleteAccount}
        title="Delete account?"
        message="Are you sure you want to permanently delete your account and associated data? This action cannot be undone."
        confirmLabel="Delete account"
        variant="danger"
        loading={deletingAccount}
        onConfirm={handleDeleteAccount}
        onCancel={() => setShowDeleteAccount(false)}
      />
    </div>
  );
}
