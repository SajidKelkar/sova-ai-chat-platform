import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUp, Loader2, Mic } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { IS_TOUCH_DEVICE } from '@/lib/platform';

const MAX_LENGTH = 20000;
// One line of text is 44px tall; anything taller means the text wraps onto a second line.
const WRAP_HEIGHT_PX = 56;
// Once the buttons are stacked they stay stacked until the text is clearly short again.
const SHORT_TEXT_CHARS = 24;
// How tall the text area may grow before it scrolls.
const MAX_TEXTAREA_HEIGHT_PX = 280;
// The counter appears only when the limit is getting close.
const COUNTER_THRESHOLD = 17000;

// An unsent message survives a page refresh, and the last sent one can be recalled with the Up arrow.
const DRAFT_KEY = 'sova-draft';
const LAST_SENT_KEY = 'sova-last-sent';

function readStored(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeStored(key: string, value: string) {
  try {
    if (value) {
      sessionStorage.setItem(key, value);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Storage can be unavailable (private mode). Drafts are a nicety, not a requirement.
  }
}

export interface ComposerSeed {
  text: string;
  /** Changes on every request, so setting the same text twice still updates the box. */
  id: number;
}

interface MessageInputProps {
  onSend: (content: string) => void;
  disabled: boolean;
  isSending: boolean;
  seed?: ComposerSeed;
}

// ---- Voice input (browser speech recognition). Hidden where the browser does not offer it. ----
interface SpeechAlternativeLike {
  transcript: string;
}
interface SpeechResultLike {
  length: number;
  [index: number]: SpeechAlternativeLike;
}
interface SpeechEventLike {
  results: { length: number; [index: number]: SpeechResultLike };
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const SpeechRecognitionImpl: SpeechRecognitionConstructor | undefined =
  typeof window === 'undefined'
    ? undefined
    : (
        window as unknown as {
          SpeechRecognition?: SpeechRecognitionConstructor;
          webkitSpeechRecognition?: SpeechRecognitionConstructor;
        }
      ).SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: SpeechRecognitionConstructor;
        }
      ).webkitSpeechRecognition;

export function MessageInput({
  onSend,
  disabled,
  isSending,
  seed,
}: MessageInputProps) {
  const [text, setText] = useState(() => seed?.text || readStored(DRAFT_KEY));
  const [listening, setListening] = useState(false);
  // True when the text is long or has several lines. The voice button then sits above the send
  // button instead of beside it, which gives the text area the full width.
  const [stacked, setStacked] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const textBeforeSpeechRef = useRef('');
  const wasSending = useRef(false);
  const { showToast } = useToast();

  const adjustHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, MAX_TEXTAREA_HEIGHT_PX)}px`;
  }, []);

  useEffect(() => {
    if (seed) {
      setText(seed.text);
    }
  }, [seed]);

  useEffect(() => {
    adjustHeight();
    writeStored(DRAFT_KEY, text);
  }, [adjustHeight, text]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    setStacked((wasStacked) => {
      if (!text) return false;
      if (text.includes('\n')) return true;
      if (!wasStacked) return textarea.scrollHeight > WRAP_HEIGHT_PX;
      // Already stacked: the text area is now wider, so measuring would flip it back and forth.
      return text.length > SHORT_TEXT_CHARS;
    });
  }, [text]);

  // Stacking the buttons changes the width of the text area, so fit its height again.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => adjustHeight());
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [adjustHeight]);

  // Ready to type as soon as the chat opens (desktop only, so phones do not pop the keyboard).
  useEffect(() => {
    if (!IS_TOUCH_DEVICE && !isSending) {
      textareaRef.current?.focus({ preventScroll: true });
    }
    // Only on first show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The box is disabled while a reply is generated, which drops focus. Put it back when the
  // reply arrives, but only on devices with a precise pointer so phones do not pop the keyboard.
  useEffect(() => {
    if (wasSending.current && !isSending) {
      if (!IS_TOUCH_DEVICE) {
        textareaRef.current?.focus();
      }
    }
    wasSending.current = isSending;
  }, [isSending]);

  // Focus the box when an example prompt or a restored message is placed in it, with the cursor at the end.
  useEffect(() => {
    if (seed && !isSending && !IS_TOUCH_DEVICE) {
      const textarea = textareaRef.current;
      textarea?.focus();
      window.requestAnimationFrame(() => {
        textarea?.setSelectionRange(textarea.value.length, textarea.value.length);
      });
    }
    // Only react to a new seed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  // Press "/" anywhere (outside a text field) to jump into the message box.
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const typingSomewhere =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (typingSomewhere || document.querySelector('[aria-modal="true"]')) return;

      event.preventDefault();
      textareaRef.current?.focus();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Stop listening if the box goes away.
  useEffect(() => () => recognitionRef.current?.abort(), []);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  const startListening = () => {
    if (!SpeechRecognitionImpl || disabled || listening) return;

    const recognition = new SpeechRecognitionImpl();
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    textBeforeSpeechRef.current = text ? `${text.replace(/\s+$/, '')} ` : '';

    recognition.onresult = (event) => {
      // Rebuild the spoken text from every result so repeated events never duplicate words.
      let spoken = '';
      for (let i = 0; i < event.results.length; i += 1) {
        spoken += event.results[i][0].transcript;
      }
      setText((textBeforeSpeechRef.current + spoken).slice(0, MAX_LENGTH));
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        showToast('Microphone access is blocked. Allow it in your browser settings to use voice input.', 'error');
      } else if (event.error === 'no-speech') {
        showToast("I didn't hear anything. Try again.", 'info');
      } else if (event.error !== 'aborted') {
        showToast('Voice input is not available right now.', 'error');
      }
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  };

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    stopListening();
    writeStored(LAST_SENT_KEY, trimmed);
    // Clear the saved draft right away. When the first message is sent, this box is replaced by a
    // new one at the bottom of the chat, and that new box must not bring the sent text back.
    writeStored(DRAFT_KEY, '');
    onSend(trimmed);
    setText('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter confirms a character while typing with an input method editor (Chinese, Japanese,
    // Korean, and others). It must not send the half-written message.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    // Up arrow in an empty box brings back the last message you sent, to edit and send again.
    if (event.key === 'ArrowUp' && !text) {
      const lastSent = readStored(LAST_SENT_KEY);
      if (lastSent) {
        event.preventDefault();
        setText(lastSent);
      }
      return;
    }

    // On phones and tablets Enter starts a new line (the send button sends), like other chat apps.
    if (event.key === 'Enter' && !event.shiftKey && !IS_TOUCH_DEVICE) {
      event.preventDefault();
      handleSend();
    }
  };

  const canSend = text.trim().length > 0 && !disabled;
  const showCounter = text.length >= COUNTER_THRESHOLD;

  return (
    <div className="w-full shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl">
        <div className="chat-composer flex items-end gap-1.5 rounded-[26px] py-2.5 pl-4 pr-2.5 sm:pl-5">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
            onKeyDown={handleKeyDown}
            disabled={isSending}
            maxLength={MAX_LENGTH}
            rows={1}
            placeholder={listening ? 'Listening…' : 'Message Sova'}
            className="max-h-[280px] min-h-11 flex-1 resize-none bg-transparent px-1 py-2.5 text-[15.5px] leading-6 text-gray-900 outline-none placeholder:text-gray-400 disabled:opacity-70 dark:text-gray-100 dark:placeholder:text-gray-500"
            aria-label="Message input"
          />

          <div
            className={`mb-0.5 flex flex-shrink-0 gap-1.5 ${stacked ? 'flex-col items-center' : 'items-center'}`}
          >
          {SpeechRecognitionImpl && (
            <button
              type="button"
              onClick={listening ? stopListening : startListening}
              disabled={disabled}
              className={`press relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition-colors duration-150 disabled:opacity-40 ${
                listening
                  ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                  : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/[0.08] dark:hover:text-gray-200'
              }`}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              aria-pressed={listening}
            >
              {listening && (
                <span className="absolute inset-0 animate-ping rounded-full bg-gray-500/30" aria-hidden="true" />
              )}
              <Mic className="relative h-[18px] w-[18px]" />
            </button>
          )}

          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className="send-button flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full"
            aria-label={isSending ? 'Sending message' : 'Send message'}
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
            )}
          </button>
          </div>
        </div>

        <p className="mt-2.5 text-center text-[11px] text-gray-400 dark:text-gray-500">
          {showCounter ? (
            <span
              className={text.length >= MAX_LENGTH ? 'font-semibold text-gray-900 dark:text-white' : ''}
              role="status"
            >
              {text.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()} characters
              {text.length >= MAX_LENGTH ? ' (limit reached)' : ''}
            </span>
          ) : (
            <>
              Sova can make mistakes, so double-check important info.
            </>
          )}
        </p>
      </div>
    </div>
  );
}
