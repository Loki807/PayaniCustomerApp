import { DocumentSubject, unwrap, type DocumentResponse, type DocumentType } from '@payani/api';
import { errorMessage, formatDate, formatIsoDate } from '@payani/core';
import { Badge, Card, Divider, LoadingView, MessageView, Screen, spacing, Text } from '@payani/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { DocumentUpload } from '@/components/DocumentUpload';
import { api } from '@/lib/api';
import {
  documentState,
  documentStateTone,
  documentTypeLabel,
  requiredForDriver,
  requiredForOwner,
  requiredForVehicle,
} from '@/lib/owner';
import { queryKeys } from '@/lib/query';

type Params = { subject: string; subjectId: string };

/** The documents of the owner, one vehicle or one driver: what is still needed, what was sent, and an upload. */
export default function DocumentsScreen() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<Params>();
  const subject = Number(params.subject) as DocumentSubject;
  const subjectId = params.subjectId;

  const subjectInfo = useQuery({
    queryKey: ['document-subject', subject, subjectId],
    queryFn: async (): Promise<{ name: string; required: readonly DocumentType[] }> => {
      if (subject === DocumentSubject.Owner) {
        const owner = await unwrap(api.fleet.GET('/api/fleet/owners/me'));
        return { name: owner.businessName, required: requiredForOwner(owner.ownerType) };
      }
      if (subject === DocumentSubject.Vehicle) {
        const vehicle = await unwrap(
          api.fleet.GET('/api/fleet/vehicles/{vehicleId}', { params: { path: { vehicleId: subjectId } } }),
        );
        return { name: vehicle.registrationNumber, required: requiredForVehicle(vehicle.vehicleType) };
      }
      const driver = await unwrap(
        api.fleet.GET('/api/fleet/drivers/{driverId}', { params: { path: { driverId: subjectId } } }),
      );
      return { name: driver.fullName, required: requiredForDriver };
    },
  });
  const documents = useQuery({
    queryKey: queryKeys.documents(subject, subjectId),
    queryFn: () =>
      unwrap(api.fleet.GET('/api/fleet/documents', { params: { query: { subject, subjectId } } })),
  });

  if (subjectInfo.isPending || documents.isPending) {
    return <LoadingView />;
  }
  if (subjectInfo.error || documents.error) {
    return (
      <MessageView
        icon="document-outline"
        tone="danger"
        title={errorMessage(subjectInfo.error ?? documents.error, t)}
        actionLabel={t('common.back')}
        onAction={() => router.back()}
      />
    );
  }

  const list: DocumentResponse[] = documents.data;
  const { name, required } = subjectInfo.data;
  const firstNeeded = required.find((type) => {
    const state = documentState(type, list);
    return state === 'missing' || state === 'rejected' || state === 'expired';
  });

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.documents(subject, subjectId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.myOwner }),
      queryClient.invalidateQueries({ queryKey: queryKeys.vehicles }),
      queryClient.invalidateQueries({ queryKey: queryKeys.drivers }),
    ]);
  }

  return (
    <Screen refreshing={documents.isRefetching} onRefresh={() => void documents.refetch()}>
      <Card>
        <Text variant="title">{name}</Text>
        <Text variant="small" muted>
          {t('driver.documents.requiredIntro')}
        </Text>
        {required.map((type) => {
          const state = documentState(type, list);
          return (
            <View key={type} style={styles.required} testID={`required-${type}`}>
              <Text style={styles.flex}>{documentTypeLabel(type, t)}</Text>
              <Badge label={t(`driver.documents.state.${state}`)} tone={documentStateTone[state]} />
            </View>
          );
        })}
      </Card>

      <DocumentUpload
        key={firstNeeded ?? 'all'}
        subject={subject}
        subjectId={subjectId}
        initialType={firstNeeded}
        onUploaded={() => void refresh()}
      />

      <Card>
        <Text variant="title">{t('driver.documents.sent')}</Text>
        {list.length === 0 && (
          <Text variant="small" muted>
            {t('driver.documents.noneSent')}
          </Text>
        )}
        {list.map((document, index) => (
          <View key={document.id} style={styles.sent}>
            {index > 0 && <Divider />}
            <Text variant="label">{documentTypeLabel(document.documentType, t)}</Text>
            <Text variant="small" muted>
              {[
                document.documentNumber,
                document.expiresOn
                  ? t('driver.documents.expires', { date: formatIsoDate(document.expiresOn, i18n.language) })
                  : null,
                t('driver.documents.uploaded', { date: formatDate(document.uploadedAt, i18n.language) }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Badge
              label={t(`driver.documents.state.${documentState(document.documentType, [document])}`)}
              tone={documentStateTone[documentState(document.documentType, [document])]}
            />
            {document.rejectionReason ? (
              <Text variant="small" muted>
                {t('driver.documents.reason', { reason: document.rejectionReason })}
              </Text>
            ) : null}
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  required: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  sent: { gap: spacing.xs },
});
