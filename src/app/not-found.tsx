import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="flex flex-col items-center text-center">
        <Logo />
        <p className="mt-10 text-6xl font-extrabold tracking-tight text-primary">404</p>
        <h1 className="mt-2 text-xl font-bold">Halaman tidak ditemukan</h1>
        <p className="mt-1 text-sm text-muted-foreground">The page you&apos;re looking for doesn&apos;t exist or you don&apos;t have access.</p>
        <Button asChild className="mt-6"><Link href="/dashboard">Go to dashboard</Link></Button>
      </div>
    </div>
  );
}
