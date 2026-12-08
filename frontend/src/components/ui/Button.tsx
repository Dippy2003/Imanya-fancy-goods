import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'success';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  className = '',
  disabled,
  ...props
}) => {
  const base = 'inline-flex items-center justify-center font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 dark:focus:ring-offset-[#111111] disabled:opacity-50 disabled:cursor-not-allowed';

  const variants = {
    primary: 'bg-[#2C6291] dark:bg-[#3978A8] text-white hover:bg-[#235077] dark:hover:bg-[#4A89BA] focus:ring-[#3978A8] shadow-sm',
    secondary: 'bg-gray-100 dark:bg-[#111111] text-gray-800 dark:text-[#FFFFFF] hover:bg-gray-200 dark:hover:bg-[#111111] focus:ring-gray-400',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 focus:ring-rose-500 shadow-sm',
    outline: 'border border-gray-300 dark:border-[#303030] bg-white dark:bg-[#111111] text-gray-700 dark:text-[#FFFFFF] hover:bg-gray-50 dark:hover:bg-[#111111] focus:ring-[#9AC640] shadow-sm',
    success: 'bg-[#9AC640] text-[#111111] hover:bg-[#88B035] focus:ring-[#9AC640] shadow-sm',
  };

  const sizes = {
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-base',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      )}
      {children}
    </button>
  );
};
