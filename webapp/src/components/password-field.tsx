'use client';

import { useState, type ComponentProps } from 'react';

import { TextField } from '@/components/text-field';

/**
 * A password input the Student can reveal to check what they typed,
 * which catches typos without making them type a new password twice.
 */
export function PasswordField({
  label = 'Password',
  isNew,
  hint,
  ...rest
}: Omit<ComponentProps<'input'>, 'type'> & {
  label?: string;
  /** True when choosing a password, so password managers offer to generate and save one. */
  isNew?: boolean;
  hint?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <TextField
        label={label}
        hint={hint}
        type={revealed ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setRevealed(!revealed)}
        className="self-start text-sm font-bold text-primary hover:underline">
        {revealed ? 'Hide password' : 'Show password'}
      </button>
    </div>
  );
}
