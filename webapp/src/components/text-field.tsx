import { useId, type ComponentProps } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type FieldProps = {
  label: string;
  /** Shown under the field, such as what the field is for or how long it can be. */
  hint?: string;
};

/** A labeled text input in the app's filled style. */
export function TextField({ label, hint, className, id, ...rest }: ComponentProps<'input'> & FieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={inputId} className="font-bold">
        {label}
      </Label>
      <Input
        id={inputId}
        aria-describedby={hint ? `${inputId}-hint` : undefined}
        className={cn(filledInput, 'h-auto', className)}
        {...rest}
      />
      {hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A labeled multi-line text input in the app's filled style. */
export function TextAreaField({ label, hint, className, id, ...rest }: ComponentProps<'textarea'> & FieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={inputId} className="font-bold">
        {label}
      </Label>
      <Textarea
        id={inputId}
        aria-describedby={hint ? `${inputId}-hint` : undefined}
        className={cn(filledInput, 'min-h-25', className)}
        {...rest}
      />
      {hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const filledInput = 'rounded-xl border-transparent bg-muted p-4 text-base md:text-base dark:bg-muted';

/** Where a Student types their CUNY email, set up so browsers and password managers treat it as one. */
export function EmailField(props: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <TextField
      label="CUNY email"
      type="email"
      placeholder="first.last00@stu-mail.<campus>.cuny.edu"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      autoComplete="username"
      {...props}
    />
  );
}
