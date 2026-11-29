import { BottomNav } from '@/components/layout/bottom-nav';
import { Footer } from '@/components/layout/footer';
import { Header } from '@/components/layout/header';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      {/* pb-28 on phones keeps content clear of the floating bottom bar */}
      <main id="main" className="mx-auto min-h-[70dvh] max-w-7xl px-4 pb-28 pt-6 sm:px-6 md:pb-0 md:pt-8">
        {children}
      </main>
      <Footer />
      <BottomNav />
    </>
  );
}
