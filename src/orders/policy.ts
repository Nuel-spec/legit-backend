import { createHmac } from 'node:crypto';
import { AuthError } from '../auth/service.js';
export const orderPolicy = {version:'development-2026-10-27',reservationSeconds:900,sellerCommissionBps:1000,
  companyCommissionBps:0,commissionBasis:'items_excluding_delivery',commissionRounding:'half_up_per_suborder',
  paymentFeeResponsibility:'platform',codEnabled:false} as const;
export function commissionMinor(itemsMinor:number,bps:number) {
  if (!Number.isSafeInteger(itemsMinor) || itemsMinor<0 || !Number.isInteger(bps) || bps<0 || bps>10000) throw new AuthError(400,'INVALID_AMOUNT');
  return Number((BigInt(itemsMinor)*BigInt(bps)+5000n)/10000n);
}
export function trackingToken(guestBasketToken:string,orderId:string) {
  return createHmac('sha256',guestBasketToken).update(`legit-order-tracking-v1:${orderId}`).digest('base64url');
}
