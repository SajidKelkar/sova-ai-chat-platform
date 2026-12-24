import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, X } from 'lucide-react';
import { MessageBubble } from './MessageBubble';
import type { NormalizedMessage } from '@/api/message';

interface MessageListProps {
  messages: NormalizedMessage[];
  isLoadingResponse: boolean;
  errorMessage: string | null;
  onDismissError?: () => void;
  /** Sends a follow-up question right away (used by the quick follow-up buttons). */
  onFollowUp?: (text: string) => void;
  onQuote?: (text: string) => void;
  onReuse?: (text: string) => void;
}

// Within this distance from the bottom the view keeps following new messages.
const FOLLOW_DISTANCE_PX = 200;
// Further than this from the bottom the "jump to latest" button appears.
const JUMP_BUTTON_DISTANCE_PX = 400;

// One-tap ways to continue a conversation.
const FOLLOW_UPS = [
  { label: 'Explain simpler', prompt: 'Can you explain that in simpler terms?' },
  { label: 'Make it shorter', prompt: 'Can you make that shorter?' },
  { label: 'Give an example', prompt: 'Can you give me a concrete example?' },
  { label: 'Go deeper', prompt: 'Can you go into more detail?' },
];

export function MessageList({
  messages,
  isLoadingResponse,
  errorMessage,
  onDismissError,
  onFollowUp,
  onQuote,
  onReuse,
}: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previousMessageIds = useRef(new Set(messages.map((message) => message.id)));
  const previousMessageCount = useRef(0);
  // Whether the user was at the bottom before the newest content appeared. It is tracked on
  // scroll, because measuring after the new message rendered always looks "far from the bottom".
  const followLatest = useRef(true);
  const [enteringMessageId, setEnteringMessageId] = useState<string | null>(null);
  const [typingMessageId, setTypingMessageId] = useState<string | null>(null);
  const [showJumpButton, setShowJumpButton] = useState(false);

  const keepAtBottomWhileTyping = useCallback(() => {
    window.requestAnimationFrame(() => {
      const list = listRef.current;
      if (!list || list.scrollHeight - list.scrollTop - list.clientHeight > 140) return;
      list.scrollTop = list.scrollHeight;
    });
  }, []);

  const handleScroll = useCallback(() => {
    const list = listRef.current;
    if (!list) return;

    const distance = list.scrollHeight - list.scrollTop - list.clientHeight;
    followLatest.current = distance < FOLLOW_DISTANCE_PX;
    setShowJumpButton(distance > JUMP_BUTTON_DISTANCE_PX);
  }, []);

  const jumpToLatest = useCallback(() => {
    followLatest.current = true;
    setShowJumpButton(false);
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, []);

  useLayoutEffect(() => {
    const addedMessages = messages.filter(
      (message) => !previousMessageIds.current.has(message.id),
    );
    const newMessage = addedMessages.length === 1 ? addedMessages[0] : null;

    setEnteringMessageId(newMessage?.id ?? null);
    setTypingMessageId(
      newMessage?.role === 'assistant' ? newMessage.id : null,
    );

    previousMessageIds.current = new Set(messages.map((message) => message.id));
  }, [messages]);

  useEffect(() => {
    const addedCount = messages.length - previousMessageCount.current;
    previousMessageCount.current = messages.length;

    // Opening a saved conversation adds many messages at once. Always jump to its end.
    const isBulkLoad = addedCount > 2;
    // After the user sends something they expect to see it.
    const lastIsUserMessage = messages[messages.length - 1]?.role === 'user';

    if (isBulkLoad || lastIsUserMessage || followLatest.current) {
      endRef.current?.scrollIntoView({
        behavior: isBulkLoad ? 'auto' : 'smooth',
        block: 'nearest',
      });
      followLatest.current = true;
      setShowJumpButton(false);
    } else if (addedCount > 0) {
      // The user is reading earlier messages. Do not pull the view away; point to the new reply.
      setShowJumpButton(true);
    }
  }, [messages, isLoadingResponse]);

  const lastMessage = messages[messages.length - 1];
  const showFollowUps =
    !!onFollowUp && !isLoadingResponse && !errorMessage && lastMessage?.role === 'assistant';

  return (
    <div className="relative flex min-h-0 w-full min-w-0 flex-1 flex-col">
      <div
        ref={listRef}
        onScroll={handleScroll}
        className="min-h-0 w-full min-w-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto w-full max-w-4xl pb-6 pt-[4.5rem]">
          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              className={msg.id === enteringMessageId ? 'message-enter' : undefined}
              isTyping={msg.id === typingMessageId}
              onTypingProgress={keepAtBottomWhileTyping}
              onQuote={onQuote}
              onReuse={onReuse}
            />
          ))}

          {isLoadingResponse && (
            <MessageBubble message={{ role: 'assistant', content: '', loading: true }} />
          )}

          {showFollowUps && (
            <div
              key={lastMessage.id}
              className="fade-up flex flex-wrap gap-2 px-4 pb-2 pt-1 sm:px-6"
              // A freshly typed reply finishes revealing after ~2s, so the buttons wait for it.
              style={{ animationDelay: lastMessage.id === typingMessageId ? '1900ms' : '0ms' }}
              aria-label="Follow-up suggestions"
              role="group"
            >
              <div className="mx-auto flex w-full max-w-4xl flex-wrap gap-2">
                {FOLLOW_UPS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => onFollowUp?.(item.prompt)}
                    className="press rounded-full border border-gray-200 bg-white/70 px-3.5 py-1.5 text-[12.5px] font-medium text-gray-600 transition-colors hover:border-gray-400 hover:bg-white hover:text-gray-900 dark:border-white/[0.1] dark:bg-white/[0.03] dark:text-gray-300 dark:hover:border-white/[0.3] dark:hover:bg-white/[0.07] dark:hover:text-white"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {errorMessage && (
            <div
              className="pop-in mx-4 mb-4 flex items-start gap-3 rounded-xl border border-gray-300 bg-gray-100 px-4 py-3 text-sm text-gray-800 dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-gray-100 sm:mx-6"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span className="min-w-0 flex-1 font-medium">{errorMessage}</span>
              {onDismissError && (
                <button
                  type="button"
                  onClick={onDismissError}
                  className="-mr-1 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md opacity-70 transition-opacity hover:opacity-100"
                  aria-label="Dismiss message"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          <div ref={endRef} className="h-1" />
        </div>
      </div>

      {showJumpButton && (
        <button
          type="button"
          onClick={jumpToLatest}
          className="absolute bottom-3 left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-[0_6px_18px_rgba(0,0,0,0.16)] transition-colors active:scale-95 hover:bg-gray-50 hover:text-gray-900 dark:border-white/[0.12] dark:bg-[#232327] dark:text-gray-300 dark:hover:bg-[#2a2a2f] dark:hover:text-white"
          aria-label="Scroll to latest message"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
