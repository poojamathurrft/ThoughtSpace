import { BarChart3, BookOpen, CalendarDays, FolderKanban, GraduationCap, HandCoins, LayoutDashboard, Lightbulb, ListChecks, MessageSquareText, Plane, Settings, Sprout, Trophy, Users, Bell, UserRound, type LucideIcon } from 'lucide-react';
import type { Role } from '@/auth/auth';

export interface NavItem { to: string; label: string; icon: LucideIcon; roles: Role[] | 'all'; ready?: boolean }
const A: Role[] = ['ADMIN'];
export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: 'all', ready: true },
  { to: '/tasks', label: 'Tasks', icon: ListChecks, roles: 'all' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, roles: 'all' },
  { to: '/team', label: 'Team', icon: Users, roles: A, ready: true },
  { to: '/ideas', label: 'Ideas', icon: Lightbulb, roles: 'all' },
  { to: '/points', label: 'Points & Rewards', icon: Trophy, roles: 'all' },
  { to: '/growth', label: 'Growth & Learning', icon: Sprout, roles: 'all' },
  { to: '/learning', label: 'Learning Goals', icon: GraduationCap, roles: ['INTERN'] },
  { to: '/feedback', label: 'Feedback', icon: MessageSquareText, roles: 'all' },
  { to: '/reimbursements', label: 'Reimbursements', icon: HandCoins, roles: 'all' },
  { to: '/leave', label: 'Leave', icon: Plane, roles: 'all' },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, roles: 'all' },
  { to: '/knowledge', label: 'Knowledge', icon: BookOpen, roles: 'all' },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: A },
  { to: '/notifications', label: 'Notifications', icon: Bell, roles: 'all' },
  { to: '/settings', label: 'Settings', icon: Settings, roles: A },
  { to: '/profile', label: 'Profile', icon: UserRound, roles: ['INTERN'] },
];
export const navFor = (role: Role) => NAV.filter((n) => n.roles === 'all' || n.roles.includes(role));
