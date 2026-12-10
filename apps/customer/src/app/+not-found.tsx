import { MessageView } from '@payani/ui';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <>
      <Stack.Screen options={{ title: t('notFound.title') }} />
      <MessageView
        icon="compass-outline"
        title={t('notFound.title')}
        actionLabel={t('notFound.home')}
        onAction={() => router.replace('/')}
      />
    </>
  );
}
