import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const SessionLoadingScreen: React.FC = () => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-[#090B18] text-slate-300">
    <img
      src="/RKB_QUIZ_ARENA.png"
      alt="QUIZARENA Logo"
      className="mb-4 h-16 w-auto object-contain drop-shadow-[0_0_18px_rgba(0,245,255,0.4)]"
    />
    <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
      <Loader2 className="h-4 w-4 animate-spin" />
      Restoring QUIZARENA session...
    </div>
  </div>
);

export const ProtectedRoute: React.FC<{ children: React.ReactNode; requireAdmin?: boolean }> = ({
  children,
  requireAdmin = false,
}) => {
  const { authUser, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <SessionLoadingScreen />;
  }

  if (!authUser) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireAdmin && profile?.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

export const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authUser, loading } = useAuth();

  if (loading) {
    return <SessionLoadingScreen />;
  }

  if (authUser) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};
