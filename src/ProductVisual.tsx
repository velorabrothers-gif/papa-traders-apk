import React, { useState } from 'react';
import { Boxes, Layers, Package } from 'lucide-react';

interface ProductVisualProps {
  imageUrl: string;
  name: string;
  categoryName: string;
  className?: string;
}

export const ProductVisual: React.FC<ProductVisualProps> = ({
  imageUrl,
  name,
  categoryName,
  className = 'w-full h-full',
}) => {
  const [failed, setFailed] = useState(false);

  if (imageUrl === 'svg://stone-boulder') {
    return (
      <div
        className={`${className} bg-gradient-to-br from-[#16161d] via-[#121218] to-[#0c0c10] flex flex-col items-center justify-center p-6 select-none relative overflow-hidden`}
      >
        <svg viewBox="0 0 180 120" className="w-40 h-28 drop-shadow-lg" aria-hidden="true">
          <polygon points="35,95 62,48 104,42 130,85 92,102" fill="#272732" stroke="#8B5CF6" strokeOpacity="0.45" strokeWidth="2" />
          <polygon points="62,48 104,42 92,72 50,78" fill="#323242" />
          <polygon points="105,88 128,54 156,64 148,96" fill="#21212b" stroke="#7C3AED" strokeOpacity="0.4" strokeWidth="2" />
          <polygon points="18,96 36,68 62,76 54,98" fill="#1e1e26" stroke="#A78BFA" strokeOpacity="0.3" strokeWidth="1.5" />
        </svg>
        <span className="mt-2 text-xs font-medium text-zinc-400 tracking-wide">
          Granite Boulder Grade
        </span>
      </div>
    );
  }

  if (imageUrl === 'svg://binding-wire') {
    return (
      <div
        className={`${className} bg-gradient-to-br from-[#16161d] via-[#121218] to-[#0c0c10] flex flex-col items-center justify-center p-6 select-none relative overflow-hidden`}
      >
        <svg viewBox="0 0 180 120" className="w-40 h-28" aria-hidden="true">
          <ellipse cx="90" cy="60" rx="48" ry="30" fill="none" stroke="#8B5CF6" strokeWidth="4" strokeOpacity="0.7" />
          <ellipse cx="90" cy="60" rx="40" ry="23" fill="none" stroke="#A78BFA" strokeWidth="3" strokeOpacity="0.65" />
          <ellipse cx="90" cy="60" rx="32" ry="17" fill="none" stroke="#D4D4D8" strokeWidth="2.5" strokeOpacity="0.75" />
          <ellipse cx="90" cy="60" rx="24" ry="11" fill="none" stroke="#7C3AED" strokeWidth="2" />
        </svg>
        <span className="mt-2 text-xs font-medium text-zinc-400 tracking-wide">
          MS Hardware &amp; Accessories
        </span>
      </div>
    );
  }

  if (!imageUrl || failed) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-[#191825] via-[#13131a] to-[#0c0c10] flex flex-col items-center justify-center p-6 text-center`}
      >
        <div className="w-12 h-12 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-400 mb-2">
          {categoryName.toLowerCase().includes('brick') ? (
            <Layers className="w-6 h-6" />
          ) : categoryName.toLowerCase().includes('cement') ? (
            <Package className="w-6 h-6" />
          ) : (
            <Boxes className="w-6 h-6" />
          )}
        </div>
        <p className="text-xs font-medium text-zinc-300 line-clamp-1 max-w-[180px]">{name}</p>
        <p className="text-[11px] text-zinc-500 mt-0.5">{categoryName}</p>
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover`}
      loading="lazy"
    />
  );
};
