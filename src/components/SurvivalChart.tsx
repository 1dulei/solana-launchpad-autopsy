"use client";

import React from "react";
import type { LaunchpadStudyResult } from "@/app/api/study/route";
import type { AutopsyCandle } from "@/app/api/autopsy/route";

export function CohortBarChart({
  launchpads,
  selectedId,
  onSelect,
}: {
  launchpads: LaunchpadStudyResult[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-indigo-500" />
          24h Active %
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-teal-500" />
          7-Day Survival %
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-500" />
          30-Day Survival %
        </span>
      </div>

      <div className="space-y-3">
        {launchpads.map((lp) => {
          const isSel = lp.id === selectedId;
          return (
            <button
              key={lp.id}
              onClick={() => onSelect(lp.id)}
              className={`w-full rounded-lg border p-3 text-left transition ${
                isSel
                  ? "border-indigo-500 bg-indigo-50/60 shadow-sm"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: lp.color }}
                  />
                  <span className="text-sm font-semibold text-slate-900">
                    {lp.name}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    {lp.stage}
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-500">
                  30d Dead:{" "}
                  <strong className="text-rose-600">
                    {lp.cohorts.d30.deadPct.toFixed(1)}%
                  </strong>
                </span>
              </div>

              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="w-8 text-slate-500">24h</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all"
                      style={{
                        width: `${Math.max(2, lp.cohorts.h24.alivePct)}%`,
                      }}
                    />
                  </div>
                  <span className="w-12 text-right font-semibold text-slate-800">
                    {lp.cohorts.h24.alivePct.toFixed(1)}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-8 text-slate-500">7d</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-teal-500 transition-all"
                      style={{
                        width: `${Math.max(2, lp.cohorts.d7.alivePct)}%`,
                      }}
                    />
                  </div>
                  <span className="w-12 text-right font-semibold text-slate-800">
                    {lp.cohorts.d7.alivePct.toFixed(1)}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="w-8 text-slate-500">30d</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-rose-500 transition-all"
                      style={{
                        width: `${Math.max(2, lp.cohorts.d30.alivePct)}%`,
                      }}
                    />
                  </div>
                  <span className="w-12 text-right font-semibold text-slate-800">
                    {lp.cohorts.d30.alivePct.toFixed(1)}%
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function fmtPrice(n: number): string {
  if (n >= 1) return `$${n.toFixed(4)}`;
  if (n >= 0.0001) return `$${n.toFixed(6)}`;
  return `$${n.toExponential(2)}`;
}

export function LifecycleSvgChart({
  candles,
  loading,
}: {
  candles: AutopsyCandle[];
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-500">
        Loading 30-day CoinGecko Pro OHLCV lifecycle...
      </div>
    );
  }

  if (!candles || candles.length < 2) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-500">
        Insufficient daily candles (typical for newborn or dead 0-trade pools).
      </div>
    );
  }

  const w = 640;
  const h = 180;
  const padL = 62;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const cw = w - padL - padR;
  const ch = h - padT - padB;

  const closes = candles.map((c) => c.close);
  const minP = Math.min(...closes);
  const maxP = Math.max(...closes);
  const range = Math.max(maxP - minP, minP * 0.01 || 1e-9);
  const maxVol = Math.max(1, ...candles.map((c) => c.volume));

  const xOf = (i: number) => padL + (i / Math.max(candles.length - 1, 1)) * cw;
  const yOf = (p: number) => padT + ch - ((p - minP) / range) * ch;

  const lineD = candles
    .map((c, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(c.close).toFixed(1)}`)
    .join(" ");

  const areaD = `${lineD} L${xOf(candles.length - 1).toFixed(1)},${(padT + ch).toFixed(1)} L${padL},${(padT + ch).toFixed(1)} Z`;

  const fmtDate = (ts: number) => {
    const d = new Date(ts * 1000);
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-44 w-full">
        <defs>
          <linearGradient id="lifeFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((r) => {
          const y = padT + r * ch;
          const v = maxP - r * range;
          return (
            <g key={r}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="#64748B"
                fontSize="10"
                fontFamily="monospace"
              >
                {fmtPrice(v)}
              </text>
            </g>
          );
        })}

        {/* Volume bars */}
        {candles.map((c, i) => {
          const bh = (c.volume / maxVol) * 32;
          return (
            <rect
              key={`v-${c.timestamp}`}
              x={xOf(i) - 3}
              y={padT + ch - bh}
              width={6}
              height={Math.max(1.5, bh)}
              fill="rgba(13,148,136,0.22)"
              rx={1}
            />
          );
        })}

        <path d={areaD} fill="url(#lifeFill)" />
        <path
          d={lineD}
          fill="none"
          stroke="#4F46E5"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {[0, Math.floor(candles.length / 2), candles.length - 1].map((idx) => (
          <text
            key={`d-${idx}`}
            x={xOf(idx)}
            y={h - 6}
            textAnchor={
              idx === 0 ? "start" : idx === candles.length - 1 ? "end" : "middle"
            }
            fill="#64748B"
            fontSize="10"
            fontFamily="monospace"
          >
            {fmtDate(candles[idx].timestamp)}
          </text>
        ))}
      </svg>
    </div>
  );
}
