"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { artKey, type ArtSelection } from "@/lib/cyber-art";

export type CartLine = { variantId?: string; customDesignId?: string; art?: ArtSelection; qty: number };
type Ctx = {
  lines: CartLine[];
  count: number;
  open: boolean;
  setOpen: (v: boolean) => void;
  add: (l: CartLine) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  prune: (keys: string[]) => void;
  ready: boolean;
};

const CartCtx = createContext<Ctx | null>(null);
export const lineKey = (l: CartLine) => (l.art ? artKey(l.art) : l.variantId ? `v:${l.variantId}` : `d:${l.customDesignId}`);
const KEY = "cc_cart_v1";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setLines(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(lines));
    } catch {}
  }, [lines, ready]);

  const add = useCallback((l: CartLine) => {
    setLines((prev) => {
      const k = lineKey(l);
      const i = prev.findIndex((x) => lineKey(x) === k);
      if (i >= 0) {
        const next = [...prev];
        // an approved quote pays for one garment only
        next[i] = { ...next[i], qty: next[i].art?.quote ? 1 : Math.min(999, next[i].qty + l.qty) };
        return next;
      }
      return [...prev, l];
    });
    setOpen(true);
  }, []);
  const setQty = useCallback((key: string, qty: number) => setLines((p) => p.map((l) => (lineKey(l) === key && !l.art?.quote ? { ...l, qty: Math.max(1, Math.min(999, qty)) } : l))), []);
  const remove = useCallback((key: string) => setLines((p) => p.filter((l) => lineKey(l) !== key)), []);
  const clear = useCallback(() => setLines([]), []);
  // DECISION: lines the server says no longer exist (deleted/inactive products, old ids) are dropped so the badge matches the bag.
  const prune = useCallback((keys: string[]) => setLines((p) => (keys.length ? p.filter((l) => !keys.includes(lineKey(l))) : p)), []);

  const value = useMemo(
    () => ({ lines, count: lines.reduce((a, l) => a + l.qty, 0), open, setOpen, add, setQty, remove, clear, prune, ready }),
    [lines, open, add, setQty, remove, clear, prune, ready],
  );
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart() {
  const c = useContext(CartCtx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}
