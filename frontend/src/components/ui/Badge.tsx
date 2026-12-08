import React from 'react';
import { getStatusBadgeClass } from '../../utils/formatters';

interface BadgeProps {
  status?: string;
  variant?: 'gray' | 'blue' | 'green' | 'red' | 'amber';
  children?: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  status,
  variant,
  children,
  className = '',
}) => {
  let styleClass = '';

  if (status) {
    styleClass = getStatusBadgeClass(status);
  } else {
    const variants = {
      gray: 'bg-gray-100 dark:bg-[#111111] text-gray-700 dark:text-[#AAAAAA] border-gray-200 dark:border-[#303030]',
      blue: 'bg-[#EBF2F7] dark:bg-[#17252F] text-[#2C6291] dark:text-[#93C5FD] border-[#2C6291]/30 dark:border-[#3978A8]',
      green: 'bg-[#F4F9EC] dark:bg-[#10251A] text-[#6F9128] dark:text-[#86EFAC] border-[#9AC640]/40 dark:border-[#303238]',
      red: 'bg-rose-100 dark:bg-[#3A1118] text-rose-800 dark:text-[#FDA4AF] border-rose-200 dark:border-[#303238]',
      amber: 'bg-amber-100 dark:bg-[#2D220A] text-amber-800 dark:text-[#FCD34D] border-amber-200 dark:border-[#303238]',
    };
    styleClass = variants[variant || 'gray'];
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styleClass} ${className}`}>
      {children || status}
    </span>
  );
};
