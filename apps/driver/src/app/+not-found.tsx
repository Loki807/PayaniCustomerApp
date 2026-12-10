import { MessageView } from '@payani/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <MessageView
      icon="help-circle-outline"
      title={t('notFound.title')}
      actionLabel={t('driver.notFound.home')}
      onAction={() => router.replace('/')}
    />
  );
}
