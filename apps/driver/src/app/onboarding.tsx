import { DocumentSubject, ReviewStatus, unwrap, type OwnerResponse } from '@payani/api';
import { errorMessage } from '@payani/core';
import { Badge, Button, Card, colors, LoadingView, MessageView, Screen, spacing, Text } from '@payani/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { LinkRow } from '@/components/LinkRow';
import { OwnerForm, ownerFormValues, toRegisterRequest } from '@/components/OwnerForm';
import { SignOutButton } from '@/components/SignOutButton';
import { api } from '@/lib/api';
import { fetchMyOwner } from '@/lib/my-owner';
import { canUseDriverApp } from '@/lib/roles';
import { documentState, requiredForOwner, reviewStatusLabel, reviewStatusTone } from '@/lib/owner';
import { queryKeys } from '@/lib/query';
import { useSession } from '@/stores/session';

/**
 * For a signed-in account that is not yet an approved owner or driver: apply as an owner, then add the documents,
 * vehicles, drivers and bank account the admins check. Once approved, a fresh token carries the owner role and the
 * app moves to the trips.
 */
export default function OnboardingScreen() {
  const { t } = useTranslation();
  const owner = useQuery({ queryKey: queryKeys.myOwner, queryFn: fetchMyOwner });

  if (owner.isPending) {
    return <LoadingView />;
  }
  if (owner.error) {
    return (
      <MessageView
        icon="cloud-offline-outline"
        tone="danger"
        title={errorMessage(owner.error, t)}
        actionLabel={t('common.retry')}
        onAction={() => void owner.refetch()}
      />
    );
  }

  return owner.data === null ? (
    <Apply />
  ) : (
    <Progress owner={owner.data} refreshing={owner.isRefetching} onRefresh={() => void owner.refetch()} />
  );
}

function Apply() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const user = useSession((state) => state.user);
  const [error, setError] = useState<string | null>(null);
  const register = useMutation({
    mutationFn: (values: Parameters<typeof toRegisterRequest>[0]) =>
      unwrap(api.fleet.POST('/api/fleet/owners', { body: toRegisterRequest(values) })),
    onSuccess: (created) => {
      setError(null);
      queryClient.setQueryData(queryKeys.myOwner, created);
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  return (
    <Screen>
      <Card>
        <Text variant="heading">{t('driver.onboarding.applyTitle')}</Text>
        <Text muted>{t('driver.onboarding.applyIntro')}</Text>
      </Card>
      <Card>
        <Text variant="label">{t('driver.onboarding.driverTitle')}</Text>
        <Text variant="small" muted>
          {t('driver.onboarding.driverIntro')}
        </Text>
      </Card>
      <OwnerForm
        initial={ownerFormValues(null, user?.phoneNumber ?? '')}
        registering
        submitLabel={t('driver.onboarding.apply')}
        saving={register.isPending}
        error={error}
        onSubmit={(values) => register.mutate(values)}
      />
      <SignOutButton />
    </Screen>
  );
}

function Progress({
  owner,
  refreshing,
  onRefresh,
}: {
  owner: OwnerResponse;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState<string | null>(null);
  const documents = useQuery({
    queryKey: queryKeys.documents(DocumentSubject.Owner, owner.id),
    queryFn: () =>
      unwrap(
        api.fleet.GET('/api/fleet/documents', {
          params: { query: { subject: DocumentSubject.Owner, subjectId: owner.id } },
        }),
      ),
  });
  const vehicles = useQuery({
    queryKey: queryKeys.vehicles,
    queryFn: () => unwrap(api.fleet.GET('/api/fleet/vehicles')),
  });
  const drivers = useQuery({
    queryKey: queryKeys.drivers,
    queryFn: () => unwrap(api.fleet.GET('/api/fleet/drivers')),
  });

  // Approval adds the owner role in Identity; a refreshed token brings it here.
  const check = useMutation({
    mutationFn: () => api.refresh(),
    onSuccess: () => {
      if (!canUseDriverApp(useSession.getState().user)) {
        setNote(t('driver.onboarding.notYet'));
      }
    },
    onError: (failure) => setNote(errorMessage(failure, t)),
  });

  const required = requiredForOwner(owner.ownerType);
  const sentDocuments = required.filter(
    (type) => documentState(type, documents.data ?? []) !== 'missing',
  ).length;
  const vehicleCount = vehicles.data?.length ?? 0;
  const driverCount = drivers.data?.length ?? 0;
  const hasBank = owner.bankAccount != null;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        onRefresh();
        void documents.refetch();
        void vehicles.refetch();
        void drivers.refetch();
      }}
    >
      <Card>
        <Text variant="title">{owner.businessName}</Text>
        <Badge label={reviewStatusLabel(owner.status, t)} tone={reviewStatusTone(owner.status)} />
        <Text variant="small" muted>
          {owner.status === ReviewStatus.PendingReview && t('driver.onboarding.pendingIntro')}
          {owner.status === ReviewStatus.Approved && t('driver.onboarding.approvedIntro')}
          {owner.status === ReviewStatus.Rejected && t('driver.onboarding.rejectedIntro')}
          {owner.status === ReviewStatus.Suspended && t('driver.onboarding.suspendedIntro')}
        </Text>
        {owner.reviewNote ? (
          <Text variant="small">{t('driver.onboarding.note', { note: owner.reviewNote })}</Text>
        ) : null}
      </Card>

      <Card>
        <Text variant="title">{t('driver.onboarding.steps')}</Text>
        <LinkRow
          icon="briefcase-outline"
          title={t('driver.business.profile')}
          detail={`${owner.contactName} · ${owner.city}`}
          onPress={() => router.push('/business/profile')}
          testID="step-profile"
        />
        <LinkRow
          icon="document-text-outline"
          title={t('driver.documents.title')}
          detail={t('driver.onboarding.documentsCount', { sent: sentDocuments, total: required.length })}
          badge={
            owner.missingDocuments.length === 0
              ? { label: t('driver.documents.state.accepted'), tone: 'success' }
              : undefined
          }
          onPress={() =>
            router.push({
              pathname: '/business/documents',
              params: { subject: String(DocumentSubject.Owner), subjectId: owner.id },
            })
          }
          testID="step-documents"
        />
        <LinkRow
          icon="bus-outline"
          title={t('driver.business.vehicles')}
          detail={t('driver.onboarding.vehicleCount', { count: vehicleCount })}
          onPress={() => router.push('/business/vehicles')}
          testID="step-vehicles"
        />
        <LinkRow
          icon="people-outline"
          title={t('driver.business.drivers')}
          detail={t('driver.onboarding.driverCount', { count: driverCount })}
          onPress={() => router.push('/business/drivers')}
          testID="step-drivers"
        />
        <LinkRow
          icon="card-outline"
          title={t('driver.business.bank')}
          detail={hasBank ? owner.bankAccount!.bankName : t('driver.onboarding.bankMissing')}
          onPress={() => router.push('/business/bank')}
          testID="step-bank"
        />
      </Card>

      <View style={styles.actions}>
        <Button
          variant="secondary"
          icon="refresh"
          title={t('driver.onboarding.check')}
          onPress={() => {
            setNote(null);
            onRefresh();
            check.mutate();
          }}
          loading={check.isPending}
          testID="check-approval"
        />
        {note !== null && (
          <Text variant="small" color={colors.textMuted} accessibilityLiveRegion="polite" testID="check-note">
            {note}
          </Text>
        )}
        <SignOutButton />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.md },
});
