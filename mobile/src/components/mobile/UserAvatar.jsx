import React, { useState, useEffect } from 'react';
import { resolveAvatarUrl } from '../../utils/avatar';

const SIZE_CLASSES = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-11 h-11 text-sm'
};

const DOT_CLASSES = {
  sm: 'w-2.5 h-2.5 ring-1.5',
  md: 'w-3 h-3 ring-2',
  lg: 'w-3 h-3 ring-2'
};

export default function UserAvatar({
  src,
  name = 'Usuário',
  size = 'md',
  showStatus = false,
  online = false,
  className = ''
}) {
  const resolvedSrc = resolveAvatarUrl(src);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  const initial = (name || 'U').trim().charAt(0).toUpperCase() || 'U';
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const dotClass = DOT_CLASSES[size] || DOT_CLASSES.md;

  return (
    <div
      className={`relative shrink-0 rounded-full border border-sky-400/80 bg-gradient-to-b from-sky-400 to-sky-600 text-white flex items-center justify-center font-bold shadow-[inset_0_1px_2px_rgba(255,255,255,0.7),0_2px_5px_rgba(14,165,233,0.3)] ${sizeClass} ${className}`}
    >
      {resolvedSrc && !imgError ? (
        <img
          src={resolvedSrc}
          alt=""
          onError={() => setImgError(true)}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
      {showStatus && (
        <span
          className={`absolute bottom-0 right-0 rounded-full ring-white dark:ring-slate-900 transition-colors ${dotClass} ${
            online
              ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)]'
              : 'bg-slate-300 dark:bg-slate-600'
          }`}
        />
      )}
    </div>
  );
}
