import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { BrandPanel } from "@/features/auth/brand-panel";
import { InstallApp } from "@/features/pwa/install-app";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="w-fit" aria-label="Beranda">
          <Logo />
        </Link>
        <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10 animate-fade-up">{children}</main>
        <div className="mx-auto w-full max-w-[400px]">
          <InstallApp variant="card" />
        </div>
        <p className="text-center text-xs text-muted-foreground">Dibuat untuk tim kompetisi mahasiswa 🇮🇩</p>
      </div>
      <BrandPanel />
    </div>
  );
}
