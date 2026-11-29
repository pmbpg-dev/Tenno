'use client';
import { ChartColumn, CreditCard, Flag, Image, LayoutDashboard, Layers, Store, Tags, Users } from 'lucide-react';
import { DashboardShell, type NavItem } from '@/components/dashboard/shell';
import { dash } from '@/constants/fa-dashboard';

const ITEMS: NavItem[] = [
  { href: '/admin', label: dash.adminNav.overview, icon: LayoutDashboard, exact: true },
  { href: '/admin/sellers', label: dash.adminNav.sellers, icon: Store },
  { href: '/admin/users', label: dash.adminNav.users, icon: Users },
  { href: '/admin/subscriptions', label: dash.adminNav.subscriptions, icon: CreditCard },
  { href: '/admin/categories', label: dash.adminNav.categories, icon: Tags },
  { href: '/admin/collections', label: dash.adminNav.collections, icon: Layers },
  { href: '/admin/banners', label: dash.adminNav.banners, icon: Image },
  { href: '/admin/reports', label: dash.adminNav.reports, icon: Flag },
  { href: '/admin/analytics', label: dash.adminNav.analytics, icon: ChartColumn },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell role="ADMIN" title="پنل مدیریت" items={ITEMS}>{children}</DashboardShell>;
}
