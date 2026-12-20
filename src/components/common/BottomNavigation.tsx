import { Compass, House, Sparkles, UserRound } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

interface BottomNavigationProps {
  currentLanguage: "th" | "en";
}

const BottomNavigation = ({ currentLanguage }: BottomNavigationProps) => {
  const location = useLocation();

  // Helper function to determine if a tab is active
  const isTabActive = (tabPath: string) => {
    if (tabPath === "/") {
      return location.pathname === "/";
    }
    if (tabPath === "/discover") {
      return (
        location.pathname === "/discover" ||
        location.pathname.startsWith("/category") ||
        location.pathname.startsWith("/explore") ||
        location.pathname.startsWith("/search") ||
        location.pathname.startsWith("/map")
      );
    }
    return location.pathname.startsWith(tabPath);
  };

  // Base navigation tabs - minimal set
  const baseTabs = [
    {
      id: "home",
      path: "/",
      label: { th: "หน้าหลัก", en: "Home" },
      icon: House,
    },
    {
      id: "discover",
      path: "/discover",
      label: { th: "สำรวจ", en: "Discover" },
      icon: Compass,
    },
    {
      id: "trip-planner",
      path: "/trip-planner",
      label: { th: "AI วางแผนเที่ยว", en: "AI Trip Planner" },
      icon: Sparkles,
    },
    {
      id: "profile",
      path: "/profile",
      label: { th: "โปรไฟล์", en: "Profile" },
      icon: UserRound,
    },
  ];

  const tabs = baseTabs;
  if (location.pathname === "/" || location.pathname === "/discover") {
    return (
      <nav
        aria-label={
          currentLanguage === "th" ? "เมนูด้านล่าง" : "Bottom navigation"
        }
        className="fixed bottom-0 inset-x-0 z-50 border-t bg-background safe-area-bottom lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {tabs.map(({ id, path, label, icon: Icon }) => (
            <Link
              key={id}
              to={path}
              aria-current={isTabActive(path) ? "page" : undefined}
              className="travel-tab flex min-h-[72px] flex-col items-center justify-center gap-1 text-center text-[13px] leading-tight text-muted-foreground"
            >
              <Icon size={22} aria-hidden />
              {label[currentLanguage]}
            </Link>
          ))}
        </div>
      </nav>
    );
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 glass-effect border-t border-white/20 safe-area-bottom">
      <div className="container mx-auto px-4">
        <div className="mx-auto grid w-full max-w-md grid-cols-4 items-stretch gap-1 py-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = isTabActive(tab.path);

            return (
              <Link
                key={tab.id}
                to={tab.path}
                className={`
                  flex min-w-0 w-full flex-col items-center justify-center space-y-1 rounded-xl px-2 py-3 transition-all duration-300 relative overflow-hidden interactive-scale
                  ${
                    isActive
                      ? "text-primary bg-primary/20 shadow-lg"
                      : "text-muted-foreground hover:text-primary hover:bg-accent/30"
                  }
                  ${tab.id === "admin" ? "text-orange-600" : ""}
                `}
              >
                <div
                  className={`nav-icon transition-all duration-300 ${isActive ? "scale-110 animate-bounce" : ""}`}
                >
                  <Icon
                    className={`w-6 h-6 ${isActive ? "drop-shadow-md" : ""} ${tab.id === "admin" ? "text-orange-600" : ""}`}
                  />
                </div>
                <span
                  className={`text-[11px] sm:text-xs text-center leading-tight font-medium transition-all duration-300 ${isActive ? "font-semibold" : ""} ${tab.id === "admin" ? "text-orange-600" : ""}`}
                >
                  {tab.label[currentLanguage]}
                </span>

                {/* Enhanced active indicator */}
                {isActive && (
                  <div className="absolute -top-1 left-1/2 transform -translate-x-1/2">
                    <div
                      className={`w-2 h-2 rounded-full animate-pulse shadow-lg ${tab.id === "admin" ? "bg-orange-600" : "bg-primary"}`}
                    />
                  </div>
                )}

                {/* Admin badge */}
                {tab.id === "admin" && (
                  <div className="absolute -top-1 -right-1">
                    <div className="w-3 h-3 bg-orange-600 rounded-full border border-background" />
                  </div>
                )}

                {/* Ripple effect background */}
                <div className="absolute inset-0 rounded-xl opacity-0 hover:opacity-100 transition-opacity duration-300">
                  <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent rounded-xl" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
};

export default BottomNavigation;
