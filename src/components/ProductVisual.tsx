import { useState } from 'react';
import { Croissant } from 'lucide-react';
import type { BakeryProduct } from '../types/bakery';

interface ProductVisualProps {
  product: BakeryProduct;
  className?: string;
}

export function ProductVisual({ product, className = '' }: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (product.visualType === 'hamper_svg') {
    return (
      <div
        className={`relative w-full h-full bg-[#EFECE5] flex items-center justify-center overflow-hidden ${className}`}
      >
        <svg
          viewBox="0 0 400 300"
          className="w-full h-full"
          role="img"
          aria-label={product.name}
        >
          <rect width="400" height="300" fill="#EFECE5" />
          <circle cx="200" cy="150" r="108" fill="#FAF9F6" stroke="#D8D0C5" strokeWidth="1" />
          {/* Artisan gift box illustration */}
          <rect
            x="112"
            y="108"
            width="176"
            height="104"
            rx="4"
            fill="#FAF9F6"
            stroke="#3E2723"
            strokeWidth="1.75"
          />
          <rect
            x="104"
            y="92"
            width="192"
            height="22"
            rx="3"
            fill="#F2EFE9"
            stroke="#3E2723"
            strokeWidth="1.75"
          />
          <line x1="200" y1="92" x2="200" y2="212" stroke="#3E2723" strokeWidth="1.75" />
          <line x1="112" y1="158" x2="288" y2="158" stroke="#D8D0C5" strokeWidth="1" />
          {/* Ribbon bow */}
          <path
            d="M200 92 C184 72, 162 76, 174 92 C184 96, 194 94, 200 92 Z"
            fill="#3E2723"
          />
          <path
            d="M200 92 C216 72, 238 76, 226 92 C216 96, 206 94, 200 92 Z"
            fill="#3E2723"
          />
          <text
            x="200"
            y="186"
            textAnchor="middle"
            fill="#3E2723"
            fontSize="11"
            fontWeight="600"
            letterSpacing="2.5"
          >
            KARSA BAKEHOUSE
          </text>
        </svg>
      </div>
    );
  }

  if (!product.imageUrl || imgFailed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-[#F2EFE9] to-[#E5E0D8] flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <Croissant className="w-8 h-8 text-[#3E2723]/70 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#686259]">{product.name}</span>
      </div>
    );
  }

  return (
    <img
      src={product.imageUrl}
      alt={product.name}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
