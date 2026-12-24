import {
  Dumbbell,
  GraduationCap,
  Languages,
  Lightbulb,
  PenLine,
  Plane,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface Suggestion {
  icon: LucideIcon;
  title: string;
  prompt: string;
}

// Everyday ideas, so Sova feels like a general assistant and not a developer tool.
export const SUGGESTIONS: Suggestion[] = [
  { icon: Plane, title: 'Plan a trip', prompt: 'Plan a relaxed 3-day trip to Goa on a budget' },
  {
    icon: PenLine,
    title: 'Write something',
    prompt: 'Help me write a polite email asking my manager for a day off',
  },
  {
    icon: GraduationCap,
    title: 'Explain it simply',
    prompt: 'Explain how black holes work like I am 12 years old',
  },
  {
    icon: Lightbulb,
    title: 'Brainstorm ideas',
    prompt: 'Give me 10 creative name ideas for a small coffee shop',
  },
  {
    icon: UtensilsCrossed,
    title: 'Decide what to cook',
    prompt: 'What can I cook for dinner with rice, eggs and spinach?',
  },
  {
    icon: Dumbbell,
    title: 'Build a habit',
    prompt: 'Create a simple 4-week plan to start exercising regularly',
  },
  {
    icon: Languages,
    title: 'Learn a language',
    prompt: 'Teach me 10 useful Spanish phrases for travelling, with pronunciation',
  },
  {
    icon: Wallet,
    title: 'Understand money',
    prompt: 'Explain compound interest with a simple example',
  },
];
