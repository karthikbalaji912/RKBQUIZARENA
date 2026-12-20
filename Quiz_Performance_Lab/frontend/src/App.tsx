import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { AuthLayout } from './layouts/AuthLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import { ProtectedRoute, PublicRoute } from './components/RouteGuards';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { QuizPlayPage } from './pages/QuizPlayPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { MultiplayerPage } from './pages/MultiplayerPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { AdminPage } from './pages/AdminPage';
import { PerformanceLabPage } from './pages/PerformanceLabPage';

export const App: React.FC = () => (
  <BrowserRouter>
    <ToastProvider>
      <AuthProvider>
        <Routes>
          {/* Public Landing */}
          <Route path="/" element={<LandingPage />} />

          {/* Independent Authentication Layout */}
          <Route
            element={
              <PublicRoute>
                <AuthLayout />
              </PublicRoute>
            }
          >
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Protected Application Dashboard Layout */}
          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/subjects" element={<SubjectsPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/live-arena" element={<MultiplayerPage />} />
            <Route path="/multiplayer" element={<Navigate to="/live-arena" replace />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/play" element={<QuizPlayPage />} />
            <Route path="/play/:quizId" element={<QuizPlayPage />} />
            <Route
              path="/db-performance"
              element={
                <ProtectedRoute requireAdmin>
                  <PerformanceLabPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/performance"
              element={
                <ProtectedRoute requireAdmin>
                  <Navigate to="/db-performance" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </ToastProvider>
  </BrowserRouter>
);

export default App;
