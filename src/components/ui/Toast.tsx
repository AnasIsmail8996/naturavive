"use client";

import { useEffect, useState } from "react";
import { CheckCircle, AlertCircle, X } from "lucide-react";

/** Mount with a message key so each new notification gets its own timer. */
export function Toast({ message, error = false }: { message: string; error?: boolean }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), error ? 10000 : 6000);
    return () => clearTimeout(timer);
  }, [error]);
  if (!visible) return null;
  return <div role={error ? "alert" : "status"} aria-atomic="true" className="fixed right-4 bottom-6 left-4 z-[100] flex items-start gap-3 rounded-xl border bg-white p-4 text-sm text-slate-900 shadow-xl sm:left-auto sm:w-96" style={{ borderColor: error ? "#dc2626" : "#15803d" }}>
    {error ? <AlertCircle size={22} className="shrink-0 text-red-600" /> : <CheckCircle size={22} className="shrink-0 text-green-700" />}
    <p className="flex-1">{message}</p>
    <button type="button" aria-label="Dismiss notification" onClick={() => setVisible(false)} className="cursor-pointer rounded p-1 hover:bg-slate-100 focus-visible:outline-2"><X size={18} /></button>
  </div>;
}
