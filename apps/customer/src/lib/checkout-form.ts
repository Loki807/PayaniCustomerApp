import { PassengerGender, PaymentMethod, type CreateBookingRequest } from '@payani/api';
import { z } from 'zod';

import { normalizePhone } from './phone';

/** Error messages are translation keys; the screen shows t(message). */
const phone = z
  .string()
  .trim()
  .refine((value) => normalizePhone(value) !== null, 'validation.phone');

export function checkoutSchema(ladiesOnlySeats: ReadonlySet<string>) {
  return z
    .object({
      passengers: z.array(
        z.object({
          seatNumber: z.string().nullable(),
          fullName: z.string().trim().min(2, 'validation.name').max(100, 'validation.name'),
          phoneNumber: phone,
          gender: z.union([
            z.literal(PassengerGender.Unspecified),
            z.literal(PassengerGender.Female),
            z.literal(PassengerGender.Male),
          ]),
        }),
      ),
      contactName: z.string().trim().min(2, 'validation.name').max(100, 'validation.name'),
      contactPhone: phone,
      contactEmail: z.union([z.literal(''), z.string().trim().email('validation.email')]),
      isForSomeoneElse: z.boolean(),
      pickupPointId: z.string().nullable(),
      dropPointId: z.string().nullable(),
      promoCode: z.string().trim().max(30, 'validation.promo'),
      paymentMethod: z.union([z.literal(PaymentMethod.PayHere), z.literal(PaymentMethod.CashToDriver)], {
        message: 'validation.paymentMethod',
      }),
    })
    .superRefine((form, context) => {
      form.passengers.forEach((passenger, index) => {
        if (
          passenger.seatNumber !== null &&
          ladiesOnlySeats.has(passenger.seatNumber) &&
          passenger.gender !== PassengerGender.Female
        ) {
          context.addIssue({
            code: 'custom',
            path: ['passengers', index, 'gender'],
            message: 'validation.ladiesOnly',
          });
        }
      });
    });
}

export type CheckoutForm = z.infer<ReturnType<typeof checkoutSchema>>;

export function toBookingRequest(holdId: string, form: CheckoutForm): CreateBookingRequest {
  return {
    holdId,
    passengers: form.passengers.map((passenger) => ({
      fullName: passenger.fullName.trim(),
      phoneNumber: normalizePhone(passenger.phoneNumber)!,
      gender: passenger.gender,
      seatNumber: passenger.seatNumber,
      identityNumber: null,
    })),
    contact: {
      name: form.contactName.trim(),
      phone: normalizePhone(form.contactPhone)!,
      email: form.contactEmail.trim() === '' ? null : form.contactEmail.trim(),
      isForSomeoneElse: form.isForSomeoneElse,
    },
    paymentMethod: form.paymentMethod,
    pickupPointId: form.pickupPointId,
    dropPointId: form.dropPointId,
    promoCode: form.promoCode.trim() === '' ? null : form.promoCode.trim().toUpperCase(),
  };
}

/** Cash is offered only when the admin has it on and the booking is within the cash limit. */
export function cashAllowed(
  options: { cashEnabled: boolean; cashLimitPerBooking: number },
  total: number,
): boolean {
  return options.cashEnabled && total <= options.cashLimitPerBooking;
}
