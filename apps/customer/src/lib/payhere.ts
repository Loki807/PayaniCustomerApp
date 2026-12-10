import { PayHereMode, type CheckoutResponse } from '@payani/api';

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * In development the payment simulator is served by the gateway, whose public address the server knows as
 * localhost. A phone cannot reach the computer's localhost, so point it at the gateway address the app uses.
 */
export function reachableActionUrl(
  checkout: Pick<CheckoutResponse, 'actionUrl' | 'mode'>,
  apiUrl: string,
): string {
  if (checkout.mode !== PayHereMode.Simulator) {
    return checkout.actionUrl;
  }

  const action = new URL(checkout.actionUrl);
  if (action.hostname !== 'localhost' && action.hostname !== '127.0.0.1') {
    return checkout.actionUrl;
  }

  const api = new URL(apiUrl);
  action.protocol = api.protocol;
  action.host = api.host;
  return action.toString();
}

/**
 * A page that posts the checkout fields to PayHere (or the simulator) as soon as it opens, the way PayHere's
 * hosted checkout expects. The fields and their hash come from Payment Service; nothing here is secret.
 */
export function checkoutHtml(actionUrl: string, fields: Record<string, string>, waitingText: string): string {
  const inputs = Object.entries(fields)
    .map(([name, value]) => `<input type="hidden" name="${escape(name)}" value="${escape(String(value))}">`)
    .join('');
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:90vh;color:#334155">
<p>${escape(waitingText)}</p>
<form id="pay" method="post" action="${escape(actionUrl)}">${inputs}</form>
<script>document.getElementById('pay').submit();</script>
</body></html>`;
}

export type PaymentOutcome = 'returned' | 'cancelled' | null;

/** PayHere sends the browser to return_url or cancel_url at the end; the app stops there instead of loading it. */
export function outcomeFor(url: string, fields: Record<string, string>): PaymentOutcome {
  const returnUrl = fields['return_url'];
  const cancelUrl = fields['cancel_url'];
  if (returnUrl && url.startsWith(returnUrl)) return 'returned';
  if (cancelUrl && url.startsWith(cancelUrl)) return 'cancelled';
  return null;
}
