import {
  DocumentStatus,
  DocumentSubject,
  DocumentType,
  OwnerType,
  ReviewStatus,
  VehicleType,
  type BankAccountRequest,
  type DocumentResponse,
} from '@payani/api';
import { colomboToday, normalizePhone } from '@payani/core';
import type { Tone } from '@payani/ui';
import type { TFunction } from 'i18next';

/** Which documents each subject may upload (same lists as the Fleet Service's DocumentRules). */
export const allowedDocuments: Record<DocumentSubject, readonly DocumentType[]> = {
  [DocumentSubject.Owner]: [
    DocumentType.NationalIdentityCard,
    DocumentType.BusinessRegistration,
    DocumentType.Other,
  ],
  [DocumentSubject.Vehicle]: [
    DocumentType.VehicleRegistration,
    DocumentType.RoutePermit,
    DocumentType.Insurance,
    DocumentType.RevenueLicence,
    DocumentType.VehiclePhoto,
    DocumentType.Other,
  ],
  [DocumentSubject.Driver]: [
    DocumentType.DrivingLicence,
    DocumentType.NationalIdentityCard,
    DocumentType.Other,
  ],
};

/** Documents that carry an expiry date the admin checks (insurance, revenue licence, permits, licences). */
export const expiringDocuments: readonly DocumentType[] = [
  DocumentType.RoutePermit,
  DocumentType.Insurance,
  DocumentType.RevenueLicence,
  DocumentType.DrivingLicence,
];

export function requiredForOwner(ownerType: OwnerType): DocumentType[] {
  return ownerType === OwnerType.Company
    ? [DocumentType.NationalIdentityCard, DocumentType.BusinessRegistration]
    : [DocumentType.NationalIdentityCard];
}

export function requiredForVehicle(vehicleType: VehicleType): DocumentType[] {
  const required: DocumentType[] = [
    DocumentType.VehicleRegistration,
    DocumentType.Insurance,
    DocumentType.RevenueLicence,
  ];
  return vehicleType === VehicleType.Bus ? [...required, DocumentType.RoutePermit] : required;
}

export const requiredForDriver: readonly DocumentType[] = [
  DocumentType.DrivingLicence,
  DocumentType.NationalIdentityCard,
];

export type DocumentState = 'missing' | 'pending' | 'accepted' | 'rejected' | 'expired';

/** Where a required document stands: the newest upload of that type decides. */
export function documentState(type: DocumentType, documents: readonly DocumentResponse[]): DocumentState {
  const latest = documents
    .filter((document) => document.documentType === type)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))[0];
  if (latest === undefined) {
    return 'missing';
  }
  if (latest.status === DocumentStatus.Accepted) {
    return latest.isExpired ? 'expired' : 'accepted';
  }
  return latest.status === DocumentStatus.Rejected ? 'rejected' : 'pending';
}

export const documentStateTone: Record<DocumentState, Tone> = {
  missing: 'warning',
  pending: 'info',
  accepted: 'success',
  rejected: 'danger',
  expired: 'danger',
};

export function documentTypeLabel(type: DocumentType, t: TFunction): string {
  switch (type) {
    case DocumentType.NationalIdentityCard:
      return t('driver.documents.types.nic');
    case DocumentType.BusinessRegistration:
      return t('driver.documents.types.businessRegistration');
    case DocumentType.VehicleRegistration:
      return t('driver.documents.types.vehicleRegistration');
    case DocumentType.RoutePermit:
      return t('driver.documents.types.routePermit');
    case DocumentType.Insurance:
      return t('driver.documents.types.insurance');
    case DocumentType.RevenueLicence:
      return t('driver.documents.types.revenueLicence');
    case DocumentType.DrivingLicence:
      return t('driver.documents.types.drivingLicence');
    case DocumentType.VehiclePhoto:
      return t('driver.documents.types.vehiclePhoto');
    case DocumentType.Other:
      return t('driver.documents.types.other');
  }
}

export function reviewStatusLabel(status: ReviewStatus, t: TFunction): string {
  switch (status) {
    case ReviewStatus.PendingReview:
      return t('driver.review.pending');
    case ReviewStatus.Approved:
      return t('driver.review.approved');
    case ReviewStatus.Rejected:
      return t('driver.review.rejected');
    case ReviewStatus.Suspended:
      return t('driver.review.suspended');
  }
}

