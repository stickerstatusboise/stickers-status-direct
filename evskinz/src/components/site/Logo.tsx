export const Bolt = ({ className = "h-6" }: { className?: string }) => <svg viewBox="0 0 14 20" className={className} aria-hidden="true"><path fill="currentColor" d="M9 0 0 11h5.2L3 20 14 7.5H7.6z" /></svg>;
export const Logo = ({ className = "text-3xl" }: { className?: string }) => (
  <span className={`inline-flex items-center gap-1 font-display font-extrabold uppercase leading-none -skew-x-6 ${className}`}><span>EV</span><Bolt className="h-[0.95em] text-volt" /><span className="text-volt">Skinz</span></span>
);
