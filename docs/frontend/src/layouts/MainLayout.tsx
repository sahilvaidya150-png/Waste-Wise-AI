import { lazy, Suspense, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  CircleUserRound,
  Database,
  Gauge,
  Home,
  Leaf,
  Lightbulb,
  LogOut,
  Menu,
  Package,
  Recycle,
  Search,
  Settings,
  TrendingUp,
  X,
} from "lucide-react";
import Dashboard from "../pages/Dashboard";
import Datasets from "../pages/Datasets";
import DemandForecast from "../pages/DemandForecast";
import ExpiryRisk from "../pages/ExpiryRisk";
import Inventory from "../pages/Inventory";
import Products from "../pages/Products";
import WorkspacePage from "../pages/WorkspacePage";
import { useAuth } from "../contexts/AuthContext";

const AuthFlow = lazy(() => import("../pages/AuthFlow"));
const ModelMetrics = lazy(() => import("../pages/ModelMetrics"));
const Recommendations = lazy(() => import("../pages/Recommendations"));
const SalesHistory = lazy(() => import("../pages/SalesHistory"));
const SettingsPage = lazy(() => import("../pages/Settings"));
const WasteReports = lazy(() => import("../pages/WasteReports"));
const EDAAnalytics = lazy(() => import("../pages/EDAAnalytics"));

const navigation = [
  { label: "Dashboard", icon: Home },
  { label: "Products", icon: Package },
  { label: "Inventory", icon: Boxes },
  { label: "Sales History", icon: TrendingUp },
  { label: "Demand Forecast", icon: BarChart3 },
  { label: "Expiry Risk", icon: AlertTriangle },
  { label: "Recommendations", icon: Lightbulb },
  { label: "Waste Reports", icon: Recycle },
  { label: "EDA & Analytics", icon: BarChart3 },
  { label: "Datasets", icon: Database },
  { label: "Model Metrics", icon: Gauge },
];

