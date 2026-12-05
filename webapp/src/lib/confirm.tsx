'use client';

import { useSyncExternalStore } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

/**
 * The web's stand-in for the mobile app's action sheets: ask a question from anywhere, await the answer.
 * One <ConfirmHost/> in the app shows whichever question is open.
 */
type Question =
  | {
      kind: 'confirm';
      title: string;
      message: string;
      actionLabel: string;
      destructive: boolean;
      resolve: (yes: boolean) => void;
    }
  | {
      kind: 'choose';
      title: string;
      message: string;
      options: string[];
      resolve: (choice: string | undefined) => void;
    };

let open: Question | null = null;
const listeners = new Set<() => void>();

function ask(question: Question) {
  // A new question cancels one left open, so no promise is left hanging.
  answer(undefined);
  open = question;
  listeners.forEach((listener) => listener());
}

function answer(choice: string | boolean | undefined) {
  const question = open;
  if (!question) {
    return;
  }
  open = null;
  if (question.kind === 'confirm') {
    question.resolve(choice === true);
  } else {
    question.resolve(typeof choice === 'string' ? choice : undefined);
  }
  listeners.forEach((listener) => listener());
}

/** Offers one action the Student can't undo, such as deleting a Post. Resolves true only if they chose it. */
export function confirmDestructive(title: string, message: string, actionLabel: string): Promise<boolean> {
  return new Promise((resolve) => ask({ kind: 'confirm', title, message, actionLabel, destructive: true, resolve }));
}

/** Asks before an action others will see, such as sharing into a chat. Resolves true only if they chose it. */
export function confirmAction(title: string, message: string, actionLabel: string): Promise<boolean> {
  return new Promise((resolve) => ask({ kind: 'confirm', title, message, actionLabel, destructive: false, resolve }));
}

/** Asks the Student to pick one of `options`, such as a reason for reporting a Post; undefined if they cancel. */
export function chooseOption(title: string, message: string, options: string[]): Promise<string | undefined> {
  return new Promise((resolve) => ask({ kind: 'choose', title, message, options, resolve }));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function ConfirmHost() {
  const question = useSyncExternalStore(
    subscribe,
    () => open,
    () => null,
  );
  return (
    <AlertDialog open={question !== null} onOpenChange={(isOpen) => !isOpen && answer(undefined)}>
      {question && (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{question.title}</AlertDialogTitle>
            <AlertDialogDescription>{question.message}</AlertDialogDescription>
          </AlertDialogHeader>
          {question.kind === 'choose' && (
            <div className="flex flex-col gap-2">
              {question.options.map((option) => (
                <Button key={option} variant="secondary" className="h-11 justify-start" onClick={() => answer(option)}>
                  {option}
                </Button>
              ))}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            {question.kind === 'confirm' && (
              <AlertDialogAction variant={question.destructive ? 'destructive' : 'default'} onClick={() => answer(true)}>
                {question.actionLabel}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
