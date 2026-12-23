"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

export interface FormState { ok?: string; error?: string }
export type FormAction = (prev: FormState, data: FormData) => Promise<FormState>;

export function Submit({ children, className = "btn btn-volt", disabled, confirm }: { children: ReactNode; className?: string; disabled?: boolean; confirm?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending || disabled} onClick={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>{pending ? "Working…" : children}</button>;
}

/** A form that shows the server's answer. With `clear`, it empties after success; otherwise it keeps what was typed. */
export function ActionForm({ action, children, className, clear, hideOnOk }: { action: FormAction; children: ReactNode; className?: string; clear?: boolean; hideOnOk?: boolean }) {
  const [state, run] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null), kept = useRef<FormData | null>(null);
  useEffect(() => {
    // React resets forms after an action; put the values back when something needs fixing
    const f = form.current, d = kept.current;
    if (!f || !d) return;
    if (state.ok && clear) f.reset();
    else for (const el of Array.from(f.elements) as HTMLInputElement[]) {
      if (!el.name || el.type === "hidden" || el.type === "file") continue;
      if (el.type === "checkbox" || el.type === "radio") el.checked = d.getAll(el.name).includes(el.value);
      else if (d.has(el.name)) el.value = String(d.get(el.name));
    }
  }, [state, clear]);
  if (state.ok && hideOnOk) return <p role="status" className="border-l-4 border-volt pl-4 py-2 font-semibold">{state.ok}</p>;
  return (
    <form ref={form} className={className} action={(d) => { kept.current = d; run(d); }}>
      {children}
      {(state.error || state.ok) && <p role={state.error ? "alert" : "status"} className={`mt-3 border-l-4 pl-3 py-1 ${state.error ? "border-red-500 text-red-200" : "border-volt"}`}>{state.error ?? state.ok}</p>}
    </form>
  );
}

export function Field({ label, name, hint, className, as, children, ...p }: { label: string; name: string; hint?: ReactNode; as?: "textarea" | "select"; children?: ReactNode } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">) {
  const id = p.id ?? `f-${name}`, rest = { ...p, id, name, className: "field", "aria-describedby": hint ? `${id}-h` : undefined };
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      {as === "textarea" ? <textarea {...(rest as object)} /> : as === "select" ? <select {...(rest as object)}>{children}</select> : <input {...rest} />}
      {hint && <p id={`${id}-h`} className="hint mt-1">{hint}</p>}
    </div>
  );
}
export function Check({ label, name, ...p }: { label: ReactNode; name: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">) {
  return <label className="flex items-start gap-3 py-1 cursor-pointer"><input type="checkbox" name={name} className="mt-1" {...p} /><span>{label}</span></label>;
}
