import React from "react";

/**
 * Placeholder animado (shimmer) para carregamentos assíncronos e Suspense.
 */
export default function VeltroSkeleton({
  height = 18,
  width = "100%",
  radius = 8,
  style = {},
}) {
  return (
    <div
      className="veltro-skeleton"
      style={{
        height,
        width,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}
