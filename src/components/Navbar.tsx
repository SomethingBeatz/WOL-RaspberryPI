import React, { useState } from 'react';
import { 
  Zap, 
  LayoutDashboard, 
  Server, 
  History, 
  Settings as SettingsIcon, 
  LogOut, 
  Menu, 
  X,
  Radio
} from 'lucide-react';
import { UserSession } from '../types/index.js';

interface NavbarProps {
  currentTab: 'dashboard' | 'devices' | 'history' | 'settings';
  onSelectTab: (tab: 'dashboard' | 'devices' | 'history' | 'settings') => void;
  user: UserSession | null;
  onLogout: () => void;
  rpiOnline: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  user,
  onLogout,
  rpiOnline,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { id: 'dashboard' as const, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'devices' as const, label: 'Devices', icon: Server },
    { id: 'history' as const, label: 'History', icon: History },
    { id: 'settings' as const, label: 'Settings', icon: SettingsIcon },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-800 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text wordmark */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Zap className="h-5 w-5" />
          </div>
          <button 
            onClick={() => onSelectTab('dashboard')} 
            className="text-left text-lg font-bold tracking-tight text-white hover:text-emerald-400 transition-colors"
          >
            WoL Manager
          </button>
        </div>

        {/* Zone 2: Navigation Links */}
        <nav className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-zinc-800 text-white font-semibold shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Raspberry Pi Status & Actions */}
        <div className="hidden md:flex items-center gap-4">
          {/* Raspberry Pi Live indicator */}
          <div className="flex items-center gap-2 rounded-full bg-zinc-900 px-3 py-1 text-xs border border-zinc-800">
            <span className={`relative flex h-2 w-2`}>
              {rpiOnline && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
              )}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${rpiOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
            </span>
            <span className="text-zinc-300 font-medium">Raspberry Pi {rpiOnline ? 'Online' : 'Checking'}</span>
          </div>

          {user && (
            <button
              onClick={onLogout}
              title={`Logged in as ${user.username}. Click to log out.`}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-rose-400 hover:bg-zinc-900 rounded-lg transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <div className="flex md:hidden items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-zinc-900 px-2.5 py-1 text-xs border border-zinc-800">
            <span className={`inline-block h-2 w-2 rounded-full ${rpiOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
            <span className="text-zinc-300 text-[11px]">Pi Online</span>
          </div>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileMenuOpen && (
        <div className="border-b border-zinc-800 bg-zinc-950 px-4 pt-2 pb-4 md:hidden">
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                    isActive
                      ? 'bg-zinc-800 text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {user && (
            <div className="mt-3 pt-3 border-t border-zinc-800 flex justify-between items-center px-1">
              <span className="text-xs text-zinc-400">User: <strong className="text-zinc-200">{user.username}</strong></span>
              <button
                onClick={() => {
                  onLogout();
                  setMobileMenuOpen(false);
                }}
                className="flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 py-1 px-2 rounded hover:bg-zinc-900"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
