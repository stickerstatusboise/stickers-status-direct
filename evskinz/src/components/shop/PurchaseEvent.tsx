"use client";
import { useEffect } from "react";
import { track } from "../site/Analytics";
export function PurchaseEvent({ id, value }: { id: string; value: number }) {
  useEffect(() => { const k = `evs_p_${id}`; if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); track("purchase", { value, transaction_id: id }); }, [id, value]);
  return null;
}
