import { NextResponse } from "next/server";
import { CHECKOUT_ORIGIN, WOO_COOKIE, wooRequest } from "@/lib/woocommerce";

export async function GET(request: Request) {
  const origin = process.env.NODE_ENV === "development" ? new URL(request.url).origin : CHECKOUT_ORIGIN;
  const code = new URL(request.url).searchParams.get("code") || "";
  const response = NextResponse.redirect(`${origin}/checkout?source=woocommerce`, 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  try {
    if (!/^[a-f0-9]{64}$/.test(code)) throw new Error("Invalid code");
    const data = await wooRequest("coastal-bridge/v1/exchange", { code });
    if (typeof data.cartToken !== "string" || data.cartToken.length > 3500 || !/^[A-Za-z0-9_.-]+$/.test(data.cartToken)) throw new Error("Invalid token");
    response.cookies.set(WOO_COOKIE, data.cartToken, { httpOnly: true, secure: process.env.NODE_ENV !== "development", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
    return response;
  } catch {
    const failed = NextResponse.redirect(`${origin}/checkout?source=woocommerce&expired=1`, 303);
    failed.headers.set("Cache-Control", "no-store");
    failed.headers.set("Referrer-Policy", "no-referrer");
    failed.cookies.delete(WOO_COOKIE);
    return failed;
  }
}
