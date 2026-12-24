// crypto.randomUUID only exists in secure contexts (https or localhost). Opening the dev
// server from a phone over http://192.168.x.x would otherwise crash while sending a message.
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
