import type { DocumentSubject, DocumentType } from '@payani/api';
import { errorMessage } from '@payani/core';
import { Button, Card, colors, OptionList, spacing, Text, TextField } from '@payani/ui';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { fileProblem, uploadDocument, type PickedFile } from '@/lib/documents';
import { allowedDocuments, documentTypeLabel, expiringDocuments, isIsoDate } from '@/lib/owner';
import { chooseFile, takePhoto } from '@/lib/pick-file';

export interface DocumentUploadProps {
  subject: DocumentSubject;
  subjectId: string;
  /** The type to start with, usually the first one still needed. */
  initialType?: DocumentType;
  onUploaded: () => void;
}

/** Choose the document type, add its number and expiry, take a photo or pick a PDF, and send it for review. */
export function DocumentUpload({ subject, subjectId, initialType, onUploaded }: DocumentUploadProps) {
  const { t } = useTranslation();
  const types = allowedDocuments[subject];
  const [type, setType] = useState<DocumentType>(initialType ?? types[0]!);
  const [number, setNumber] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const needsExpiry = expiringDocuments.includes(type);

  const upload = useMutation({
    mutationFn: () =>
      uploadDocument({
        subject,
        subjectId,
        documentType: type,
        documentNumber: number,
        expiresOn: needsExpiry ? expiresOn.trim() : undefined,
        file: file!,
      }),
    onSuccess: () => {
      setFile(null);
      setNumber('');
      setExpiresOn('');
      setError(null);
      onUploaded();
    },
    onError: (failure) => setError(errorMessage(failure, t)),
  });

  function accept(picked: PickedFile | null) {
    if (picked === null) {
      return;
    }
    const problem = fileProblem(picked);
    if (problem !== null) {
      setError(t(problem === 'size' ? 'driver.documents.tooBig' : 'driver.documents.wrongType'));
      return;
    }
    setError(null);
    setFile(picked);
  }

  async function photo() {
    const result = await takePhoto();
    if (result === 'denied') {
      setError(t('driver.documents.cameraDenied'));
      return;
    }
    accept(result);
  }

  function submit() {
    if (file === null) {
      setError(t('driver.documents.chooseFirst'));
      return;
    }
    if (needsExpiry && !isIsoDate(expiresOn.trim())) {
      setError(t('driver.documents.expiryInvalid'));
      return;
    }
    upload.mutate();
  }

  return (
    <Card>
      <Text variant="title">{t('driver.documents.upload')}</Text>
      <OptionList<DocumentType>
        testID="document-type"
        value={type}
        onChange={setType}
        options={types.map((value) => ({ value, label: documentTypeLabel(value, t) }))}
      />
      <TextField
        label={t('driver.documents.number')}
        value={number}
        onChangeText={setNumber}
        autoCapitalize="characters"
        maxLength={50}
        testID="document-number"
      />
      {needsExpiry && (
        <TextField
          label={t('driver.documents.expiresOn')}
          value={expiresOn}
          onChangeText={setExpiresOn}
          placeholder="2027-06-30"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          testID="document-expiry"
        />
      )}
      <View style={styles.row}>
        <Button
          variant="secondary"
          compact
          icon="camera-outline"
          title={t('driver.documents.takePhoto')}
          onPress={() => void photo()}
          style={styles.half}
          testID="take-photo"
        />
        <Button
          variant="secondary"
          compact
          icon="document-attach-outline"
          title={t('driver.documents.chooseFile')}
          onPress={() => void chooseFile().then(accept)}
          style={styles.half}
          testID="choose-file"
        />
      </View>
      <Text variant="small" muted>
        {file === null ? t('driver.documents.fileHint') : t('driver.documents.chosen', { name: file.name })}
      </Text>
      {error !== null && (
        <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite" testID="upload-error">
          {error}
        </Text>
      )}
      <Button
        title={t('driver.documents.send')}
        icon="cloud-upload-outline"
        onPress={submit}
        loading={upload.isPending}
        disabled={file === null}
        testID="upload"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
});
