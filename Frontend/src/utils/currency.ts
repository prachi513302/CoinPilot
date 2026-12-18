const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrSubUnitFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 4,
  maximumFractionDigits: 6,
});

export const formatINR = (value: number): string => {
  if (!Number.isFinite(value)) {
    return "₹0.00";
  }

  return inrFormatter.format(value);
};

export const formatINRValue = (
  value: number | null | undefined
): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  const abs = Math.abs(value);
  if (abs > 0 && abs < 1) {
    return inrSubUnitFormatter.format(value);
  }

  return inrFormatter.format(value);
};