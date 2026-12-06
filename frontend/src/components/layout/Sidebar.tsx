import {
  Activity,
  BarChart3,
  Calculator,
  FileSpreadsheet,
  GitCompare,
  HelpCircle,
  LayoutDashboard,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

export type AppRoute =
  | "dashboard"
  | "pricer"
  | "simulation"
  | "equity-sim"
  | "risk"
  | "compare"
  | "validation"
  | "history"
  | "help";

interface SidebarProps {
  activeRoute: AppRoute;
  onSelectRoute: (route: AppRoute) => void;
}

interface NavItem {
  id: AppRoute;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "pricer", label: "Option Pricer", icon: Calculator },
  { id: "simulation", label: "Simulation Lab", icon: Activity },
  { id: "equity-sim", label: "Equity Simulator", icon: TrendingUp },
  { id: "risk", label: "Greeks & Risk", icon: BarChart3 },
  { id: "compare", label: "Model Comparison", icon: GitCompare },
  { id: "validation", label: "Validation Suite", icon: ShieldCheck },
  { id: "history", label: "Reports & History", icon: FileSpreadsheet },
  { id: "help", label: "Help", icon: HelpCircle },
];

export function Sidebar({ activeRoute, onSelectRoute }: SidebarProps) {
  return (
    <nav
      aria-label="Primary modules"
      className="flex items-center gap-1.5 overflow-x-auto border-b border-[#1A2338] bg-[#090E1A] px-4 py-2 lg:px-5"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeRoute === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectRoute(item.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              isActive
                ? "border-[#7C5CFF]/65 bg-gradient-to-r from-[#6D5BFF]/25 to-[#8B5CF6]/20 text-[#EEF2FF] shadow-sm"
                : "border-transparent bg-transparent text-[#7F8EA8] hover:border-[#1A2338] hover:bg-[#0D1322] hover:text-[#EEF2FF]"
            }`}
          >
            <Icon className={`h-3.5 w-3.5 ${isActive ? "text-[#A78BFA]" : ""}`} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
