import React from 'react';

export const FIXED_LOGO = {
  src: '/src/assets/images/logo_inbox_check_1797060199588.jpg',
  alt: 'DeskTriage logo',
  cropClass: 'scale-[1.36]',
};

export const BrandLogoBar: React.FC = () => {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="w-9 h-9 rounded-lg overflow-hidden border border-slate-200 bg-white shadow-2xs shrink-0">
        <img
          src={FIXED_LOGO.src}
          alt={FIXED_LOGO.alt}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover ${FIXED_LOGO.cropClass}`}
        />
      </div>
      <div className="min-w-0">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap block leading-tight">
          DeskTriage
        </span>
      </div>
    </div>
  );
};
