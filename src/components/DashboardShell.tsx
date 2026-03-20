import { Lightbulb, LogOut, LayoutDashboard, PlusCircle, Bell, User, Sun, Moon } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useTheme } from "@/lib/ThemeContext";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabaseClient";
import type { DbNotification, DbProfile } from "@/lib/types";
import { ReactNode, useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/new-idea", label: "New Idea", icon: PlusCircle },
];

const DashboardShell = ({ children }: { children: ReactNode }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<DbNotification[]>([]);
  const [profileHandle, setProfileHandle] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let isMounted = true;

    const load = async () => {
      const lastLoginAt = localStorage.getItem("lastLoginAt");
      let query = supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20);

      if (lastLoginAt) {
        query = query.gt("created_at", lastLoginAt);
      }

      const { data } = await query;
      if (isMounted && data) {
        setNotifications(data as DbNotification[]);
      }
    };

    load();

    const channel = supabase
      .channel(`notifications:user:${user.id}`)
      .on(
        "postgres_changes",
        {
          schema: "public",
          table: "notifications",
          event: "INSERT",
          filter: `user_id=eq.${user.id}`,
        },
        payload => {
          setNotifications(prev => [payload.new as DbNotification, ...prev]);
        },
      )
      .subscribe();

    return () => {
      isMounted = false;
      channel.unsubscribe();
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setProfileHandle(null);
      return;
    }

    let isMounted = true;

    const loadProfile = async () => {
      const { data, error } = await supabase
        .from("ideamatcherdatabase")
        .select("handle")
        .eq("auth_user_id", user.id)
        .limit(1)
        .maybeSingle();
      if (!isMounted || error) return;
      const p = data as Pick<DbProfile, "handle"> | null;
      setProfileHandle(p?.handle ?? null);
    };

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAsRead = async (id: number) => {
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, read: true } : n)),
    );
    await supabase.from("notifications").update({ read: true }).eq("id", id);
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-card">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between h-14">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md gradient-accent flex items-center justify-center">
                <Lightbulb className="w-3.5 h-3.5 text-accent-foreground" />
              </div>
              <span className="font-bold text-foreground">IdeaMatch</span>
            </Link>
            <div className="flex items-center gap-1">
              {navItems.map(item => (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${location.pathname === item.href
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                    }`}
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="relative inline-flex items-center justify-center rounded-full p-2 hover:bg-muted transition-colors">
                  <Bell className="w-5 h-5 text-muted-foreground" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-coral text-[10px] font-semibold text-accent-foreground flex items-center justify-center">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {notifications.length === 0 && (
                  <DropdownMenuItem className="text-xs text-muted-foreground">
                    You're all caught up.
                  </DropdownMenuItem>
                )}
                {notifications.map(n => (
                  <DropdownMenuItem
                    key={n.id}
                    className={`flex flex-col items-start gap-0.5 ${!n.read ? "bg-muted/60" : ""}`}
                    onClick={() => markAsRead(n.id)}
                  >
                    <span className="text-xs">{n.message}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {user && (
              <button
                type="button"
                onClick={() => navigate("/profile")}
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
              >
                <User className="w-3.5 h-3.5" />
                <span className="truncate max-w-[8rem]">
                  {profileHandle || user.email || "Profile"}
                </span>
              </button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="text-muted-foreground hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => { logout(); navigate("/"); }}>
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </nav>
      <main className="max-w-7xl mx-auto px-6 py-8">{children}</main>
    </div>
  );
};

export default DashboardShell;
