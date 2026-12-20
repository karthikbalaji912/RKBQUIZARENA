import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { SiteFooter } from '../components/RkbBranding';

export const DashboardLayout: React.FC = () => (
  <div className="arena-grid-bg min-h-screen flex flex-col">
    <Navbar />
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
      <Outlet />
    </main>
    <SiteFooter />
  </div>
);
