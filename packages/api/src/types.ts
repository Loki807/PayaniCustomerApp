// Short names for the schemas the app uses. Regenerate src/generated with `pnpm api:generate`.
import type { components as Booking } from './generated/booking';
import type { components as Identity } from './generated/identity';
import type { components as Payment } from './generated/payment';
import type { components as Tracking } from './generated/tracking';
import type { components as Trip } from './generated/trip';

type BookingSchemas = Booking['schemas'];
type IdentitySchemas = Identity['schemas'];
type PaymentSchemas = Payment['schemas'];
type TripSchemas = Trip['schemas'];
type TrackingSchemas = Tracking['schemas'];

export type AuthResponse = IdentitySchemas['AuthResponse'];
export type AuthUser = IdentitySchemas['AuthUser'];
export type RequestOtpResponse = IdentitySchemas['RequestOtpResponse'];
export type ProfileResponse = IdentitySchemas['ProfileResponse'];
export type UpdateProfileRequest = IdentitySchemas['UpdateProfileRequest'];
export type SavedPassengerRequest = IdentitySchemas['SavedPassengerRequest'];
export type SavedPassengerResponse = IdentitySchemas['SavedPassengerResponse'];

export type StopResponse = TripSchemas['StopResponse'];
export type StopRef = TripSchemas['StopRef'];
export type TripSearchResult = TripSchemas['TripSearchResult'];
export type TripDetail = TripSchemas['TripDetail'];
export type TripStopResponse = TripSchemas['TripStopResponse'];
export type SeatLayoutResponse = TripSchemas['SeatLayoutResponse'];
export type SeatCellResponse = TripSchemas['SeatCellResponse'];
export type TripSegmentQuote = TripSchemas['TripSegmentQuote'];
export type QuoteStop = TripSchemas['QuoteStop'];
export type QuotePoint = TripSchemas['QuotePoint'];
export type TransferOption = TripSchemas['TransferOption'];
export type TripListItem = TripSchemas['TripListItem'];
export type FleetTripDetail = TripSchemas['FleetTripDetail'];
export type OwnerFleetResponse = TripSchemas['OwnerFleetResponse'];
export type OwnerVehicleResponse = TripSchemas['OwnerVehicleResponse'];

export type SeatMapResponse = BookingSchemas['SeatMapResponse'];
export type SeatState = BookingSchemas['SeatState'];
export type CreateHoldRequest = BookingSchemas['CreateHoldRequest'];
export type HoldResponse = BookingSchemas['HoldResponse'];
export type HoldPrice = BookingSchemas['HoldPrice'];
export type CreateBookingRequest = BookingSchemas['CreateBookingRequest'];
export type PassengerRequest = BookingSchemas['PassengerRequest'];
export type ContactRequest = BookingSchemas['ContactRequest'];
export type BookingResponse = BookingSchemas['BookingResponse'];
export type BookingListItem = BookingSchemas['BookingListItem'];
export type PassengerResponse = BookingSchemas['PassengerResponse'];
export type TicketResponse = BookingSchemas['TicketResponse'];
export type RefundRuleResponse = BookingSchemas['RefundRuleResponse'];
export type CancellationQuote = BookingSchemas['CancellationQuote'];
export type ReviewRequest = BookingSchemas['ReviewRequest'];
export type ReviewResponse = BookingSchemas['ReviewResponse'];
export type PaymentOptionsResponse = BookingSchemas['PaymentOptionsResponse'];
export type PagedBookings = BookingSchemas['PagedResultOfBookingListItem'];
export type TripManifest = BookingSchemas['TripManifest'];
export type ManifestPassenger = BookingSchemas['ManifestPassenger'];
export type ScanResult = BookingSchemas['ScanResult'];
export type CreateHireRequest = BookingSchemas['CreateHireRequest'];
export type HireRequestResponse = BookingSchemas['HireRequestResponse'];
export type HireQuoteResponse = BookingSchemas['HireQuoteResponse'];
export type PagedHireRequests = BookingSchemas['PagedResultOfHireRequestResponse'];
export type OpenHireRequest = BookingSchemas['OpenHireRequest'];
export type SendQuoteRequest = BookingSchemas['SendQuoteRequest'];
export type HireJob = BookingSchemas['HireJob'];

export type CheckoutResponse = PaymentSchemas['CheckoutResponse'];

export type TripLiveState = TrackingSchemas['TripLiveState'];
export type PositionFix = TrackingSchemas['PositionFix'];
export type PositionBatchResult = TrackingSchemas['PositionBatchResult'];
