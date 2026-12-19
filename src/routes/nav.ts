import {
  Award,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  History,
  Inbox,
  Layers,
  LayoutDashboard,
  Mail,
  PenLine,
  PenSquare,
  Route as RouteIcon,
  TrendingUp,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from '@/types/domain'

export interface NavItem {
  to: string
  label: string
  /** Phase of the PRD in which this screen is built; absent when it exists already. */
  phase?: number
  end?: boolean
  /** Heading this item sits under in the lead and admin menus. */
  group?: string
  icon: LucideIcon
}

export const areaLabel: Record<Role, string> = {
  student: 'Student',
  stack_lead: 'Stack lead',
  admin: 'Admin',
}

export const navByRole: Record<Role, NavItem[]> = {
  student: [
    { to: '/dashboard', label: 'Overview', end: true, icon: LayoutDashboard },
    { to: '/dashboard/stack', label: 'My stack', icon: RouteIcon },
    { to: '/dashboard/progress', label: 'Progress', icon: TrendingUp },
    { to: '/dashboard/exam', label: 'Final exam', icon: PenSquare },
    { to: '/dashboard/certificate', label: 'Certificate', icon: Award },
    { to: '/dashboard/profile', label: 'Profile', icon: UserRound },
  ],
  stack_lead: [
    { to: '/lead', label: 'Overview', end: true, icon: LayoutDashboard },
    { to: '/lead/content', label: 'Content', group: 'Teaching', icon: BookOpen },
    { to: '/lead/exam', label: 'Final exam', group: 'Teaching', icon: PenSquare },
    { to: '/lead/reviews', label: 'Review queue', group: 'Teaching', icon: ClipboardCheck },
    { to: '/lead/applications', label: 'Applications', group: 'People', icon: Inbox },
    { to: '/lead/students', label: 'Students', group: 'People', icon: GraduationCap },
    { to: '/lead/profile', label: 'Profile', icon: UserRound },
  ],
  admin: [
    { to: '/admin', label: 'Overview', end: true, icon: LayoutDashboard },
    { to: '/admin/stacks', label: 'Stacks', group: 'Learning', icon: Layers },
    { to: '/admin/content', label: 'Content', group: 'Learning', icon: BookOpen },
    { to: '/admin/exam', label: 'Final exams', group: 'Learning', icon: PenSquare },
    { to: '/admin/reviews', label: 'Review queue', group: 'Learning', icon: ClipboardCheck },
    { to: '/admin/applications', label: 'Applications', group: 'People', icon: Inbox },
    { to: '/admin/students', label: 'Students', group: 'People', icon: GraduationCap },
    { to: '/admin/invitations', label: 'Lead invitations', group: 'People', icon: Mail },
    { to: '/admin/users', label: 'Users', group: 'People', icon: Users },
    { to: '/admin/certificates', label: 'Certificates', group: 'Records', icon: Award },
    { to: '/admin/signatories', label: 'Signatories', group: 'Records', icon: PenLine },
    { to: '/admin/audit', label: 'Audit log', group: 'Records', icon: History },
    { to: '/admin/profile', label: 'Profile', icon: UserRound },
  ],
}
