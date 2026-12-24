import type { NormalizedMessage } from '@/api/message';

// Plain-text / Markdown copies of a conversation, built entirely in the browser.
export function conversationToMarkdown(title: string, messages: NormalizedMessage[]): string {
  const lines = [`# ${title}`, ''];

  for (const message of messages) {
    if (message.role === 'system') continue;
    lines.push(message.role === 'user' ? '**You**' : '**Sova**', '', message.content.trim(), '');
  }

  return `${lines.join('\n').trim()}\n`;
}

export function conversationToPlainText(title: string, messages: NormalizedMessage[]): string {
  const lines = [title, ''];

  for (const message of messages) {
    if (message.role === 'system') continue;
    lines.push(`${message.role === 'user' ? 'You' : 'Sova'}: ${message.content.trim()}`, '');
  }

  return `${lines.join('\n').trim()}\n`;
}

export function makeFilename(title: string, extension: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);

  return `${slug || 'sova-chat'}.${extension}`;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/markdown') {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the file.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
