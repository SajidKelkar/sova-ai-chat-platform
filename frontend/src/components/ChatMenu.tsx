import { useEffect, useRef, useState } from 'react';
import { Copy, Download, MoreHorizontal, Trash2 } from 'lucide-react';

interface ChatMenuProps {
  onCopy: () => void;
  onExport: () => void;
  onDelete: () => void;
}

// "More" menu in the chat header, for actions on the open conversation.
export function ChatMenu({ onCopy, onExport, onDelete }: ChatMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  const itemClass =
    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/[0.06]';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="icon-button"
        aria-label="Chat options"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreHorizontal className="h-[18px] w-[18px]" />
      </button>

      {open && (
        <div
          role="menu"
          className="fade-up absolute right-0 top-[calc(100%+6px)] z-40 w-56 overflow-hidden rounded-xl border border-gray-200/80 bg-white p-1 shadow-[0_16px_40px_rgba(0,0,0,0.16)] dark:border-white/[0.08] dark:bg-[#1f1f23] dark:shadow-[0_16px_40px_rgba(0,0,0,0.4)]"
        >
          <button role="menuitem" type="button" onClick={choose(onCopy)} className={itemClass}>
            <Copy className="h-4 w-4 text-gray-400" />
            Copy conversation
          </button>
          <button role="menuitem" type="button" onClick={choose(onExport)} className={itemClass}>
            <Download className="h-4 w-4 text-gray-400" />
            Export as Markdown
          </button>
          <div className="my-1 border-t border-gray-100 dark:border-white/[0.07]" />
          <button
            role="menuitem"
            type="button"
            onClick={choose(onDelete)}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-error-600 transition-colors hover:bg-red-50 dark:text-error-400 dark:hover:bg-red-500/[0.08]"
          >
            <Trash2 className="h-4 w-4" />
            Delete chat
          </button>
        </div>
      )}
    </div>
  );
}
