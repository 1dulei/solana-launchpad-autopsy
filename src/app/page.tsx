"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Microscope,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Sparkles,
  Wallet,
} from "lucide-react";
import type {
  LaunchpadStudyResult,
  SampledTokenPool,
} from "@/app/api/study/route";
import type { AutopsyCandle, AutopsyHolder } from "@/app/api/autopsy/route";
import type { MintForensics } from "@/lib/solana";
import { DICT, Lang } from "@/lib/i18n";
import { CohortBarChart, LifecycleSvgChart } from "@/components/SurvivalChart";
import WalletAuditModal from "@/components/WalletAuditModal";

interface StudyResponse {
  slot: number | null;
  apiKeyUsage: {
    rateLimitPerMin: number;
    remainingMonthlyCalls: number | null;
  } | null;
  headline: {
    totalSampledPools: number;
    overall30dSurvivalPct: number;
    overall30dMortalityPct: number;
    best30dName: string;
    best30dAlivePct: number;
    harshest30dName: string;
    harshest30dDeadPct: number;
  };
  shareableThread: string;
  launchpads: LaunchpadStudyResult[];
  fetchedAt: string;
  error?: string;
}

interface AutopsyResponse {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number;
  poolCount: number;
  primaryPoolAddress: string | null;
  totalLiquidityUsd: number;
  totalVolume24hUsd: number;
  socials: {
    hasWebsite: boolean;
    hasTwitter: boolean;
    hasTelegram: boolean;
    website: string | null;
    twitter: string | null;
  };
  forensics: MintForensics;
  concentration: {
    top1Pct: number;
    top5Pct: number;
    top10Pct: number;
    holders: AutopsyHolder[];
  };
  health: {
    score: number;
    grade: string;
    signals: Array<{
      label: string;
      status: "PASS" | "WARN" | "FAIL";
      detail: string;
    }>;
  };
  candles: AutopsyCandle[];
  error?: string;
}

function fmtUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(0)}`;
}

export default function HomePage() {
  const [lang, setLang] = useState<Lang>("en");
  const t = DICT[lang];

  const [study, setStudy] = useState<StudyResponse | null>(null);
  const [loadingStudy, setLoadingStudy] = useState(true);
  const [studyError, setStudyError] = useState<string | null>(null);

  const [selectedLpId, setSelectedLpId] = useState<string>("meteora-damm-v2");
  const [sampleTab, setSampleTab] = useState<"survivors" | "casualties">(
    "survivors"
  );

  const [mintInput, setMintInput] = useState("");
  const [autopsy, setAutopsy] = useState<AutopsyResponse | null>(null);
  const [loadingAutopsy, setLoadingAutopsy] = useState(false);
  const [autopsyError, setAutopsyError] = useState<string | null>(null);

  const [copiedThread, setCopiedThread] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);

  const runAutopsy = useCallback(async (mint: string, pool?: string) => {
    const clean = mint.trim();
    if (!clean) return;
    setMintInput(clean);
    setLoadingAutopsy(true);
    setAutopsyError(null);
    try {
      const qs = new URLSearchParams({ mint: clean });
      if (pool) qs.set("pool", pool);
      const res = await fetch(`/api/autopsy?${qs.toString()}`);
      const json: AutopsyResponse = await res.json();
      if (!res.ok) throw new Error(json.error || "Autopsy failed");
      setAutopsy(json);
    } catch (e) {
      setAutopsyError(e instanceof Error ? e.message : "Autopsy error");
    } finally {
      setLoadingAutopsy(false);
    }
  }, []);

  const loadStudy = useCallback(async () => {
    setLoadingStudy(true);
    setStudyError(null);
    try {
      const res = await fetch("/api/study");
      const json: StudyResponse = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load cohort study");
      setStudy(json);
      if (json.launchpads.length > 0) {
        const bestLp = json.launchpads[0];
        setSelectedLpId(bestLp.id);
        const firstSurvivor =
          bestLp.topSurvivors[0] ??
          json.launchpads.flatMap((l) => l.topSurvivors)[0];
        if (firstSurvivor) {
          runAutopsy(firstSurvivor.mint, firstSurvivor.poolAddress);
        }
      }
    } catch (e) {
      setStudyError(e instanceof Error ? e.message : "Unexpected error");
    } finally {
      setLoadingStudy(false);
    }
  }, [runAutopsy]);

  useEffect(() => {
    loadStudy();
  }, [loadStudy]);

  const selectedLp: LaunchpadStudyResult | null =
    study?.launchpads.find((l) => l.id === selectedLpId) ??
    study?.launchpads[0] ??
    null;

  const activeSamples: SampledTokenPool[] =
    sampleTab === "survivors"
      ? selectedLp?.topSurvivors ?? []
      : selectedLp?.recentCasualties ?? [];

  async function handleCopyReport() {
    if (!study?.shareableThread) return;
    try {
      await navigator.clipboard.writeText(study.shareableThread);
      setCopiedThread(true);
      setTimeout(() => setCopiedThread(false), 2500);
    } catch {
      // ignore clipboard denial in headless
    }
  }

  function gradeColor(grade: string) {
    if (grade === "A") return "bg-teal-600 text-white";
    if (grade === "B") return "bg-indigo-600 text-white";
    if (grade === "C") return "bg-amber-500 text-white";
    return "bg-rose-600 text-white";
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900">
      {/* Top Editorial Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Microscope className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif text-base font-bold tracking-tight text-slate-900">
                  Solana Launchpad Autopsy
                </span>
                <a
                  href="https://www.coingecko.com/en/api"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  {t.poweredBy}
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
              <div className="font-mono text-[10px] tracking-wider text-slate-500">
                {t.issueTag}
                {study?.slot ? ` · SLOT #${study.slot.toLocaleString()}` : ""}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopyReport}
              disabled={!study}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              {copiedThread ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedThread ? t.copied : t.copyReport}
            </button>

            <button
              onClick={() => setLang((l) => (l === "en" ? "zh" : "en"))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5 text-indigo-600" />
              {lang === "en" ? "EN | 中文" : "中文 | EN"}
            </button>

            <button
              onClick={() => setWalletOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Wallet className="h-3.5 w-3.5" />
              {connectedWallet
                ? `${connectedWallet.slice(0, 4)}...${connectedWallet.slice(-4)}`
                : t.walletAudit}
            </button>

            <button
              onClick={loadStudy}
              disabled={loadingStudy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingStudy ? "animate-spin" : ""}`}
              />
              {t.refresh}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {/* Editorial Hero & Executive Takeaways */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="max-w-3xl">
            <h1 className="font-serif text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {t.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              {t.subtitle}
            </p>
          </div>

          {studyError && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {studyError}
            </div>
          )}

          {/* 4 Headline KPI Cards */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                {t.statSampled}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                {loadingStudy
                  ? "..."
                  : study?.headline.totalSampledPools.toLocaleString() ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                6 Solana Launchpads · 24h / 7d / 30d
              </div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-rose-700">
                {t.stat30dMort}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-rose-700">
                {loadingStudy
                  ? "..."
                  : `${study?.headline.overall30dMortalityPct.toFixed(1)}%`}
              </div>
              <div className="mt-1 text-[11px] text-rose-600/90">
                {t.stat30dSurv}:{" "}
                <strong>
                  {study?.headline.overall30dSurvivalPct.toFixed(1) ?? 0}%
                </strong>
              </div>
            </div>

            <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-teal-800">
                {t.statBest30d}
              </div>
              <div className="mt-1 font-serif text-xl font-bold text-teal-900">
                {loadingStudy ? "..." : study?.headline.best30dName}
              </div>
              <div className="mt-1 font-mono text-xs font-semibold text-teal-700">
                {study
                  ? `${study.headline.best30dAlivePct.toFixed(1)}% alive at 30d`
                  : "..."}
              </div>
            </div>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-indigo-800">
                {t.statHarshest30d}
              </div>
              <div className="mt-1 font-serif text-xl font-bold text-indigo-950">
                {loadingStudy ? "..." : study?.headline.harshest30dName}
              </div>
              <div className="mt-1 font-mono text-xs font-semibold text-indigo-700">
                {study
                  ? `${study.headline.harshest30dDeadPct.toFixed(1)}% dead at 30d`
                  : "..."}
              </div>
            </div>
          </div>

          <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            {t.methodologyNote}
          </p>
        </section>

        {/* Main 2-Column Research Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 6 COLS: Survival Matrix + Cohort Sample Explorer */}
          <div className="space-y-6 lg:col-span-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900">
                    <BarChart3 className="h-5 w-5 text-indigo-600" />
                    {t.matrixTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">{t.matrixSub}</p>
                </div>
              </div>

              {loadingStudy ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-24 animate-pulse rounded-lg bg-slate-100"
                    />
                  ))}
                </div>
              ) : study ? (
                <CohortBarChart
                  launchpads={study.launchpads}
                  selectedId={selectedLpId}
                  onSelect={(id) => setSelectedLpId(id)}
                />
              ) : null}
            </section>

            {/* Cohort Sample Explorer (Survivors vs Casualties) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-bold text-slate-900">
                    {t.explorerTitle}
                  </h2>
                  {selectedLp && (
                    <p className="text-xs text-slate-500">
                      Showing samples from{" "}
                      <strong className="text-slate-800">
                        {selectedLp.name}
                      </strong>{" "}
                      ({selectedLp.stage})
                    </p>
                  )}
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                  <button
                    onClick={() => setSampleTab("survivors")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                      sampleTab === "survivors"
                        ? "bg-white text-teal-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {t.tabSurvivors}
                  </button>
                  <button
                    onClick={() => setSampleTab("casualties")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                      sampleTab === "casualties"
                        ? "bg-white text-rose-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Skull className="h-3.5 w-3.5" />
                    {t.tabCasualties}
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                {activeSamples.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    No samples in this slice for {selectedLp?.name}. Try switching tabs or launchpads.
                  </div>
                ) : (
                  activeSamples.map((s) => {
                    const isActive = autopsy?.mint === s.mint;
                    return (
                      <div
                        key={`${s.poolAddress}-${s.mint}`}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                          isActive
                            ? "border-indigo-500 bg-indigo-50/40"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {s.imageUrl ? (
                            <img
                              src={s.imageUrl}
                              alt={s.symbol}
                              className="h-8 w-8 rounded-full border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 font-mono text-[10px] font-bold text-slate-600">
                              {s.symbol.slice(0, 3)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-mono text-sm font-bold text-slate-900">
                                {s.symbol}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                                  s.vitalStatus === "ALIVE"
                                    ? "bg-teal-100 text-teal-800"
                                    : s.vitalStatus === "FADING"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {s.vitalStatus}
                              </span>
                              {s.ageDays !== null && (
                                <span className="font-mono text-[10px] text-slate-400">
                                  {s.ageDays}d old
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {s.pairName} · 24h Vol: {fmtUsd(s.volume24hUsd)} ·
                              Depth: {fmtUsd(s.reserveUsd)}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => runAutopsy(s.mint, s.poolAddress)}
                          className="shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          {t.autopsyBtn}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          {/* RIGHT 6 COLS: Deep Token Forensic Autopsy Lab */}
          <div className="space-y-6 lg:col-span-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3">
                <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-slate-900">
                  <Activity className="h-5 w-5 text-teal-600" />
                  {t.autopsyLabTitle}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {t.autopsyLabSub}
                </p>
              </div>

              {/* Manual SPL Mint Autopsy Search */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAutopsy(mintInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={mintInput}
                  onChange={(e) => setMintInput(e.target.value)}
                  placeholder={t.mintPlaceholder}
                  className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loadingAutopsy || !mintInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {t.runAutopsy}
                </button>
              </form>

              {autopsyError && (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {autopsyError}
                </div>
              )}

              {loadingAutopsy ? (
                <div className="mt-5 flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs text-slate-500">
                  Running CoinGecko Pro /top_holders + Solana RPC mint forensics...
                </div>
              ) : autopsy ? (
                <div className="mt-5 space-y-5">
                  {/* Token Header + Health Grade */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center gap-3">
                      {autopsy.imageUrl ? (
                        <img
                          src={autopsy.imageUrl}
                          alt={autopsy.symbol}
                          className="h-11 w-11 rounded-full border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-200 font-mono text-xs font-bold text-slate-700">
                          {autopsy.symbol.slice(0, 4)}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-mono text-lg font-bold text-slate-900">
                            {autopsy.symbol}
                          </h3>
                          <span className="text-xs text-slate-500">
                            {autopsy.name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500">
                          <span>
                            {autopsy.mint.slice(0, 6)}...{autopsy.mint.slice(-6)}
                          </span>
                          <span>·</span>
                          <span>{autopsy.poolCount} pools</span>
                          <a
                            href={`https://solscan.io/token/${autopsy.mint}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-indigo-600 hover:underline"
                          >
                            Solscan <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                          {t.healthGrade}
                        </div>
                        <div className="font-mono text-sm font-bold text-slate-800">
                          {autopsy.health.score} / 100
                        </div>
                      </div>
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-xl font-serif text-2xl font-bold shadow-sm ${gradeColor(
                          autopsy.health.grade
                        )}`}
                      >
                        {autopsy.health.grade}
                      </div>
                    </div>
                  </div>

                  {/* Solana On-Chain Authority & Forensic Signals */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs">
                      <span className="font-medium text-slate-600">
                        {t.mintAuth}
                      </span>
                      {autopsy.forensics.mintAuthorityRenounced ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                          <ShieldCheck className="h-4 w-4" />
                          {t.renounced}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                          <ShieldAlert className="h-4 w-4" />
                          {t.activeRisk}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs">
                      <span className="font-medium text-slate-600">
                        {t.freezeAuth}
                      </span>
                      {autopsy.forensics.freezeAuthorityRenounced ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                          <ShieldCheck className="h-4 w-4" />
                          {t.renounced}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                          <ShieldAlert className="h-4 w-4" />
                          {t.activeRisk}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Signal Checklist */}
                  <div className="space-y-1.5">
                    {autopsy.health.signals.map((sig) => (
                      <div
                        key={sig.label}
                        className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 font-semibold text-slate-800">
                          {sig.status === "PASS" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                          ) : sig.status === "WARN" ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                          ) : (
                            <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                          )}
                          {sig.label}
                        </div>
                        <span className="text-right text-[11px] text-slate-600">
                          {sig.detail}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* 30-Day Lifecycle Chart */}
                  <div>
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                      {t.lifecycleTitle}
                    </h4>
                    <LifecycleSvgChart
                      candles={autopsy.candles}
                      loading={loadingAutopsy}
                    />
                  </div>

                  {/* Top-10 Whale Concentration */}
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                        {t.holdersTitle}
                      </h4>
                      <div className="flex gap-3 font-mono text-[11px]">
                        <span>
                          {t.top1Whale}:{" "}
                          <strong>
                            {autopsy.concentration.top1Pct.toFixed(1)}%
                          </strong>
                        </span>
                        <span>
                          {t.top10Whales}:{" "}
                          <strong
                            className={
                              autopsy.concentration.top10Pct > 50
                                ? "text-rose-600"
                                : "text-indigo-700"
                            }
                          >
                            {autopsy.concentration.top10Pct.toFixed(1)}%
                          </strong>
                        </span>
                      </div>
                    </div>

                    {autopsy.concentration.holders.length === 0 ? (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                        Top-10 holder snapshot unavailable for this token.
                      </div>
                    ) : (
                      <div className="overflow-hidden rounded-lg border border-slate-200">
                        <table className="w-full text-left font-mono text-[11px]">
                          <thead className="bg-slate-50 text-slate-500">
                            <tr>
                              <th className="px-3 py-2">#</th>
                              <th className="px-3 py-2">Wallet Address</th>
                              <th className="px-3 py-2 text-right">Supply %</th>
                              <th className="px-3 py-2 text-right">Value</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {autopsy.concentration.holders.slice(0, 8).map((h) => (
                              <tr key={h.address} className="hover:bg-slate-50">
                                <td className="px-3 py-1.5 text-slate-400">
                                  {h.rank}
                                </td>
                                <td className="px-3 py-1.5">
                                  <a
                                    href={`https://solscan.io/account/${h.address}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-indigo-600 hover:underline"
                                  >
                                    {h.address.slice(0, 6)}...
                                    {h.address.slice(-5)}
                                  </a>
                                  {h.label && (
                                    <span className="ml-1.5 rounded bg-slate-100 px-1 py-0.5 text-[9px] text-slate-600">
                                      {h.label}
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-1.5 text-right font-semibold text-slate-800">
                                  {h.percentage.toFixed(2)}%
                                </td>
                                <td className="px-3 py-1.5 text-right text-slate-600">
                                  {fmtUsd(h.valueUsd)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </main>

      {/* Official CoinGecko Attribution Footer */}
      <footer className="mt-10 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <span>Onchain Launchpad Cohorts, Top-10 Holders &amp; OHLCV Data powered by</span>
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
            >
              CoinGecko API
              <ExternalLink className="h-3 w-3" />
            </a>
            <span className="text-slate-300">|</span>
            <span>Mint &amp; Freeze Forensics verified via Solana Mainnet RPC</span>
          </div>
          <a
            href="https://github.com/1dulei/solana-launchpad-autopsy"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-slate-800 hover:underline"
          >
            GitHub: 1dulei/solana-launchpad-autopsy
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </footer>

      <WalletAuditModal
        lang={lang}
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        connectedAddress={connectedWallet}
        onConnected={(addr) => setConnectedWallet(addr)}
        onAutopsyMint={(mint) => runAutopsy(mint)}
      />
    </div>
  );
}
