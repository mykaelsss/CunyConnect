'use client';

import { signOut } from '@cuny-connect/shared/auth';
import { useChatAlerts } from '@cuny-connect/shared/chat-alerts';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import {
  BellIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  HouseIcon,
  LogOutIcon,
  MessagesSquareIcon,
  SearchIcon,
  SettingsIcon,
  UserRoundIcon,
  UsersRoundIcon,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { ProfilePhoto } from '@/components/profile-photo';
import { Button } from '@/components/ui/button';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from '@/components/ui/sidebar';
import { Spinner } from '@/components/ui/spinner';
import { badgeText, useUnreadNotifications } from '@/lib/notifications';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';
import { useCampus } from '@/lib/use-campus';
import { cn } from '@/lib/utils';

type NavItem = { href: string; label: string; icon: LucideIcon; badge?: string | null };

/** The mobile app's five tabs. On a phone-sized window they are a bar along the bottom, like the app. */
function useTabs(): NavItem[] {
  const { unreadCount } = useChatAlerts();
  const unreadNotifications = useUnreadNotifications();
  return [
    { href: '/', label: 'Campus Feed', icon: HouseIcon },
    { href: '/events', label: 'Events', icon: CalendarDaysIcon },
    { href: '/chats', label: 'Communities', icon: MessagesSquareIcon, badge: badgeText(unreadCount) },
    { href: '/notifications', label: 'Notifications', icon: BellIcon, badge: badgeText(unreadNotifications) },
    { href: '/search', label: 'Search', icon: SearchIcon },
  ];
}

/** The mobile app's profile menu. */
const MENU: NavItem[] = [
  { href: '/profile', label: 'My profile', icon: UserRoundIcon },
  { href: '/sections', label: 'My sections', icon: BookOpenIcon },
  { href: '/clubs', label: 'Clubs', icon: UsersRoundIcon },
  { href: '/settings', label: 'Settings', icon: SettingsIcon },
];

/** Whether a nav item is the current page, or a page under it (such as a chat under Communities). */
function isCurrent(pathname: string, href: string) {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`) || (href === '/chats' && pathname.startsWith('/chat'));
}

/**
 * Every signed-in page sits in this: a sidebar with the app's tabs and profile menu on wide windows,
 * and on narrow ones a top bar whose profile photo opens that sidebar as a sheet, plus a bottom tab bar.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const tabs = useTabs();
  return (
    <SidebarProvider>
      <AppSidebar tabs={tabs} />
      <SidebarInset className="min-w-0">
        <MobileTopBar />
        <div className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">{children}</div>
        <MobileTabBar tabs={tabs} />
      </SidebarInset>
    </SidebarProvider>
  );
}

function AppSidebar({ tabs }: { tabs: NavItem[] }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);

  return (
    <Sidebar>
      <SidebarHeader>
        <Link href="/" onClick={close} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
          <Image src="/cuny-connect.png" alt="" width={32} height={32} className="rounded-lg" />
          <span className="font-heading text-lg font-semibold tracking-tight">CUNY Connect</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <NavMenu items={tabs} pathname={pathname} onNavigate={close} />
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>You</SidebarGroupLabel>
          <SidebarGroupContent>
            <NavMenu items={MENU} pathname={pathname} onNavigate={close} />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <Identity />
        <SignOutButton />
      </SidebarFooter>
    </Sidebar>
  );
}

function NavMenu({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate: () => void }) {
  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.href}>
          <SidebarMenuButton asChild isActive={isCurrent(pathname, item.href)} size="lg" className="h-10">
            <Link href={item.href} onClick={onNavigate}>
              <item.icon />
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
          {item.badge && (
            <SidebarMenuBadge className="bg-destructive text-white peer-hover/menu-button:text-white">
              <span className="sr-only">Unread: </span>
              {item.badge}
            </SidebarMenuBadge>
          )}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

/** The signed-in Student's photo, name and Home Campus, like the top of the mobile profile menu. */
function Identity() {
  const student = useSignedInStudent();
  const campus = useCampus(student?.homeCampusId);
  const profile = student?.profile;
  if (!profile) {
    return null;
  }
  return (
    <div className="flex items-center gap-3 px-2 py-1.5">
      <ProfilePhoto uri={profile.photoPath ? profilePhotoUrl(supabase, profile.photoPath) : null} size={40} />
      <div className="min-w-0">
        <p className="truncate font-heading text-base font-semibold tracking-tight">{profile.name}</p>
        {campus && <p className="truncate text-sm text-muted-foreground">{campus.name}</p>}
      </div>
    </div>
  );
}

function SignOutButton() {
  const [signingOut, setSigningOut] = useState(false);
  async function onSignOut() {
    setSigningOut(true);
    try {
      // The page gate then sends the Student to the Campus picker.
      await signOut(supabase);
    } catch (cause) {
      toast.error(errorMessage(cause, 'Could not sign out.'));
      setSigningOut(false);
    }
  }
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton onClick={onSignOut} disabled={signingOut} className="h-10">
          {signingOut ? <Spinner /> : <LogOutIcon />}
          <span>Sign out</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** On a phone-sized window: the profile photo that opens the menu, like the mobile app's top-left corner. */
function MobileTopBar() {
  const student = useSignedInStudent();
  const { openMobile, setOpenMobile } = useSidebar();
  const photoPath = student?.profile?.photoPath;
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-background/90 px-2 backdrop-blur md:hidden">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Open profile menu"
        aria-expanded={openMobile}
        onClick={() => setOpenMobile(true)}
        className="size-11 rounded-full">
        <ProfilePhoto uri={photoPath ? profilePhotoUrl(supabase, photoPath) : null} size={32} />
      </Button>
    </header>
  );
}

function MobileTabBar({ tabs }: { tabs: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid h-16 grid-cols-5">
        {tabs.map((tab) => {
          const current = isCurrent(pathname, tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'relative flex h-full flex-col items-center justify-center gap-1 text-[10px] font-medium',
                  current ? 'text-foreground' : 'text-muted-foreground',
                )}>
                <span className={cn('rounded-full px-4 py-1', current && 'bg-muted')}>
                  <tab.icon className="size-5" />
                </span>
                <span className="max-w-full truncate px-0.5">{tab.label}</span>
                {tab.badge && (
                  <span className="absolute top-1.5 left-1/2 ml-2 min-w-5 rounded-full bg-destructive px-1.5 text-center text-[11px] leading-5 font-semibold text-white">
                    <span className="sr-only">Unread: </span>
                    {tab.badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
