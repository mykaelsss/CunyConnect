'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import { preferredLanguages, savePreferredLanguage } from '@cuny-connect/shared/students';
import { useState } from 'react';

import { ChoiceChip } from '@/components/choice-chip';
import { PageColumn, PageHeader } from '@/components/page-header';
import { useAppearance } from '@/lib/appearance';
import { useSession, useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

export default function SettingsPage() {
  const [appearance, setAppearance] = useAppearance();
  const { reloadStudent } = useSession();
  const student = useSignedInStudent();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  if (!student) return null;
  const { id, preferredLanguage } = student;

  async function choose(language: string | null) {
    setSaving(true);
    setError('');
    try {
      await savePreferredLanguage(supabase, id, language);
      await reloadStudent();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not save your language.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageColumn>
      <PageHeader title="Settings" fallbackHref="/profile" />
      <fieldset className="space-y-2">
        <legend className="font-semibold">Appearance</legend>
        <p className="text-sm text-muted-foreground">System follows your device’s light or dark setting.</p>
        <div role="radiogroup" aria-label="Appearance" className="flex flex-wrap gap-2">
          {(['system', 'light', 'dark'] as const).map((value) => (
            <ChoiceChip
              key={value}
              selected={appearance === value}
              label={value[0].toUpperCase() + value.slice(1)}
              onSelect={() => setAppearance(value)}
            />
          ))}
        </div>
      </fieldset>
      <fieldset disabled={saving} aria-busy={saving} className="space-y-2">
        <legend className="font-semibold">Translate messages into</legend>
        <p className="text-sm text-muted-foreground">Open a message’s menu and choose Translate.</p>
        <div role="radiogroup" aria-label="Translate messages into" className="flex flex-wrap gap-2">
          {[null, ...preferredLanguages].map((language) => (
            <ChoiceChip
              key={language ?? 'browser'}
              selected={language === preferredLanguage}
              label={language ?? 'Browser language'}
              onSelect={() => void choose(language === preferredLanguage ? null : language)}
            />
          ))}
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </fieldset>
    </PageColumn>
  );
}
