'use client';

import type { ReactNode } from 'react';

/**
 * A submit button that asks first. Sits inside an ordinary `<form action={...}>`
 * so the server action stays a server action -- nothing is passed across the
 * boundary except this button.
 *
 * Deletes here are permanent: a removed programme takes its prescribed sets with
 * it, and there is no undo. One dialog is cheap next to that.
 */
export function ConfirmSubmit({
  message,
  label,
  className,
  children,
}: {
  message: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      aria-label={label}
      title={label}
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
