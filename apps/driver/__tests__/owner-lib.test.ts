import {
  DocumentStatus,
  DocumentType,
  OwnerType,
  TripType,
  VehicleType,
  type DocumentResponse,
} from '@payani/api';
import { i18next } from '@payani/i18n';

import { fileProblem, uploadForm } from '@/lib/documents';
import { mondayOf, periodRange } from '@/lib/earnings';
import {
  bankErrors,
  documentState,
  driverErrors,
  isIsoDate,
  isNicNumber,
  requiredForOwner,
  requiredForVehicle,
  vehicleErrors,
} from '@/lib/owner';
import {
  daysLabel,
  parseDuration,
  parseTime,
  scheduleErrors,
  toggleDay,
  tripTypeForVehicle,
} from '@/lib/schedules';
import { parsePrice } from '@/lib/hire';

const t = i18next.t.bind(i18next);

function document(overrides: Partial<DocumentResponse>): DocumentResponse {
  return {
    id: 'd1',
    subject: 1,
    subjectId: 'o1',
    documentType: DocumentType.NationalIdentityCard,
    fileName: 'nic.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 1000,
    status: DocumentStatus.Pending,
    uploadedAt: '2026-12-01T10:00:00Z',
    isExpired: false,
    ...overrides,
  };
}

describe('owner documents', () => {
  it('asks companies for the business registration and buses for the route permit', () => {
    expect(requiredForOwner(OwnerType.Individual)).toEqual([DocumentType.NationalIdentityCard]);
    expect(requiredForOwner(OwnerType.Company)).toContain(DocumentType.BusinessRegistration);
    expect(requiredForVehicle(VehicleType.Bus)).toContain(DocumentType.RoutePermit);
    expect(requiredForVehicle(VehicleType.Van)).not.toContain(DocumentType.RoutePermit);
  });

  it('takes the newest upload of a type', () => {
    const rejected = document({ status: DocumentStatus.Rejected, uploadedAt: '2026-12-01T10:00:00Z' });
    const resent = document({ id: 'd2', status: DocumentStatus.Pending, uploadedAt: '2026-12-02T10:00:00Z' });
    expect(documentState(DocumentType.NationalIdentityCard, [])).toBe('missing');
    expect(documentState(DocumentType.NationalIdentityCard, [rejected])).toBe('rejected');
    expect(documentState(DocumentType.NationalIdentityCard, [rejected, resent])).toBe('pending');
    expect(
      documentState(DocumentType.NationalIdentityCard, [
        document({ status: DocumentStatus.Accepted, isExpired: true }),
      ]),
    ).toBe('expired');
  });

  it('only sends PDFs and images up to 10 MB', () => {
    expect(fileProblem({ uri: 'a', name: 'a.pdf', mimeType: 'application/pdf', size: 1000 })).toBeNull();
    expect(fileProblem({ uri: 'a', name: 'a.doc', mimeType: 'application/msword' })).toBe('type');
    expect(fileProblem({ uri: 'a', name: 'a.jpg', mimeType: 'image/jpeg', size: 11 * 1024 * 1024 })).toBe(
      'size',
    );
  });

  it('builds the multipart form the Fleet Service reads', () => {
    const form = uploadForm({
      subject: 2,
      subjectId: 'v1',
      documentType: DocumentType.Insurance,
      documentNumber: ' POL-1 ',
      expiresOn: '2027-06-30',
      file: { uri: 'file:///photo.jpg', name: 'photo.jpg', mimeType: 'image/jpeg' },
    });
    expect(form.get('subject')).toBe('2');
    expect(form.get('documentType')).toBe(String(DocumentType.Insurance));
    expect(form.get('documentNumber')).toBe('POL-1');
    expect(form.get('expiresOn')).toBe('2027-06-30');
    expect(form.get('file')).toBeTruthy();
  });
});

