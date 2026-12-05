'use client';

import { XIcon } from 'lucide-react';

import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';

/** A photo filling the window over a dark backdrop. Escape, the close button or a click outside closes it. */
export function PhotoViewer({
  uri,
  label,
  open,
  onClose,
}: {
  uri: string;
  label: string;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-dvh max-h-dvh w-screen max-w-none items-center justify-center rounded-none border-0 bg-black/90 p-0 ring-0 sm:max-w-none"
        onClick={onClose}>
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private Storage URL that next/image can't cache */}
        <img src={uri} alt={label} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
        <DialogClose
          aria-label="Close photo"
          className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
          <XIcon className="size-5" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
