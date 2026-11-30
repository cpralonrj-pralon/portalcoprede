'use client';

import React, { useState } from 'react';
import { Profile } from '@/types/database';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

interface PortalLayoutProps {
  profile: Profile;
  children: React.ReactNode;
}

export function PortalLayout({ profile, children }: PortalLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9]">
      <Header
        profile={profile}
        onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
      />
      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar
          profile={profile}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
