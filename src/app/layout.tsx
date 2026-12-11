import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Solana Launchpad Autopsy | 24h / 7d / 30d Survival & Whale Study",
  description:
    "Empirical data journalism study measuring Solana launchpad token survival rates, zombie mortality, Top-10 whale concentration, and on-chain Mint/Freeze authority forensics powered by CoinGecko Pro API.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8F9FA] text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
