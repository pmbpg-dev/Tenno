'use client';
import { ChartColumn, CreditCard, LayoutDashboard, Package, Store, UserRound } from 'lucide-react';
import { DashboardShell, type NavItem } from '@/components/dashboard/shell';
import { dash } from '@/constants/fa-dashboard';

const ITEMS: NavItem[] = [
  { href: '/seller', label: dash.sellerNav.overview, icon: LayoutDashboard, exact: true },
  { href: '/seller/products', label: dash.sellerNav.products, icon: Package },
  { href: '/seller/store', label: dash.sellerNav.store, icon: Store },
  { href: '/seller/analytics', label: dash.sellerNav.analytics, icon: ChartColumn },
  { href: '/seller/subscription', label: dash.sellerNav.subscription, icon: CreditCard },
  { href: '/profile', label: dash.sellerNav.profile, icon: UserRound, exact: true },
];

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell role="SELLER" title="پنل فروشنده" items={ITEMS}>{children}</DashboardShell>;
}
