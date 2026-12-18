
import { useState } from "react";

interface CoinIconProps {
  baseAsset: string;
  name: string;
  size?: number;
}

export default function CoinIcon({
  baseAsset,
  name,
  size = 32,
}: CoinIconProps) {
  const normalizedAsset = baseAsset.trim().toLowerCase();
  const [failedAsset, setFailedAsset] = useState<string | null>(null);
  const hasError = failedAsset === normalizedAsset;

  if (!normalizedAsset || hasError) {
    return (
      <span className="text-[11px] font-bold uppercase tracking-tight text-sky-300">
        {baseAsset.trim().toUpperCase() || "?"}
      </span>
    );
  }

  const iconUrl = `https://cdn.jsdelivr.net/gh/vadimmalykhin/binance-icons/crypto/${normalizedAsset}.svg`;

  return (
    <img
      src={iconUrl}
      alt={`${name} logo`}
      width={size}
      height={size}
      style={{
        objectFit: "contain",
        borderRadius: "50%",
      }}
      onError={() => {
        setFailedAsset(normalizedAsset);
      }}
    />
  );
}
