import type { NormalizedChat } from '@/api/chat';

export interface ChatGroup {
  label: string;
  chats: NormalizedChat[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Groups chats the way people expect to scan them: Today, Yesterday, then older buckets.
// The input order (newest first, as sent by the server) is kept inside every group.
export function groupChatsByDate(chats: NormalizedChat[], now: Date = new Date()): ChatGroup[] {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const buckets: ChatGroup[] = [
    { label: 'Today', chats: [] },
    { label: 'Yesterday', chats: [] },
    { label: 'Previous 7 days', chats: [] },
    { label: 'Previous 30 days', chats: [] },
    { label: 'Older', chats: [] },
  ];

  for (const chat of chats) {
    const time = chat.updatedAt ? new Date(chat.updatedAt).getTime() : NaN;

    let index = 4;
    if (Number.isFinite(time)) {
      if (time >= startOfToday) index = 0;
      else if (time >= startOfToday - DAY_MS) index = 1;
      else if (time >= startOfToday - 7 * DAY_MS) index = 2;
      else if (time >= startOfToday - 30 * DAY_MS) index = 3;
    }

    buckets[index].chats.push(chat);
  }

  return buckets.filter((bucket) => bucket.chats.length > 0);
}
