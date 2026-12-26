"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Timer,
  LayoutDashboard,
  Calendar,
  BarChart3,
  Trophy,
  CheckSquare,
  Target,
  Medal,
  Palette,
  LifeBuoy,
  ChevronLeft,
  ChevronRight,
  LogOut,
  LogIn,
  Sparkles,
  FileBarChart,
  FileText,
  Music,
  Users,
  Wrench,
  FileCheck2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTimerStore } from "@/store/timerStore";
import BrandLogo from "@/components/layout/BrandLogo";

interface SidebarProps {
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  highlight?: boolean;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

function AppSidebar({ mobileOpen, setMobileOpen }: SidebarProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const collapsed = useTimerStore((state) => state.sidebarCollapsed);
  const setCollapsed = useTimerStore((state) => state.setSidebarCollapsed);
  const isRunning = useTimerStore((state) => state.isRunning);
  const resetUserContext = useTimerStore((state) => state.resetUserContext);
  const queryClient = useQueryClient();

  // Sync live user profile data for immediate avatar & name updates
  const { data: userProfile } = useQuery({
    queryKey: ["userProfile", session?.user?.email],
    queryFn: async () => {
      const res = await fetch("/api/user");
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!session?.user,
    staleTime: 30 * 1000,
  });

  const sidebarAvatar = userProfile?.avatar || session?.user?.image;
  const sidebarName = userProfile?.name || session?.user?.name;
  const isCompact = collapsed && !mobileOpen;

  const handleSignOut = () => {
    resetUserContext();
    queryClient.clear();
    signOut({ callbackUrl: "/login" });
  };

  const navGroups: NavGroup[] = [
    {
      title: "Focus",
      items: [
        { label: "Timer", href: "/timer", icon: Timer, highlight: isRunning },
        { label: "AI Coach", href: "/ai", icon: Sparkles, badge: "AI" },
        { label: "Answer Grader", href: "/grader", icon: FileCheck2, badge: "PDF" },
        { label: "Study Notes", href: "/notes", icon: FileText },
        { label: "Planner", href: "/planner", icon: Calendar },
        { label: "Study Lab", href: "/tools", icon: Wrench, badge: "Tools" },
        { label: "Habits", href: "/habits", icon: CheckSquare },
        { label: "Goals", href: "/goals", icon: Target },
      ],
    },
    {
      title: "Insights",
      items: [
        { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
        { label: "Analytics", href: "/analytics", icon: BarChart3 },
        { label: "Weekly Report", href: "/report", icon: FileBarChart },
        { label: "Rankings", href: "/leaderboard", icon: Trophy },
      ],
    },
    {
      title: "Connect",
      items: [
        { label: "Study Groups", href: "/groups", icon: Users, badge: "Chat" },
        { label: "Music Hub", href: "/music", icon: Music },
      ],
    },
    {
      title: "Preferences",
      items: [
        { label: "Achievements", href: "/profile?tab=achievements", icon: Medal },
        { label: "Appearance", href: "/appearance", icon: Palette },
        { label: "Support", href: "/contact", icon: LifeBuoy },
      ],
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 print:hidden bg-[#050508]/90 backdrop-blur-2xl border-r border-white/[0.08] shadow-[12px_0_40px_rgba(0,0,0,0.45)] transition-all duration-300 flex flex-col justify-between ${
          collapsed ? "lg:w-20 w-64 max-w-[85vw]" : "w-64 max-w-[85vw]"
        } ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Top: Logo & Grouped Navigation */}
        <div className="flex-1 flex flex-col min-h-0">
          <div
            className={`h-14 flex items-center border-b border-white/[0.08] shrink-0 ${
              isCompact ? "justify-center px-2" : "justify-between px-4"
            }`}
          >
            <Link
              href="/"
              className="flex items-center gap-2.5 overflow-hidden group"
              onClick={() => setMobileOpen(false)}
            >
              <BrandLogo className="w-8 h-8 rounded-xl shrink-0 ring-1 ring-white/15 group-hover:ring-white/30 transition-all" />
              {!isCompact && (
                <div className="flex flex-col leading-tight">
                  <span className="font-semibold tracking-tight text-white text-[15px]">
                    FocusDesk
                  </span>
                  <span className="text-[10px] text-cyan-400/80 tracking-widest uppercase font-medium">
                    Study OS
                  </span>
                </div>
              )}
            </Link>

            {!isCompact && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  className="hidden lg:flex p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="lg:hidden p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
                  title="Close menu"
                  aria-label="Close navigation menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Expand button bar when collapsed */}
          {isCompact && (
            <div className="hidden lg:flex justify-center pt-2.5 pb-1 shrink-0">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 border border-transparent hover:border-neutral-800 transition-colors"
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Navigation Sections */}
          <nav aria-label="Workspace Navigation" className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-3 space-y-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {navGroups.map((group, groupIdx) => (
              <div key={group.title} className="space-y-0.5">
                {!isCompact ? (
                  <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500 select-none">
                    {group.title}
                  </p>
                ) : (
                  groupIdx > 0 && (
                    <div className="mx-3 my-2 border-t border-neutral-800/70" />
                  )
                )}

                {group.items.map((item) => {
                  const basePath = item.href.split("?")[0];
                  const isActive =
                    item.href === pathname ||
                    (!item.href.includes("?") && pathname === basePath);
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      title={isCompact ? item.label : undefined}
                      className={`group relative flex items-center rounded-xl text-[13px] transition-all duration-150 ${
                        isCompact
                          ? "justify-center w-10 h-10 mx-auto"
                          : "gap-2.5 px-2.5 py-2"
                      } ${
                        isActive
                          ? "bg-gradient-to-r from-white/[0.12] to-white/[0.04] text-white font-semibold border border-white/15 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_4px_16px_rgba(0,0,0,0.3)]"
                          : "text-neutral-400 font-medium border border-transparent hover:text-neutral-100 hover:bg-white/[0.05]"
                      }`}
                    >
                      {/* Crisp left indicator for active item in expanded view */}
                      {isActive && !isCompact && (
                        <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full bg-gradient-to-b from-cyan-400 to-violet-400" />
                      )}

                      <Icon
                        strokeWidth={isActive ? 2.1 : 1.8}
                        className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                          isActive
                            ? "text-white"
                            : "text-neutral-500 group-hover:text-neutral-200"
                        }`}
                      />

                      {!isCompact && (
                        <div className="flex items-center justify-between flex-1 min-w-0">
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-300 border border-violet-500/25">
                              {item.badge}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Active timer pulse indicator */}
                      {item.highlight && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0 ${
                            isCompact ? "absolute top-2 right-2" : "ml-auto"
                          }`}
                        />
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom User Area */}
        <div className="p-2.5 border-t border-neutral-800/70 shrink-0">
          {session?.user ? (
            <div
              className={`flex items-center gap-2.5 p-2 rounded-xl bg-neutral-900/50 border border-neutral-800/70 ${
                isCompact ? "justify-center" : ""
              }`}
            >
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className="w-8 h-8 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xs font-semibold shrink-0 overflow-hidden hover:ring-2 hover:ring-neutral-600 transition-all"
                title="View Profile"
              >
                {sidebarAvatar ? (
                  <img
                    src={sidebarAvatar}
                    alt={sidebarName || "User"}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  (sidebarName || "U")[0].toUpperCase()
                )}
              </Link>

              {!isCompact && (
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 min-w-0 hover:opacity-85 transition-opacity"
                >
                  <p className="text-xs font-semibold text-white truncate">
                    {sidebarName}
                  </p>
                  <p className="text-[10px] text-neutral-500 truncate">
                    {(session.user as any).username
                      ? `@${(session.user as any).username}`
                      : session.user.email}
                  </p>
                </Link>
              )}

              {!isCompact && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors shrink-0"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <div>
              {!isCompact ? (
                <div className="p-2.5 rounded-xl bg-neutral-900/50 border border-neutral-800/70 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-neutral-200 font-medium">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Guest Mode
                    </span>
                    <span className="text-[10px] text-neutral-500">Local</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="text-center py-1.5 rounded-lg border border-neutral-700/80 hover:border-neutral-500 text-neutral-200 hover:text-white font-medium transition-colors"
                    >
                      Login
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileOpen(false)}
                      className="text-center py-1.5 rounded-lg bg-white text-black font-semibold hover:bg-neutral-200 transition-colors"
                    >
                      Sign Up
                    </Link>
                  </div>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center w-10 h-10 mx-auto rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
                  title="Log in"
                >
                  <LogIn className="w-4 h-4" />
                </Link>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

const MemoizedAppSidebar = React.memo(AppSidebar);
export { MemoizedAppSidebar as AppSidebar };
export default MemoizedAppSidebar;

