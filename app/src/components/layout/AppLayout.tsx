import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import {
  Bell,
  BookOpenText,
  Coins,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  User as UserIcon,
  Wallet,
  X,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "لوحة التحكم", icon: LayoutDashboard },
  { to: "/recite", label: "التسميع الآلي", icon: Mic },
  { to: "/teachers", label: "المعلمون", icon: GraduationCap },
  { to: "/wallet", label: "المحفظة", icon: Wallet },
];

function NotificationsBell() {
  const { data: unread } = trpc.notifications.unreadCount.useQuery(undefined, {
    refetchInterval: 30_000,
  });
  const { data: list } = trpc.notifications.list.useQuery({ limit: 12 });
  const utils = trpc.useUtils();
  const markAll = trpc.notifications.markAllRead.useMutation({
    onSuccess: () => utils.notifications.invalidate(),
  });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full" aria-label="الإشعارات">
          <Bell className="h-5 w-5" />
          {unread && unread.count > 0 && (
            <span className="absolute -top-0.5 -left-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
              {unread.count > 9 ? "9+" : unread.count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="font-bold">الإشعارات</span>
          <button
            onClick={() => markAll.mutate()}
            className="text-xs text-brand-600 hover:underline dark:text-brand-300"
          >
            تعليم الكل كمقروء
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {!list?.length && (
            <p className="p-6 text-center text-sm text-muted-foreground">لا إشعارات بعد</p>
          )}
          {list?.map((n) => (
            <div
              key={n.id}
              className={cn(
                "border-b px-4 py-3 last:border-0",
                !n.isRead && "bg-brand-50/60 dark:bg-brand-900/20",
              )}
            >
              <p className="text-sm font-bold">{n.title}</p>
              {n.body && <p className="mt-0.5 text-xs text-muted-foreground">{n.body}</p>}
              <p className="mt-1 text-[10px] text-muted-foreground">
                {new Date(n.createdAt).toLocaleString("ar")}
              </p>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, wallet, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const free = Number(wallet?.freeBalance ?? 0);
  const paid = Number(wallet?.paidBalance ?? 0);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <Logo />
          <nav className="mr-6 hidden items-center gap-1 md:flex">
            {(user ? NAV : []).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-bold transition-colors",
                    isActive
                      ? "bg-brand-100 text-brand-800 dark:bg-brand-800/40 dark:text-brand-100"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )
                }
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mr-auto flex items-center gap-2">
            {user && (
              <Link to="/wallet">
                <Badge
                  variant="secondary"
                  className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold sm:flex"
                >
                  <Coins className="h-3.5 w-3.5 text-olive-600 dark:text-olive-300" />
                  <span className="text-olive-700 dark:text-olive-200">{free.toFixed(0)} مجاني</span>
                  <span className="text-muted-foreground">+</span>
                  <span className="text-brand-700 dark:text-brand-200">{paid.toFixed(0)}$</span>
                </Badge>
              </Link>
            )}
            {user && <NotificationsBell />}
            <ThemeToggle />
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="rounded-full focus:outline-none focus:ring-2 focus:ring-ring">
                    <Avatar className="h-9 w-9 border-2 border-brand-200 dark:border-brand-700">
                      <AvatarImage src={user.avatarUrl ?? undefined} />
                      <AvatarFallback className="bg-brand-600 text-white">
                        {(user.fullName ?? user.email).slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <p className="font-bold">{user.fullName ?? "مستخدم"}</p>
                    <p className="text-xs font-normal text-muted-foreground">{user.email}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate("/dashboard")}>
                    <LayoutDashboard className="ml-2 h-4 w-4" /> لوحة التحكم
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate("/wallet")}>
                    <Wallet className="ml-2 h-4 w-4" /> المحفظة
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-red-600 focus:text-red-600"
                    onClick={async () => {
                      await logout();
                      navigate("/");
                    }}
                  >
                    <LogOut className="ml-2 h-4 w-4" /> تسجيل الخروج
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="hidden items-center gap-2 md:flex">
                <Button variant="ghost" onClick={() => navigate("/login")}>
                  دخول
                </Button>
                <Button onClick={() => navigate("/register")}>ابدأ مجاناً</Button>
              </div>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full md:hidden"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label="القائمة"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t bg-card px-4 py-3 md:hidden">
            {(user ? NAV : []).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-muted-foreground hover:bg-muted"
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            ))}
            {!user && (
              <div className="mt-2 flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => navigate("/login")}>
                  دخول
                </Button>
                <Button className="flex-1" onClick={() => navigate("/register")}>
                  ابدأ مجاناً
                </Button>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t bg-card py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 text-center">
          <Logo size="sm" />
          <p className="max-w-md text-sm text-muted-foreground">
            منصة هجينة لتصحيح تلاوة القرآن الكريم — ذكاء اصطناعي فوري ومعلمون مجازون من اليمن وسوريا وفلسطين.
          </p>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <BookOpenText className="h-3.5 w-3.5" />
            <span>تِبيان © {new Date().getFullYear()} — صُنع بحب لخدمة كتاب الله</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function UserAvatarFallback() {
  return <UserIcon className="h-4 w-4" />;
}
