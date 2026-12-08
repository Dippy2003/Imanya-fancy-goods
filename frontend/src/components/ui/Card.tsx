import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  title,
  subtitle,
  action,
}) => {
  return (
    <div className={`bg-white dark:bg-[#111111] rounded-2xl border border-gray-100 dark:border-[#303030] shadow-sm overflow-hidden ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between border-b border-gray-50 dark:border-[#303238] px-6 py-4">
          <div>
            {title && <h3 className="text-base font-semibold text-gray-900 dark:text-[#F5F5F5]">{title}</h3>}
            {subtitle && <p className="text-xs text-gray-500 dark:text-[#71717A] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className="p-6">{children}</div>
    </div>
  );
};
