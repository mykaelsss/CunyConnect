import { watchAssistantQuestions } from '@cuny-connect/shared/assistant';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import type { Channel } from 'stream-chat';

import { supabase } from './supabase';

/**
 * While a chat is open, sends the signed-in Student's own questions to CUNYConnect (see watchAssistantQuestions).
 * Only the asker sees an error, such as having used today's questions.
 */
export function useAssistantQuestions(channel: Channel, studentId: string | undefined) {
  useEffect(
    () =>
      watchAssistantQuestions(supabase, channel, studentId, (message) =>
        Alert.alert("CUNYConnect couldn't answer", message),
      ),
    [channel, studentId],
  );
}
