import Image from 'next/image';
import type { FormEvent, ReactNode } from 'react';

/**
 * The layout every signing-in page shares: the blue CUNY header with the title, an explanation,
 * then the fields and buttons, with an error the Student needs to see shown above the buttons.
 * The fields and actions sit in one form, so Enter submits it.
 */
export function AuthScreen({
  title,
  subtitle,
  campusName,
  error,
  notice,
  onSubmit,
  fields,
  actions,
  footer,
}: {
  title: string;
  subtitle: string;
  campusName?: string;
  error?: string | null;
  /** Good news worth pointing out, such as a new code being on its way. */
  notice?: string | null;
  onSubmit: () => void;
  fields: ReactNode;
  actions: ReactNode;
  footer?: ReactNode;
}) {
  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <main className="mx-auto flex w-full max-w-[500px] flex-col gap-6 px-6 pt-6 pb-8 sm:pt-16">
      <header className="flex min-h-33 items-center gap-2 rounded-[20px] bg-brand py-4 pr-4 pl-6">
        <div className="flex flex-1 flex-col gap-2">
          <h1 className="font-heading text-4xl leading-[1.15] font-semibold tracking-[-0.02em] text-white">{title}</h1>
          {campusName ? <p className="text-sm text-[#DFE8FF]">{campusName}</p> : null}
        </div>
        <Image src="/cuny-connect.png" alt="CUNY Connect" width={70} height={70} priority />
      </header>

      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-muted-foreground">{subtitle}</p>
        <div className="flex flex-col gap-4">{fields}</div>

        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="text-muted-foreground">
            {notice}
          </p>
        ) : null}

        <div className="flex flex-col gap-1">{actions}</div>
      </form>

      {footer ? <div className="border-t pt-2">{footer}</div> : null}
    </main>
  );
}
