import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { BrandMark } from './BrandMark';

// Free AI models can be slow. Tell the user the reply is still coming instead of leaving
// three dots on screen that look frozen.
function useElapsedSeconds() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const intervalId = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  return seconds;
}

export function LoadingIndicator() {
  const seconds = useElapsedSeconds();
  const label =
    seconds >= 25
      ? 'This is taking longer than usual. Hang tight…'
      : seconds >= 10
        ? 'Still thinking…'
        : 'Thinking…';

  return (
    <div
      className="flex w-fit items-center gap-3 rounded-full border border-gray-200/80 bg-white/80 py-2.5 pl-4 pr-5 shadow-[0_2px_8px_rgba(0,0,0,0.04)] dark:border-white/[0.08] dark:bg-white/[0.035] dark:shadow-none"
      role="status"
      aria-label="Sova is thinking"
    >
      <span className="thinking-dots flex items-center gap-1" aria-hidden="true">
        <span className="thinking-dot [animation-delay:0ms]" />
        <span className="thinking-dot [animation-delay:140ms]" />
        <span className="thinking-dot [animation-delay:280ms]" />
      </span>
      <span className="shimmer-text text-[13px] font-medium" aria-live="polite">
        {label}
      </span>
    </div>
  );
}

export function FullPageLoader({
  label = 'Loading…',
}: {
  label?: string;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white dark:bg-[#111113]">
      <div className="flex flex-col items-center gap-3">
        <div className="relative">
          <div className="absolute -inset-2 rounded-2xl bg-primary-500/10 blur-lg" />
          <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-white/80 bg-white shadow-[0_8px_25px_rgba(0,0,0,0.10)] dark:border-white/[0.08] dark:bg-white/[0.04]">
            <BrandMark className="h-full w-full" />
          </div>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {label}
        </p>
      </div>
    </div>
  );
}

export function InlineLoader({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label && <span>{label}</span>}
    </div>
  );
}