export function reviewStatusTone(status: ReviewStatus): Tone {
  switch (status) {
    case ReviewStatus.Approved:
      return 'success';
    case ReviewStatus.PendingReview:
      return 'warning';
    case ReviewStatus.Rejected:
    case ReviewStatus.Suspended:
      return 'danger';
  }
}

/** Sri Lankan NIC: the old 9 digits with V or X, or the new 12 digits. */
export function isNicNumber(value: string): boolean {
  return /^(\d{9}[VvXx]|\d{12})$/.test(value.trim());
}

/** Registration numbers such as WP NA-1234, NP 62-4521 or 252-1234 (letters, digits, spaces and dashes). */
export function isRegistrationNumber(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9 -]{3,14}$/.test(value.trim());
}

/** Field errors as translation keys (the Fleet Service checks the same: account number of 6 to 20 digits). */
export function bankErrors(values: BankAccountRequest): Partial<Record<keyof BankAccountRequest, string>> {
  const errors: Partial<Record<keyof BankAccountRequest, string>> = {};
  if (values.bankName.trim().length < 2) {
    errors.bankName = 'driver.owner.required';
  }
  if (values.branchName.trim().length < 2) {
    errors.branchName = 'driver.owner.required';
  }
  if (values.accountName.trim().length < 2) {
    errors.accountName = 'driver.owner.required';
  }
  if (!/^\d{6,20}$/.test(values.accountNumber.replace(/[\s-]/g, ''))) {
    errors.accountNumber = 'driver.bank.accountInvalid';
  }
  return errors;
}

/** yyyy-MM-dd that is a real calendar date. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export interface VehicleFormValues {
  registrationNumber: string;
  vehicleType: VehicleType;
  make: string;
  model: string;
  year: string;
  seats: string;
  hasAirConditioning: boolean;
  routePermitNumber: string;
  features: string;
}

/** Field errors as translation keys, with the Fleet Service's limits (years 1970 to next year, 1 to 80 seats). */
export function vehicleErrors(
  values: VehicleFormValues,
  currentYear: number,
): Partial<Record<keyof VehicleFormValues, string>> {
  const errors: Partial<Record<keyof VehicleFormValues, string>> = {};
  if (!isRegistrationNumber(values.registrationNumber)) {
    errors.registrationNumber = 'driver.vehicles.registrationInvalid';
  }
  if (values.make.trim() === '') {
    errors.make = 'driver.owner.required';
  }
  if (values.model.trim() === '') {
    errors.model = 'driver.owner.required';
  }
  const year = Number(values.year);
  if (!Number.isInteger(year) || year < 1970 || year > currentYear + 1) {
    errors.year = 'driver.vehicles.yearInvalid';
  }
  const seats = Number(values.seats);
  if (!Number.isInteger(seats) || seats < 1 || seats > 80) {
    errors.seats = 'driver.vehicles.seatsInvalid';
  }
  return errors;
}

export interface DriverFormValues {
  fullName: string;
  phoneNumber: string;
  nicNumber: string;
  licenceNumber: string;
  licenceExpiresOn: string;
}

/** Field errors as translation keys; the licence must still be valid (expiry after today, Sri Lanka time). */
export function driverErrors(
  values: DriverFormValues,
  today: string = colomboToday(),
): Partial<Record<keyof DriverFormValues, string>> {
  const errors: Partial<Record<keyof DriverFormValues, string>> = {};
  if (values.fullName.trim().length < 2) {
    errors.fullName = 'validation.name';
  }
  if (!/^\+947\d{8}$/.test(normalizePhone(values.phoneNumber) ?? '')) {
    errors.phoneNumber = 'validation.phone';
  }
  if (!isNicNumber(values.nicNumber)) {
    errors.nicNumber = 'driver.owner.nicInvalid';
  }
  if (values.licenceNumber.trim().length < 5) {
    errors.licenceNumber = 'driver.drivers.licenceInvalid';
  }
  const expiry = values.licenceExpiresOn.trim();
  if (!isIsoDate(expiry) || expiry <= today) {
    errors.licenceExpiresOn = 'driver.drivers.expiryInvalid';
  }
  return errors;
}
