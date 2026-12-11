"use client";

import React, { useState } from "react";
import { ExternalLink, Search, Wallet, X } from "lucide-react";
import { DICT, Lang } from "@/lib/i18n";

interface SolanaProvider {
  connect: () => Promise<{ publicKey: { toString: () => string } }>;
}

interface WalletHolding {
  mint: string;
  uiAmount: number;
  decimals: number;
}

interface WalletAuditData {
  address: string;
  solBalance: number;
  tokenCount: number;
  holdings: WalletHolding[];
}

export default function WalletAuditModal({
  lang,
  open,
  onClose,
  connectedAddress,
  onConnected,
  onAutopsyMint,
}: {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  connectedAddress: string | null;
  onConnected: (addr: string) => void;
  onAutopsyMint: (mint: string) => void;
}) {
  const t = DICT[lang];
  const [addrInput, setAddrInput] = useState(connectedAddress || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<WalletAuditData | null>(null);

  if (!open) return null;

  async function inspect(addr: string) {
    const clean = addr.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/wallet-audit?address=${encodeURIComponent(clean)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Wallet inspection failed");
      setData(json);
      onConnected(clean);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to inspect wallet");
    } finally {
      setLoading(false);
    }
  }

  async function handleConnect() {
    setError(null);
    const win = window as unknown as {
      solana?: SolanaProvider;
      phantom?: { solana?: SolanaProvider };
      backpack?: { solana?: SolanaProvider };
      solflare?: SolanaProvider;
    };
    const provider =
      win.phantom?.solana || win.solana || win.backpack?.solana || win.solflare;
    if (!provider) {
      setError(t.noExt);
      return;
    }
    try {
      const resp = await provider.connect();
      const pubkey = resp.publicKey.toString();
      setAddrInput(pubkey);
      await inspect(pubkey);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection canceled");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-indigo-600" />
            <h3 className="text-base font-bold text-slate-900">
              {t.walletModalTitle}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          {t.walletModalDesc}
        </p>

        <button
          onClick={handleConnect}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
        >
          <Wallet className="h-4 w-4" />
          {t.connectExt}
        </button>

        <div className="mt-4">
          <label className="block text-xs font-medium text-slate-600">
            {t.orPaste}
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              type="text"
              value={addrInput}
              onChange={(e) => setAddrInput(e.target.value)}
              placeholder="Solana public key (base58)..."
              className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <button
              onClick={() => inspect(addrInput)}
              disabled={loading || !addrInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              {loading ? "..." : t.inspect}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {data && (
          <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">{t.solBal}</span>
              <span className="font-mono font-bold text-indigo-700">
                {data.solBalance.toFixed(4)} SOL
              </span>
            </div>

            <div className="border-t border-slate-200 pt-2.5">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
                <span>
                  {t.heldTokens} ({data.tokenCount})
                </span>
                <a
                  href={`https://solscan.io/account/${data.address}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                >
                  Solscan <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {data.holdings.length === 0 ? (
                <p className="text-xs text-slate-500">{t.noHoldings}</p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {data.holdings.map((h) => (
                    <div
                      key={h.mint}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <div>
                        <div className="font-mono text-[11px] font-medium text-slate-800">
                          {h.mint.slice(0, 8)}...{h.mint.slice(-6)}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">
                          Qty: {h.uiAmount.toLocaleString()}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          onAutopsyMint(h.mint);
                          onClose();
                        }}
                        className="rounded-md bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        {t.autopsyBtn}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
