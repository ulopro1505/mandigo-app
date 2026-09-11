import type { ReactNode } from 'react';

/* The shared visual language: rounded cards on a near-white (or near-black)
   ground, one purple accent, generous spacing. Every colour here is a token
   from globals.css so light and dark stay in step automatically. */

export function Card({
  children,
  className = '',
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border border-border bg-card ${padded ? 'p-5' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  icon,
  action,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        {icon ? (
          <span className="flex size-11 items-center justify-center rounded-2xl bg-brand text-brand-foreground">
            {icon}
          </span>
        ) : null}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

/* A row of these sits under every page header. Label left, number right, so a
   reader scans the column of values without the labels getting in the way. */
export function Stat({
  label,
  value,
  unit,
  icon,
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5">
      {icon ? <span className="text-muted-foreground">{icon}</span> : null}
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="ml-auto flex items-baseline gap-1">
        <span className="tabular text-2xl font-bold leading-none">{value}</span>
        {unit ? <span className="text-xs text-muted-foreground">{unit}</span> : null}
      </span>
    </div>
  );
}

export function SectionHeader({
  title,
  count,
  icon,
  action,
}: {
  title: string;
  count?: number;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center gap-2">
      {icon ? <span className="text-muted-foreground">{icon}</span> : null}
      <h2 className="font-semibold">{title}</h2>
      {count !== undefined ? (
        <span className="tabular text-xs text-muted-foreground">{count}</span>
      ) : null}
      {action ? <div className="ml-auto">{action}</div> : null}
    </div>
  );
}

const badgeTones = {
  brand: 'bg-accent text-accent-foreground',
  blue: 'bg-accent-blue/15 text-accent-blue',
  good: 'bg-success/15 text-success',
  warn: 'bg-warning/15 text-warning',
  bad: 'bg-destructive/15 text-destructive',
  neutral: 'bg-secondary text-secondary-foreground',
} as const;

export type BadgeTone = keyof typeof badgeTones;

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: BadgeTone }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${badgeTones[tone]}`}
    >
      {children}
    </span>
  );
}

const buttonVariants = {
  primary: 'bg-brand text-brand-foreground hover:opacity-90',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-accent',
  outline: 'border border-border bg-transparent hover:bg-secondary',
  ghost: 'bg-transparent hover:bg-secondary',
  danger: 'bg-destructive text-destructive-foreground hover:opacity-90',
} as const;

export type ButtonVariant = keyof typeof buttonVariants;

export const buttonClass = (variant: ButtonVariant = 'primary', size: 'sm' | 'md' = 'md') =>
  `inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition ` +
  `disabled:pointer-events-none disabled:opacity-50 ` +
  `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ` +
  `${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'} ${buttonVariants[variant]}`;

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <Card className="py-10 text-center">
      <p className="font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{message}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </Card>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm ' +
  'placeholder:text-muted-foreground outline-none transition ' +
  'focus:border-ring focus:ring-2 focus:ring-ring/20 disabled:opacity-50';
