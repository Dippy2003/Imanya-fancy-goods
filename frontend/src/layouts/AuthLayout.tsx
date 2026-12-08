import React from 'react';
import { Outlet, Link, useNavigate } from 'react-router-dom';
import { Settings } from 'lucide-react';

export const AuthLayout: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div className="relative min-h-screen flex flex-col justify-center items-center p-3 sm:p-6 bg-slate-50 dark:bg-[#111111]">
      <button
        type="button"
        onClick={() => navigate('/settings')}
        className="absolute top-4 right-4 p-2 rounded-xl text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm"
        title="Settings"
        aria-label="Open settings"
      >
        <Settings className="h-5 w-5" />
      </button>
      <div className="w-full max-w-md">
        {/* Brand Header with Official Logo */}
        <div className="text-center mb-5 sm:mb-6">
          <Link to="/" className="inline-flex flex-col items-center gap-2 text-slate-900 group">
            <img
              src="/logo.png"
              alt="Imanya Fancy Goods Logo"
              className="h-16 w-16 sm:h-20 sm:w-20 object-contain rounded-full bg-white shadow-md group-hover:scale-105 transition-transform"
            />
            <span className="text-xl sm:text-2xl font-black tracking-tight text-[#2C6291]">
              IMANYA FANCY GOODS
            </span>
          </Link>
          <p className="text-xs text-slate-500 font-medium mt-1">Direct Imports & Distribution Portal</p>
        </div>

        {/* Auth Body */}
        <div className="bg-white dark:bg-[#111111] rounded-2xl sm:rounded-3xl p-5 sm:p-8 shadow-xs border border-slate-200 dark:border-[#303030]">
          <Outlet />
        </div>
      </div>
    </div>
  );
};
