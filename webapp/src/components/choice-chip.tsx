import { cn } from '@/lib/utils';

/** One option in a row of choices, such as a Student Type. Clicking a selected chip clears it. */
export function ChoiceChip({ label, selected, onSelect }: { label: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'rounded-full border-2 px-4 py-2 text-sm font-medium transition-colors',
        selected ? 'border-primary bg-accent' : 'border-transparent bg-muted hover:bg-accent',
      )}>
      {label}
    </button>
  );
}
