import { Copy, Check, Volume2, VolumeX, Quote, Pencil } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { LoadingIndicator } from './LoadingIndicator';
import type { NormalizedMessage } from '@/api/message';
import { BrandMark } from './BrandMark';

interface MessageBubbleProps {
  message: NormalizedMessage | { role: 'assistant'; content: ''; loading?: boolean };
  isLast?: boolean;
  className?: string;
  isTyping?: boolean;
  onTypingProgress?: () => void;
  /** Puts a quote of this reply into the message box, so the user can reply to part of it. */
  onQuote?: (text: string) => void;
  /** Puts this message back into the message box so it can be edited and sent again. */
  onReuse?: (text: string) => void;
}

const CAN_SPEAK = typeof window !== 'undefined' && 'speechSynthesis' in window;

// Reading Markdown symbols and code aloud sounds terrible, so reduce a reply to its prose.
function toSpeakableText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' (code block skipped) ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTime(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

const actionButtonClass =
  'press inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 focus-visible:opacity-100 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-gray-200';

const userActionClass =
  'press flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-gray-400 opacity-0 transition-opacity hover:bg-gray-100 hover:text-gray-700 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-white/[0.06] dark:hover:text-gray-200 [@media(hover:none)]:hidden';

export const MessageBubble = memo(function MessageBubble({
  message,
  className,
  isTyping = false,
  onTypingProgress,
  onQuote,
  onReuse,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const typingProgressCallback = useRef(onTypingProgress);
  typingProgressCallback.current = onTypingProgress;
  const isSpeakingRef = useRef(false);
  const [typingProgress, setTypingProgress] = useState<{
    messageId: string;
    visibleCharacters: number;
  } | null>(null);

  const characters = useMemo(() => Array.from(message.content), [message.content]);
  const isUser = message.role === 'user';
  const isLoading = 'loading' in message && message.loading;
  const messageId = 'id' in message ? message.id : 'loading';
  const createdAt = 'createdAt' in message ? message.createdAt : undefined;
  const timeLabel = useMemo(() => formatTime(createdAt), [createdAt]);

  const visibleCharacters =
    isTyping && typingProgress && typingProgress.messageId === messageId
      ? typingProgress.visibleCharacters
      : isTyping
        ? 0
        : characters.length;

  const visibleContent = characters.slice(0, visibleCharacters).join('');

  useEffect(() => {
    if (!isTyping) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTypingProgress({
        messageId,
        visibleCharacters: characters.length,
      });
      return;
    }

    let visible = 0;
    const duration = Math.min(1800, Math.max(360, characters.length * 2.2));
    const steps = Math.min(75, Math.max(15, Math.ceil(duration / 24)));
    const step = Math.max(1, Math.ceil(characters.length / steps));

    const intervalId = window.setInterval(() => {
      visible = Math.min(visible + step, characters.length);
      setTypingProgress({ messageId, visibleCharacters: visible });
      typingProgressCallback.current?.();

      if (visible >= characters.length) {
        window.clearInterval(intervalId);
      }
    }, duration / steps);

    return () => window.clearInterval(intervalId);
  }, [characters.length, isTyping, messageId]);

  // Stop reading aloud if this message disappears (for example when switching chats).
  useEffect(
    () => () => {
      if (isSpeakingRef.current) window.speechSynthesis.cancel();
    },
    [],
  );

  const handleCopy = () => {
    if (!message.content) return;

    navigator.clipboard.writeText(message.content).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      },
      () => setCopied(false),
    );
  };

  const handleSpeak = useCallback(() => {
    if (!CAN_SPEAK) return;

    if (isSpeakingRef.current) {
      window.speechSynthesis.cancel();
      isSpeakingRef.current = false;
      setSpeaking(false);
      return;
    }

    const spokenText = toSpeakableText(message.content);
    if (!spokenText) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = document.documentElement.lang || navigator.language || 'en-US';

    const finish = () => {
      isSpeakingRef.current = false;
      setSpeaking(false);
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    isSpeakingRef.current = true;
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, [message.content]);

  if (isLoading) {
    return (
      <div className="conversation-message px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <div className="mb-3 flex items-center gap-2">
            <BrandMark className="h-6 w-6 rounded-lg shadow-sm ring-1 ring-black/5 dark:ring-white/10" />
            <span className="text-xs font-semibold tracking-wide text-gray-700 dark:text-gray-200">
              Sova
            </span>
          </div>
          <LoadingIndicator />
        </div>
      </div>
    );
  }

  return (
    <div className={`conversation-message group px-4 py-4 sm:px-6 ${className || ''}`}>
      <div className="mx-auto max-w-4xl">
        {isUser ? (
          <div className="flex items-center justify-end gap-0.5">
            {onReuse && (
              <button
                type="button"
                onClick={() => onReuse(message.content)}
                className={userActionClass}
                aria-label="Edit and resend"
                title="Edit and resend"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className={userActionClass}
              aria-label={copied ? 'Copied' : 'Copy your message'}
              title="Copy"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <div className="user-message ml-1 max-w-[88%] rounded-[22px] rounded-br-[8px] px-5 py-3 text-[15px] leading-7 sm:max-w-[78%]">
              <p className="whitespace-pre-wrap break-words">{message.content}</p>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-2.5 flex items-center gap-2">
              <BrandMark className="h-6 w-6 rounded-lg shadow-sm ring-1 ring-black/5 dark:ring-white/10" />
              <span className="text-xs font-semibold tracking-wide text-gray-700 dark:text-gray-200">
                Sova
              </span>
              {timeLabel && (
                <span className="text-[11px] text-gray-400 dark:text-gray-500">{timeLabel}</span>
              )}
            </div>

            <div className="assistant-message-content min-w-0 text-[15px] leading-[1.8] text-gray-800 dark:text-gray-200">
              {visibleContent && <MarkdownRenderer content={visibleContent} />}
              {isTyping && visibleCharacters < characters.length && (
                <span className="typing-caret" aria-hidden="true" />
              )}
            </div>

            {message.content && (
              <div className="mt-2 flex flex-wrap items-center gap-1 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                <button
                  type="button"
                  onClick={handleCopy}
                  className={actionButtonClass}
                  aria-label="Copy message"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                {onQuote && (
                  <button
                    type="button"
                    onClick={() => onQuote(message.content)}
                    className={actionButtonClass}
                    aria-label="Quote this reply"
                  >
                    <Quote className="h-3.5 w-3.5" />
                    <span>Quote</span>
                  </button>
                )}

                {CAN_SPEAK && (
                  <button
                    type="button"
                    onClick={handleSpeak}
                    className={actionButtonClass}
                    aria-label={speaking ? 'Stop reading aloud' : 'Read aloud'}
                    aria-pressed={speaking}
                  >
                    {speaking ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Read aloud</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
});
