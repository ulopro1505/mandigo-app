import type { ReactNode } from 'react';

/* The member app's visual language, carried over: a near-black ground, one
   volt accent for "act" and "done", Manrope, big numbers. Every colour is a
   token from globals.css. */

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
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        {icon ? <IconTile>{icon}</IconTile> : null}
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

/** An icon in a tinted rounded square -- how a heading or a row says what kind
 *  of thing it is without a coloured stripe. */
export function IconTile({ children, tone = 'brand' }: { children: ReactNode; tone?: 'brand' | 'neutral' }) {
  return (
    <span
      className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
        tone === 'brand' ? 'bg-accent text-brand' : 'bg-secondary text-muted-foreground'
      }`}
    >
      {children}
    </span>
  );
}

/* The unit of every stats row: a big number first, the label underneath, the
   way the member app shows them. The number is what the coach came for. */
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
    <div className="rounded-2xl border border-border bg-card p-5">
      {icon ? (
        <span className="mb-4 flex size-9 items-center justify-center rounded-lg bg-accent text-brand">
          {icon}
        </span>
      ) : null}
      <div className="flex items-baseline gap-1.5">
        <span className="tabular text-3xl font-extrabold leading-none tracking-tight">{value}</span>
        {unit ? <span className="text-xs font-medium text-muted-foreground">{unit}</span> : null}
      </div>
      <p className="mt-1.5 text-xs font-medium text-muted-foreground">{label}</p>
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
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      {count !== undefined ? (
        <span className="tabular text-xs text-muted-foreground">{count}</span>
      ) : null}
      {action ? <div className="ml-auto">{action}</div> : null}
    </div>
  );
}

/* A pill with a coloured dot. The dot carries the meaning; tinting the whole
   pill would make every list shout. */
const badgeDots = {
  brand: 'bg-brand',
  blue: 'bg-accent-blue',
  good: 'bg-success',
  warn: 'bg-warning',
  bad: 'bg-destructive',
  neutral: '',
} as const;

export type BadgeTone = keyof typeof badgeDots;

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: BadgeTone }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground">
      {tone !== 'neutral' ? <span className={`size-1.5 rounded-full ${badgeDots[tone]}`} /> : null}
      {children}
    </span>
  );
}

const buttonVariants = {
  primary: 'bg-brand text-brand-foreground hover:brightness-95',
  secondary: 'bg-surface-high text-foreground hover:bg-surface-high/70',
  outline: 'border border-input bg-transparent text-foreground hover:bg-secondary',
  ghost: 'bg-transparent text-foreground hover:bg-secondary',
  danger: 'bg-destructive text-destructive-foreground hover:brightness-95',
} as const;

export type ButtonVariant = keyof typeof buttonVariants;

/* Pill-shaped, as in the member app. active:scale gives a press a physical
   response without an animation library. */
export const buttonClass = (variant: ButtonVariant = 'primary', size: 'sm' | 'md' = 'md') =>
  `inline-flex items-center justify-center gap-1.5 rounded-full font-bold transition active:scale-[0.97] ` +
  `disabled:pointer-events-none disabled:opacity-45 ` +
  `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ` +
  `${size === 'sm' ? 'px-3.5 py-1.5 text-xs' : 'px-5 py-2.5 text-sm'} ${buttonVariants[variant]}`;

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
  'w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm font-medium ' +
  'placeholder:text-muted-foreground/70 outline-none transition ' +
  'focus:border-ring disabled:opacity-50';