export default function MainLayout() {
  const { status, user, error: authError, logout } = useAuth();
  const [activePage, setActivePage] = useState("Dashboard");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [openPopover, setOpenPopover] = useState<"notifications" | "profile" | null>(null);

  const matchingPages = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return navigation.filter((item) => item.label.toLowerCase().includes(query));
  }, [search]);

  const navigate = (page: string) => {
    setActivePage(page === "Home" ? "Dashboard" : page);
    setSearch("");
    setSearchOpen(false);
    setSidebarOpen(false);
    setOpenPopover(null);
  };

  async function handleLogout() {
    setLogoutError(null);
    try {
      await logout();
    } catch (requestError) {
      setLogoutError(
        requestError instanceof Error
          ? requestError.message
          : "The session could not be revoked. Please retry.",
      );
    }
  }

  if (status === "loading") {
    return <main className="auth-loading" role="status">Checking your secure session…</main>;
  }

  if (status === "unauthenticated") {
    return (
      <Suspense fallback={<main className="auth-loading" role="status">Loading sign-in…</main>}>
        <AuthFlow />
      </Suspense>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          aria-label="Toggle navigation"
          className="mobile-menu icon-button"
          onClick={() => setSidebarOpen((open) => !open)}
        >
          {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <button className="brand" onClick={() => navigate("Dashboard")} aria-label="WasteWise AI home">
          <span className="brand-mark"><Leaf size={24} strokeWidth={1.8} /></span>
          <span className="brand-copy">
            <span className="brand-name">WasteWise<span>-AI</span></span>
            <span className="brand-tagline">Less Food Waste <i /> A Greener Tomorrow</span>
          </span>
        </button>

        <div className="search-wrap">
          <Search size={17} className="search-icon" />
          <input
            aria-label="Search workspace pages"
            placeholder="Search workspace pages..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && matchingPages.length) navigate(matchingPages[0].label);
              if (event.key === "Escape") setSearchOpen(false);
            }}
          />
          {search && (
            <button className="search-clear" aria-label="Clear search" onClick={() => setSearch("")}>
              <X size={15} />
            </button>
          )}
          {searchOpen && search.trim() && (
            <div className="search-results">
              <p className="popover-label">Pages</p>
              {matchingPages.length ? matchingPages.map(({ label, icon: Icon }) => (
                <button key={label} onClick={() => navigate(label)}>
                  <Icon size={16} /><span>{label}</span><ArrowRight size={14} />
                </button>
              )) : <p className="empty-search">No matching pages found.</p>}
            </div>
          )}
        </div>

        <div className="topbar-actions">
          <div className="popover-anchor">
            <button
              aria-label="Notifications"
              aria-expanded={openPopover === "notifications"}
              className={`icon-button notification-button${openPopover === "notifications" ? " is-open" : ""}`}
              onClick={() => setOpenPopover((current) => current === "notifications" ? null : "notifications")}
            >
              <Bell size={19} />
            </button>
            {openPopover === "notifications" && (
              <div className="popover notification-popover">
                <p className="popover-title">Notifications</p>
                <p className="notification-empty">No new notifications.</p>
                <button className="popover-link" onClick={() => navigate("Recommendations")}>
                  Review expiry recommendations <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
          <div className="popover-anchor">
            <button
              aria-expanded={openPopover === "profile"}
              className="profile-button"
              onClick={() => setOpenPopover((current) => current === "profile" ? null : "profile")}
            >
              <span className="avatar"><CircleUserRound size={19} /></span>
              <span className="profile-copy">
                <b>{user?.username ?? "Store team"}</b>
                <small>Workspace account</small>
              </span>
              <ChevronDown size={15} className="profile-chevron" />
            </button>
            {openPopover === "profile" && (
              <div className="popover profile-popover">
                <p className="popover-label">Account</p>
                <button onClick={() => navigate("Settings")}><Settings size={15} />Settings</button>
                <button onClick={() => void handleLogout()}><LogOut size={15} />Sign out</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <aside className={`sidebar${sidebarOpen ? " sidebar-open" : ""}`}>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              className={`nav-item${activePage === label ? " active" : ""}`}
              key={label}
              onClick={() => navigate(label)}
              aria-current={activePage === label ? "page" : undefined}
            >
              <Icon size={17} strokeWidth={1.9} />
              <span>{label}</span>
            </button>
          ))}
          <div className="nav-divider" />
          <button className={`nav-item${activePage === "Settings" ? " active" : ""}`} onClick={() => navigate("Settings")}>
            <Settings size={17} strokeWidth={1.9} /><span>Settings</span>
          </button>
          <button className="nav-item" onClick={() => void handleLogout()}>
            <LogOut size={17} strokeWidth={1.9} /><span>Sign out</span>
          </button>
        </nav>

        <div className="sidebar-promo">
          <div className="promo-art" aria-hidden="true">
            <span className="promo-leaf leaf-one" /><span className="promo-leaf leaf-two" />
            <span className="promo-globe"><Leaf size={34} /></span>
            <span className="promo-leaf leaf-three" />
          </div>
          <strong>Good Food<br />Should Not Go to Waste</strong>
          <p>AI-powered solutions for<br />sustainable food management.</p>
          <span className="promo-bottom-leaf" />
        </div>
      </aside>

      <main
        className="main-content"
        onClick={(event) => {
          if (!(event.target as HTMLElement).closest(".search-wrap")) setSearchOpen(false);
          if (!(event.target as HTMLElement).closest(".topbar-actions")) setOpenPopover(null);
        }}
      >
        {(authError || logoutError) && <div className="inline-alert auth-session-alert" role="alert"><span>{logoutError ?? authError}</span></div>}
        <Suspense fallback={<p className="data-state" role="status">Loading workspace…</p>}>
          {activePage === "Dashboard" ? (
            <Dashboard onNavigate={navigate} />
          ) : activePage === "Products" ? (
            <Products />
          ) : activePage === "Inventory" ? (
            <Inventory />
          ) : activePage === "Datasets" ? (
            <Datasets />
          ) : activePage === "Sales History" ? (
            <SalesHistory />
          ) : activePage === "Demand Forecast" ? (
            <DemandForecast onNavigate={navigate} />
          ) : activePage === "Expiry Risk" ? (
            <ExpiryRisk onNavigate={navigate} />
          ) : activePage === "Recommendations" ? (
            <Recommendations />
          ) : activePage === "Waste Reports" ? (
            <WasteReports />
          ) : activePage === "EDA & Analytics" ? (
            <EDAAnalytics onNavigate={navigate} />
          ) : activePage === "Model Metrics" ? (
            <ModelMetrics />
          ) : activePage === "Settings" ? (
            <SettingsPage />
          ) : (
            <WorkspacePage title={activePage} onNavigate={navigate} />
          )}
        </Suspense>
      </main>
    </div>
  );
}
