import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { PostPhoto } from '@/components/post-photo';
import { TextField } from '@/components/text-field';
import { errorMessage } from '@/lib/error-message';
import { publishPost } from '@/lib/feed';
import { useSignedInStudent } from '@/lib/session';
import type { PickedPhoto } from '@/lib/students';

export default function ComposePost() {
  const student = useSignedInStudent();
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickPhoto() {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        quality: 0.8,
      });
      const asset = result.assets?.[0];
      if (asset) {
        setPhoto({
          uri: asset.uri,
          mimeType: asset.mimeType ?? 'image/jpeg',
          width: asset.width,
          height: asset.height,
        });
      }
    } catch (cause) {
      setError(errorMessage(cause, 'Could not open your photos.'));
    }
  }

  async function publish() {
    if (!student || busy || !body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await publishPost(student, body, photo);
      router.back();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not publish your Post.'));
      setBusy(false);
    }
  }

  return (
    <AuthScreen
      title="New Post"
      subtitle="Share with your Home Campus."
      error={error}
      fields={
        <>
          <TextField
            label="Post text"
            multiline
            value={body}
            onChangeText={setBody}
            editable={!busy}
          />
          {photo && (
            <PostPhoto
              uri={photo.uri}
              ratio={photo.width / photo.height}
              label="Photo you picked"
            />
          )}
          <Button
            variant="secondary"
            disabled={busy}
            label={photo ? 'Remove photo' : 'Add photo'}
            onPress={photo ? () => setPhoto(null) : pickPhoto}
          />
        </>
      }
      actions={<Button label="Publish" onPress={publish} disabled={!body.trim()} busy={busy} />}
    />
  );
}
