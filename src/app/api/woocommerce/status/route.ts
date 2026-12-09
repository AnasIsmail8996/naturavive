import { NextResponse } from "next/server";
import { livePaymentsConfigured } from "@/lib/woocommerce";
export async function GET() {
  return NextResponse.json({ bridge: "1.0.0", livePayments: livePaymentsConfigured() }, { headers: { "Cache-Control": "no-store" } });
}
