'use client';

import type { PickedPhoto } from '@cuny-connect/shared/students';
import { useEffect, useState } from 'react';

import { PostPhoto } from '@/components/post-photo';
import { preparePhoto } from '@/lib/pick-photo';

export function PhotoField({
  label,
  square,
  photo,
  onChange,
  onBusy,
}: {
  label: string;
  square?: boolean;
  photo: PickedPhoto | null;
  onChange: (value: PickedPhoto | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [error, setError] = useState('');
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.uri);
    },
    [photo],
  );
  return (
    <div>
      {photo && (
        <>
          <PostPhoto uri={photo.uri} label={label} />
          <button type="button" onClick={() => onChange(null)}>
            Remove {label.toLowerCase()}
          </button>
        </>
      )}
      <label className="block">
        {label}
        <input
          className="block"
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            onBusy(true);
            setError('');
            try {
              onChange(await preparePhoto(file, { square }));
            } catch {
              setError('Could not open that image. Choose another file.');
            } finally {
              onBusy(false);
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
