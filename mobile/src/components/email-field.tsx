import type { TextInputProps } from 'react-native';

import { TextField } from '@/components/text-field';

/** Where a Student types their CUNY email, set up so keyboards and password managers treat it as one. */
export function EmailField(props: Omit<TextInputProps, 'keyboardType'>) {
  return (
    <TextField
      label="CUNY email"
      placeholder="first.last00@stu-mail.<campus>.cuny.edu"
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="email"
      keyboardType="email-address"
      // Password managers save and fill the email as the account's username.
      textContentType="username"
      {...props}
    />
  );
}
