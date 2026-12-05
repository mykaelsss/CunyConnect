'use client';

import type { Campus } from '@cuny-connect/shared/campuses';
import { CheckIcon, ChevronDownIcon, LandmarkIcon } from 'lucide-react';
import { useState } from 'react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

/**
 * The Campus name shown in the feed header, which opens a picker of every Campus.
 * Choosing one switches the feed to it; the Home Campus is tagged so it is easy to return to.
 */
export function CampusSwitcher({
  campuses,
  selectedId,
  homeCampusId,
  onSelect,
}: {
  campuses: Campus[];
  selectedId: string;
  homeCampusId: string;
  onSelect: (campusId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = campuses.find((campus) => campus.id === selectedId);
  if (!selected) return null;

  function choose(campusId: string) {
    setOpen(false);
    if (campusId !== selectedId) onSelect(campusId);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label={`Campus: ${selected.name}. Switch campus`}
        className="flex min-h-8 max-w-full items-center gap-2 self-start rounded-full bg-white/12 px-2.5 py-1 text-sm font-bold text-white/88 transition-opacity hover:opacity-80">
        <LandmarkIcon className="size-4 shrink-0 text-white/82" />
        <span className="truncate">{selected.name}</span>
        <ChevronDownIcon className="size-3.5 shrink-0 text-white/82" strokeWidth={2.5} />
      </DialogTrigger>
      <DialogContent className="max-h-[80dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">Choose a campus</DialogTitle>
        </DialogHeader>
        <div role="radiogroup" aria-label="Campus" className="flex min-w-0 flex-col gap-2">
          {campuses.map((campus) => {
            const isSelected = campus.id === selectedId;
            const isHome = campus.id === homeCampusId;
            return (
              <button
                key={campus.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={isHome ? `${campus.name}, your home campus` : campus.name}
                onClick={() => choose(campus.id)}
                className={cn(
                  'flex items-center gap-3 rounded-xl border-l-3 py-3 pr-3 pl-3.5 text-left transition-opacity hover:opacity-75',
                  isSelected
                    ? 'border-campus-primary bg-[#EDF2FF] dark:border-campus-secondary dark:bg-[#1a2547]'
                    : 'border-transparent bg-muted',
                )}>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        'min-w-0 truncate text-[17px] font-medium',
                        isSelected && 'font-semibold text-campus-primary dark:text-campus-secondary',
                      )}>
                      {campus.name}
                    </span>
                    {isHome && (
                      <span className="shrink-0 rounded-full bg-campus-primary px-2 py-0.5 text-[11px] font-semibold text-white">
                        Home
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted-foreground">{campus.shortCode}</span>
                </span>
                {isSelected && <CheckIcon className="size-4 shrink-0 text-campus-primary dark:text-campus-secondary" />}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
