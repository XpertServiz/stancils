"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ArtSelection } from "@/lib/cyber-art";
import { useCart } from "./CartContext";

export function ArtQuoteAccept({ selection }: { selection: ArtSelection }) {
  const { add, setOpen } = useCart();
  const router = useRouter();
  const [agree, setAgree] = useState(false);
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" /><span>{selection.supply === "studio" ? "Store will supply the garment, and I understand its suitability is confirmed before painting starts." : "Customer will supply the garment, and I understand its suitability is confirmed before painting starts."}</span></label>
      <button type="button" disabled={!agree} className="btn btn-primary w-full disabled:opacity-50" onClick={() => { add({ art: selection, qty: 1 }); setOpen(false); router.push("/checkout"); }}>Accept and proceed to payment</button>
    </div>
  );
}