describe('owner forms', () => {
  it('checks NIC numbers and dates', () => {
    expect(isNicNumber('123456789V')).toBe(true);
    expect(isNicNumber('200012345678')).toBe(true);
    expect(isNicNumber('12345')).toBe(false);
    expect(isIsoDate('2027-02-28')).toBe(true);
    expect(isIsoDate('2027-02-30')).toBe(false);
  });

  it('checks bank accounts like the Fleet Service', () => {
    const valid = {
      bankName: 'Bank of Ceylon',
      branchName: 'Jaffna',
      accountName: 'Yarl',
      accountNumber: '0001 2345 67',
    };
    expect(bankErrors(valid)).toEqual({});
    expect(bankErrors({ ...valid, accountNumber: '12' })).toEqual({
      accountNumber: 'driver.bank.accountInvalid',
    });
  });

  it('checks a new vehicle and a new driver', () => {
    const vehicle = {
      registrationNumber: 'NP NA-1234',
      vehicleType: VehicleType.Van,
      make: 'Toyota',
      model: 'KDH',
      year: '2019',
      seats: '14',
      hasAirConditioning: true,
      routePermitNumber: '',
      features: '',
    };
    expect(vehicleErrors(vehicle, 2026)).toEqual({});
    expect(vehicleErrors({ ...vehicle, year: '2030', seats: '0' }, 2026)).toEqual({
      year: 'driver.vehicles.yearInvalid',
      seats: 'driver.vehicles.seatsInvalid',
    });
    const driver = {
      fullName: 'Ravi Kumar',
      phoneNumber: '077 123 4567',
      nicNumber: '901234567V',
      licenceNumber: 'B1234567',
      licenceExpiresOn: '2028-01-31',
    };
    expect(driverErrors(driver, '2026-12-10')).toEqual({});
    expect(driverErrors({ ...driver, licenceExpiresOn: '2026-12-01' }, '2026-12-10')).toEqual({
      licenceExpiresOn: 'driver.drivers.expiryInvalid',
    });
  });
});

describe('schedules', () => {
  it('reads times, durations and days', () => {
    expect(parseTime('6:30')).toBe('06:30:00');
    expect(parseTime('2215')).toBe('22:15:00');
    expect(parseTime('25:00')).toBeNull();
    expect(parseDuration('8', '15')).toBe(495);
    expect(parseDuration('0', '5')).toBeNull();
    expect(daysLabel(127, t)).toBe('Daily');
    expect(daysLabel(toggleDay(0, 1) | 16, t)).toBe('Mon, Fri');
  });

  it('runs buses as bus trips and vans as shared vans', () => {
    expect(tripTypeForVehicle(VehicleType.Bus)).toBe(TripType.Bus);
    expect(tripTypeForVehicle(VehicleType.Van)).toBe(TripType.SharedVan);
    expect(tripTypeForVehicle(VehicleType.Car)).toBeNull();
  });

  it('needs a route, vehicle and layout only when creating', () => {
    const values = {
      routeId: null,
      vehicleId: null,
      seatLayoutId: null,
      departure: '06:30',
      hours: '8',
      minutes: '0',
      days: 127,
      validFrom: '2026-12-11',
      validTo: '',
      price: '3200',
      hasAirConditioning: true,
      driverId: null,
    };
    expect(Object.keys(scheduleErrors(values, true, parsePrice)).sort()).toEqual([
      'routeId',
      'seatLayoutId',
      'vehicleId',
    ]);
    expect(scheduleErrors(values, false, parsePrice)).toEqual({});
    expect(scheduleErrors({ ...values, validTo: '2026-12-01', days: 0 }, false, parsePrice)).toEqual({
      validTo: 'driver.schedules.validToInvalid',
      days: 'driver.schedules.daysRequired',
    });
  });
});

describe('earnings periods', () => {
  it('runs weeks Monday to Sunday and months from the first', () => {
    expect(mondayOf('2026-12-10')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
    expect(periodRange('thisWeek', '2026-12-10')).toEqual({ from: '2026-12-07', to: '2026-12-10' });
    expect(periodRange('lastWeek', '2026-12-10')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(periodRange('thisMonth', '2026-12-10')).toEqual({ from: '2026-12-01', to: '2026-12-10' });
    expect(periodRange('lastMonth', '2026-03-05')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
});
