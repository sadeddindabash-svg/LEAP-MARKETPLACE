// patch-hub-parcel-colours: every parcel card is filled with the colour of where it stands (mockup "Hub parcel colours", strong fill):
//   green   delivered to the buyer: done
//   red     flagged, or its part returned to the supplier / discarded at the hub (a fault case)
//   yellow  every other step: awaiting receipt, received, opened, inspected, packed, shipped to the buyer (still moving)
// The open parcel's header takes the same colour; the selected card gets a navy ring; a parcel waiting too long keeps its "⚠ days" text.
export const RED_STATUSES = ["flagged", "returned_to_supplier", "discarded_at_hub"];
export const parcelTone = (s) => (!s ? "yellow" : s.status === "delivered" ? "green" : RED_STATUSES.includes(s.status) ? "red" : "yellow");
// the green is a little deeper than the mockup's so white text on it stays easy to read (contrast 4.5:1)
export const PARCEL_FILL = {
  green: { bg: "#15805A", ink: "#FFFFFF", soft: "rgba(255,255,255,0.86)", chip: "rgba(255,255,255,0.20)", line: "rgba(255,255,255,0.35)" },
  red: { bg: "#C0362C", ink: "#FFFFFF", soft: "rgba(255,255,255,0.86)", chip: "rgba(255,255,255,0.20)", line: "rgba(255,255,255,0.35)" },
  yellow: { bg: "#F9B317", ink: "#0B3146", soft: "rgba(11,49,70,0.80)", chip: "rgba(255,255,255,0.45)", line: "rgba(11,49,70,0.22)" },
};
export const parcelFill = (s) => PARCEL_FILL[parcelTone(s)];
// the selected card: a white gap, then a navy ring, so it stands out among cards of the same colour
export const SELECTED_RING = "0 0 0 2px #FFFFFF, 0 0 0 5px #0B3146";
