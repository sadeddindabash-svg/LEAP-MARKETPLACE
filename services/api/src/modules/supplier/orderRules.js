/**
 * What a SUPPLIER may do to one of its sub-orders, and when.
 *
 * The supplier's own leg is: pending -> preparing -> shipped (to the inspection hub). Rules:
 *   - FORWARD ONLY: an order that is preparing cannot go back to pending; one that is shipped cannot go back to preparing or pending.
 *   - LOCKED once the hub has RECEIVED the parcel (its hub shipment is past "awaiting receipt"): the supplier can change nothing, neither the status nor
 *     the tracking number. The hub's own steps take over from there. If the hub flags a problem, the supplier does NOT reopen the order: it answers the
 *     FAULT CASE (replace or not, ETA, return address) and a replacement is a NEW order that starts again at pending.
 *   - LOCKED when the buyer cancelled the part.
 *   - Until the hub receives the parcel the supplier can still correct the tracking number.
 * Pure functions on purpose: the order list (what the portal shows) and the update route (what the server allows) use the same ones.
 */
const STAGES = ['pending', 'preparing', 'shipped'];

function describeControls({ status, hubShipmentStatus, direct = false, leapDeciding = false }) {
  if (status === 'cancelled') return { locked: true, lockReason: 'cancelled', allowedStatuses: [], canEditTracking: false, canAccept: false, canRefuse: false };
  // patch-refusal-requests: the supplier asked Leap (new price, more days, other): nothing to do until Leap decides
  if (leapDeciding) return { locked: true, lockReason: 'leap_deciding', allowedStatuses: [], canEditTracking: false, canAccept: false, canRefuse: false };
  // patch-direct-inspection: a supplier outside China ships STRAIGHT TO THE BUYER. Its shipment (no hub) is made at "inspected" when Leap approves
  // its photos: only then may it mark the order shipped. Once shipped to the buyer nothing can be changed here.
  if (direct) {
    if (hubShipmentStatus && hubShipmentStatus !== 'inspected') return { locked: true, lockReason: 'sent_to_buyer', allowedStatuses: [], canEditTracking: false, canAccept: false, canRefuse: false };
    const at = STAGES.indexOf(status);
    const approved = hubShipmentStatus === 'inspected';
    // patch-direct-tracking-lock: the tracking number too only once Leap has approved the photos
    return { locked: false, lockReason: null, allowedStatuses: STAGES.filter((s, i) => i > at && (s !== 'shipped' || approved)), canEditTracking: approved, canAccept: status === 'pending', canRefuse: status === 'pending' };
  }
  if (hubShipmentStatus && hubShipmentStatus !== 'awaiting_receipt') return { locked: true, lockReason: 'at_hub', allowedStatuses: [], canEditTracking: false, canAccept: false, canRefuse: false };
  const position = STAGES.indexOf(status);                // an old "dispute" row reads as -1: it may still move forward from the start
  return { locked: false, lockReason: null, allowedStatuses: STAGES.filter((_, i) => i > position), canEditTracking: true, canAccept: status === 'pending', canRefuse: status === 'pending' };      // answering a NEW order: accept or refuse
}

// Returns null when the change is allowed, or { code, message } when it must be refused (always HTTP 409).
function refuseChange({ status, hubShipmentStatus, direct = false, leapDeciding = false }, { status: wanted, trackingNumber }) {
  const controls = describeControls({ status, hubShipmentStatus, direct, leapDeciding });
  if (controls.lockReason === 'leap_deciding') return { code: 'leap_deciding', message: 'Leap is deciding on your request for this order. You will be told in the order.' };      // patch-refusal-requests
  if (direct && controls.lockReason === 'sent_to_buyer') return { code: 'order_sent_to_buyer', message: 'This order has been shipped to the buyer, so it can no longer be changed here. Contact Leap if something is wrong.' };
  if (direct && wanted === 'shipped' && status !== 'shipped' && hubShipmentStatus !== 'inspected') return { code: 'photos_not_approved', message: 'Leap has not approved the inspection photos yet. Send the 6 photos in the order, then ship once they are approved.' };
  // patch-direct-tracking-lock: straight to the buyer, no tracking number before Leap has approved the photos
  if (direct && trackingNumber !== undefined && trackingNumber !== null && hubShipmentStatus !== 'inspected') return { code: 'photos_not_approved', message: 'Leap has not approved the inspection photos yet. You can enter the tracking number once they are approved.' };
  if (controls.lockReason === 'cancelled') {
    return { code: 'order_cancelled', message: 'The buyer cancelled this part, so it can no longer be changed.' };
  }
  if (controls.lockReason === 'at_hub') {
    return { code: 'order_locked_at_hub', message: 'This parcel has reached the inspection hub, so it can no longer be changed here. If the hub finds a problem, the platform will contact you.' };
  }
  if (wanted !== undefined && wanted !== status && !controls.allowedStatuses.includes(wanted)) {
    return { code: 'status_cannot_go_back', message: `This order is already "${status}": its status can only move forward (pending, preparing, shipped), never back to "${wanted}".` };
  }
  return null;
}

module.exports = { STAGES, describeControls, refuseChange };
