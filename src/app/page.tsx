import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Landing } from "@/features/landing/landing";
import { getUserId } from "@/lib/auth";
import { APP_NAME } from "@/lib/constants";

const title = `${APP_NAME} — Ruang kerja untuk tim kompetisi mahasiswa`;
const description =
  "Diskusi, tugas, tenggat, deliverable, file, dan AI dalam satu ruang kerja tim kompetisi. Mulai gratis, satu harga per ruang kerja tanpa biaya per orang.";
// Only use a domain that is actually configured.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  ...(siteUrl ? { metadataBase: new URL(siteUrl), alternates: { canonical: "/" } } : {}),
  openGraph: {
    title,
    description,
    siteName: APP_NAME,
    type: "website",
    locale: "id_ID",
    ...(siteUrl ? { url: "/", images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: APP_NAME }] } : {}),
  },
};

export default async function Home() {
  // Signed-in users go straight to their workspace, as before.
  if (await getUserId()) redirect("/dashboard");
  return <Landing />;
}
