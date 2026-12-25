import React from "react";

interface BrandLogoProps {
  className?: string;
  alt?: string;
}

export default function BrandLogo({
  className = "w-9 h-9 rounded-xl",
  alt = "FocusDesk Logo",
}: BrandLogoProps) {
  return (
    <img
      src="/favicon.ico"
      alt={alt}
      width={36}
      height={36}
      decoding="async"
      className={`object-contain shrink-0 select-none ${className}`}
    />
  );
}
