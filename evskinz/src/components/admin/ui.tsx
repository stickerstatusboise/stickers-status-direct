import Link from "next/link";
import type { ReactNode } from "react";

export const Head = ({ title, children, back }: { title: string; children?: ReactNode; back?: [string, string] }) => (
  <header className="mb-8">{back && <Link href={back[0]} className="link text-sm">{back[1]}</Link>}<h1 className="mt-2 !text-4xl">{title}</h1>{children && <div className="hint mt-3 max-w-3xl">{children}</div>}</header>
);
export const Section = ({ title, children, id }: { title: string; children: ReactNode; id?: string }) => <section id={id} className="mt-12 scroll-mt-24"><h2 className="!text-2xl">{title}</h2><div className="mt-4">{children}</div></section>;

/** A row that opens into its edit form */
export const Row = ({ title, meta, tags, children, open }: { title: ReactNode; meta?: ReactNode; tags?: ReactNode; children: ReactNode; open?: boolean }) => (
  <details open={open} className="group border-b border-edge">
    <summary className="flex min-h-12 list-none flex-wrap items-center gap-x-4 gap-y-1 py-2.5 hover:text-volt [&::-webkit-details-marker]:hidden"><span aria-hidden="true" className="text-steel transition-transform group-open:rotate-90">›</span><span className="font-semibold">{title}</span>{meta && <span className="hint">{meta}</span>}<span className="ml-auto flex gap-2">{tags}</span></summary>
    <div className="panel mb-4">{children}</div>
  </details>
);
export const New = ({ label, children }: { label: string; children: ReactNode }) => <details className="mb-6"><summary className="btn btn-line btn-sm list-none [&::-webkit-details-marker]:hidden">{label}</summary><div className="panel mt-4">{children}</div></details>;
export const Off = ({ show, label = "Off" }: { show: boolean; label?: string }) => (show ? <span className="tag">{label}</span> : null);
export const Empty = ({ children }: { children: ReactNode }) => <p className="border border-dashed border-edge px-5 py-8 text-steel">{children}</p>;
export const dollars = (c: number | null | undefined) => (c == null ? "" : (c / 100).toFixed(2));
export const grid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";
