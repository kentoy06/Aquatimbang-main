// Condition of the fish when bought, used by the Profit Helper and the
// end-of-day record. NOTE: the expected unsold % comes from the vendors'
// end-of-day records for this fish and condition, or else from the
// Administrator's starting % (backend/api/spoilage.py explains the formula).
// `fallback` is only used if the server can't be reached; it matches the
// default starting values in System Configuration.
export const CONDITIONS = [
  { key: "very_fresh", label: "Very fresh (bright eyes, red gills, firm)", fallback: 3 },
  { key: "fresh", label: "Fresh", fallback: 5 },
  { key: "fair", label: "Fair (soft, dull eyes)", fallback: 15 },
  { key: "poor", label: "Poor", fallback: 30 },
];
