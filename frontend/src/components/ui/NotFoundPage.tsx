import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileQuestion, Home, ArrowLeft } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-[65vh] flex items-center justify-center px-4 py-16 bg-slate-50 dark:bg-[#111111] font-sans">
      <div className="max-w-md w-full bg-white dark:bg-[#111111] rounded-3xl border border-slate-200 dark:border-[#303030] shadow-xs p-8 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-[#EBF2F7] text-[#2C6291] flex items-center justify-center mx-auto">
          <FileQuestion className="h-8 w-8" />
        </div>
        <p className="text-xs font-black uppercase tracking-widest text-[#2C6291]">Error 404</p>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">Page Not Found</h1>
        <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Go Back</span>
          </button>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2C6291] hover:bg-[#1C4263] text-white text-xs font-bold shadow-xs transition-colors"
          >
            <Home className="h-4 w-4" />
            <span>Return to Storefront</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
