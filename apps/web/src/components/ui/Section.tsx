import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Section({ title, description, action, children, className }: { title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('card p-5 md:p-6', className)}>
      {(title || action) && (
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-[15px] font-semibold text-zinc-950">{title}</h2>}
            {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-medium leading-none text-ink/80 hover:bg-zinc-50">{children}</Link>;
}

export function Kpi({ label, value, sub, icon, accent }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; accent?: boolean; tone?: string }) {
  return (
    <div className="card p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="label truncate">{label}</span>
        {icon && <span className={clsx('grid size-8 place-items-center rounded-lg border', accent ? 'border-saffron-100 bg-saffron-100 text-saffron-600' : 'border-line text-zinc-500')}>{icon}</span>}
      </div>
      <div className="mt-3 text-2xl font-semibold leading-none md:text-[30px] tracking-[-0.03em] tabular-nums text-zinc-950">{value}</div>
      {sub && <div className="mt-2 truncate text-xs text-muted md:text-[13px]">{sub}</div>}
    </div>
  );
}
