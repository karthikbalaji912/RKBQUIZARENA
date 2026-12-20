import React from 'react';

export const SkeletonCard: React.FC<{ className?: string }> = ({ className = 'h-32' }) => (
  <div className={`glass-card animate-pulse rounded-2xl p-5 ${className}`}>
    <div className="h-4 w-1/3 rounded bg-white/10" />
    <div className="mt-4 h-7 w-1/2 rounded bg-white/10" />
    <div className="mt-3 h-3 w-3/4 rounded bg-white/5" />
  </div>
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="glass-card flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
    {icon && <div className="mb-3 rounded-2xl bg-white/5 p-3 text-cyan-300">{icon}</div>}
    <h3 className="font-display text-lg font-bold text-white">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-slate-400">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
