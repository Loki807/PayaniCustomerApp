import { MessageView } from '@payani/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

export function SignInPrompt({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <MessageView
      icon="log-in-outline"
      title={t('auth.signInTitle')}
      message={message}
      actionLabel={t('auth.signIn')}
      onAction={() => router.push('/sign-in')}
    />
  );
}
