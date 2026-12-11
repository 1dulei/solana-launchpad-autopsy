import { NextRequest, NextResponse } from "next/server";
import { fetchWalletHoldings, isValidSolanaAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const address = (searchParams.get("address") || "").trim();

    if (!isValidSolanaAddress(address)) {
      return NextResponse.json(
        { error: "Invalid Solana base58 wallet address." },
        { status: 400 }
      );
    }

    const data = await fetchWalletHoldings(address);
    return NextResponse.json({
      ...data,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to audit Solana wallet";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
