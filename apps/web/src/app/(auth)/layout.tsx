import Link from 'next/link';
import { ThemeIconButton } from '@/components/layout/theme-toggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <header className="mx-auto flex w-full max-w-md items-center justify-between py-5">
        <Link href="/" className="text-2xl font-bold tracking-[0.2em]">TENNO</Link>
        <ThemeIconButton />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center pb-16">{children}</main>
    </div>
  );
}
