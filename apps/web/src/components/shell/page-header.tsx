import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, children, actions }: { eyebrow?: ReactNode; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mx-auto max-w-[1320px] px-4 pt-10 pb-6 sm:px-6 sm:pt-14">
      {eyebrow && <div className="text-primary mb-2 text-[12px] font-semibold tracking-widest uppercase">{eyebrow}</div>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-balance-safe max-w-3xl text-[30px] leading-[1.1] font-semibold tracking-tight sm:text-[40px]">{title}</h1>
        {actions}
      </div>
      {children && <div className="text-muted-foreground mt-3 max-w-2xl text-[15.5px] leading-relaxed">{children}</div>}
    </header>
  );
}

export function PageBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-[1320px] px-4 pb-16 sm:px-6 ${className}`}>{children}</div>;
}
