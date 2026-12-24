import { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { getGreeting } from '@/lib/format';
import { trackPointer } from '@/lib/pointerGlow';
import { SUGGESTIONS } from '@/lib/suggestions';

const VISIBLE_SUGGESTIONS = 4;

function pickRandom<T>(items: T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

interface EmptyStateProps {
  onExampleClick: (text: string) => void;
  /** First name of the signed-in user, used in the greeting. */
  name?: string;
  /** The message box, shown centered under the greeting (like Claude's home screen). */
  children?: React.ReactNode;
}

export function EmptyState({ onExampleClick, name, children }: EmptyStateProps) {
  // Picked once per time the welcome screen appears (every new chat shows a fresh mix).
  const suggestions = useMemo(() => pickRandom(SUGGESTIONS, VISIBLE_SUGGESTIONS), []);
  const greeting = useMemo(() => getGreeting(new Date(), Boolean(name)), [name]);

  return (
    <div className="welcome-scene relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 pb-10 pt-20 sm:px-8">
      <div className="fade-up relative mb-8 flex max-w-2xl flex-col items-center text-center">
        <div className="logo-tile float-slow mb-6 flex h-[60px] w-[60px] items-center justify-center rounded-[20px]">
          <BrandMark className="h-8 w-8" />
        </div>
        <h1 className="font-display text-[34px] font-normal leading-[1.12] text-gray-950 dark:text-white sm:text-[48px]">
          {greeting}
          {name && (
            <>
              , <span className="gradient-text">{name}</span>
            </>
          )}
        </h1>
      </div>

      {children && (
        <div className="fade-up relative mb-6 w-full max-w-3xl" style={{ animationDelay: '120ms' }}>
          {children}
        </div>
      )}

      <div className="relative w-full max-w-[600px]">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {suggestions.map(({ icon: Icon, title, prompt }, index) => (
            <button
              key={title}
              type="button"
              onClick={() => onExampleClick(prompt)}
              onPointerMove={(event) => trackPointer(event, '--cx', '--cy')}
              style={{ animationDelay: `${180 + index * 70}ms` }}
              className={`suggestion-card glow-card press fade-up group flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-16px_rgba(0,0,0,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 ${
                index === VISIBLE_SUGGESTIONS - 1 ? 'max-sm:hidden' : ''
              }`}
            >
              <span
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-black/[0.05] text-gray-600 transition-colors duration-200 group-hover:bg-gray-900 group-hover:text-white dark:bg-white/[0.07] dark:text-gray-300 dark:group-hover:bg-white dark:group-hover:text-gray-900"
                aria-hidden="true"
              >
                <Icon className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold leading-tight text-gray-800 dark:text-gray-100">
                  {title}
                </span>
                <span className="mt-0.5 block truncate text-[12px] leading-snug text-gray-500 dark:text-gray-400">
                  {prompt}
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="fade-up mt-5 flex justify-center" style={{ animationDelay: '480ms' }}>
          <button
            type="button"
            onClick={() => onExampleClick(SUGGESTIONS[Math.floor(Math.random() * SUGGESTIONS.length)].prompt)}
            className="press group inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium text-gray-500 transition-colors duration-200 hover:bg-black/[0.05] hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-500 dark:text-gray-400 dark:hover:bg-white/[0.07] dark:hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5 transition-transform duration-500 group-hover:rotate-[180deg]" />
            Surprise me
          </button>
        </div>
      </div>
    </div>
  );
}
