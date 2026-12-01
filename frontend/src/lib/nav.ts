import {
  Building2,
  CalendarDays,
  FileText,
  Home,
  KanbanSquare,
  LayoutTemplate,
  Mail,
  Plus,
  Settings,
  TrendingUp,
  Trophy,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { tk } from './i18n';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  shortcut?: string[];
  /** Extra words the command palette matches on. */
  keywords?: string[];
}

/** Single source of truth for navigation: sidebar and command palette both read this. */
export const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: tk('Apply'),
    items: [
      { to: '/', label: tk('Home'), icon: Home, keywords: ['dashboard', 'stats'] },
      { to: '/new', label: tk('New application'), icon: Plus, shortcut: ['Alt', 'N'], keywords: ['job', 'paste', 'description'] },
      { to: '/research', label: tk('Company research'), icon: Building2, keywords: ['recruiter', 'linkedin', 'contact', 'company'] },
      { to: '/emails', label: tk('Emails'), icon: Mail, keywords: ['email', 'mail', 'cover', 'letter', 'follow-up', 'subject', 'objet'] },
      { to: '/editor', label: tk('CV editor'), icon: FileText, keywords: ['latex', 'workspace', 'compile', 'pdf'] },
      { to: '/tracker', label: tk('Tracker'), icon: KanbanSquare, keywords: ['applications', 'kanban', 'status'] },
      { to: '/agenda', label: tk('Agenda'), icon: CalendarDays, keywords: ['calendar', 'calendrier', 'reminder', 'rappel', 'todo', 'check'] },
    ],
  },
  {
    label: tk('Results'),
    items: [
      { to: '/insights', label: tk('Insights'), icon: TrendingUp, keywords: ['stats', 'analytics', 'what works', 'rate', 'statistiques'] },
      { to: '/offers', label: tk('Compare offers'), icon: Trophy, keywords: ['offer', 'salary', 'salaire', 'offre', 'compare'] },
    ],
  },
  {
    label: tk('Library'),
    items: [
      { to: '/profile', label: tk('My profile'), icon: UserRound, keywords: ['experience', 'projects', 'skills', 'master'] },
      { to: '/templates', label: tk('Templates & countries'), icon: LayoutTemplate, keywords: ['region', 'europe', 'format', 'country', 'pays', 'photo'] },
    ],
  },
];

export const settingsItem: NavItem = {
  to: '/settings',
  label: tk('Settings'),
  icon: Settings,
  keywords: ['api', 'keys', 'theme', 'groq', 'gemini', 'account'],
};

export const allNavItems = [...navGroups.flatMap((g) => g.items), settingsItem];
