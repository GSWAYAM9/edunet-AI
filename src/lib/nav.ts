import {
  Home, UserRound, SquarePen, Sparkles, Briefcase, FilePlus2, ClipboardList, Users, MessageSquare, Bell, Store, CalendarDays,
  School, GraduationCap, BookOpen, Building2, Package, Tag, Gift, ClipboardCheck, FileText, Megaphone, Trophy, Plane,
  Handshake, Globe, type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; ai?: boolean; badge?: "notifications" };

const common = {
  home: { href: "/dashboard", label: "Home", icon: Home },
  connections: { href: "/dashboard/connections", label: "Connections", icon: Users, ai: true },
  messaging: { href: "/dashboard/network?tab=messages", label: "Messaging", icon: MessageSquare },
  notifications: { href: "/dashboard/notifications", label: "Notifications", icon: Bell, badge: "notifications" as const },
  post: { href: "/dashboard/network", label: "Start a Post", icon: SquarePen },
  assistant: { href: "/dashboard/assistant", label: "AI Assistant", icon: Sparkles, ai: true },
};

const principal: NavItem[] = [
  common.home,
  { href: "/dashboard/profile", label: "Profile", icon: UserRound },
  common.post,
  { href: "/dashboard/jobs/matches", label: "Jobs That Match You", icon: Briefcase, ai: true },
  { href: "/dashboard/jobs/post", label: "Post a Job", icon: FilePlus2 },
  { href: "/dashboard/jobs?tab=posted", label: "Manage Job Posts", icon: ClipboardList },
  common.connections,
  common.messaging,
  common.notifications,
  { href: "/dashboard/vendors", label: "Vendors", icon: Store },
  { href: "/dashboard/events", label: "Events", icon: CalendarDays },
  { href: "/dashboard/erp", label: "My School", icon: School },
];

const teacher: NavItem[] = [
  common.home,
  { href: "/dashboard/profile", label: "Profile", icon: UserRound },
  common.post,
  { href: "/dashboard/jobs/matches", label: "Jobs That Match You", icon: Briefcase, ai: true },
  { href: "/dashboard/jobs?tab=applied", label: "My Applications", icon: ClipboardList },
  common.connections,
  common.messaging,
  { href: "/dashboard/training", label: "Training", icon: GraduationCap },
  { href: "/dashboard/ai-teacher", label: "MyTuty", icon: BookOpen, ai: true },
  common.notifications,
];

const vendor: NavItem[] = [
  common.home,
  { href: "/dashboard/profile", label: "Company Profile", icon: Building2 },
  { href: "/dashboard/vendors?tab=mine", label: "Products & Services", icon: Package },
  { href: "/dashboard/vendor/offers", label: "Offers", icon: Tag },
  { href: "/dashboard/vendor/free", label: "Free Items", icon: Gift },
  { href: "/dashboard/requirements", label: "School Requirements", icon: ClipboardCheck, ai: true },
  { href: "/dashboard/requirements?tab=quotes", label: "Submit Quotation", icon: FileText },
  common.connections,
  common.messaging,
  common.notifications,
  { href: "/dashboard/vendor/marketing", label: "Reach Schools", icon: Megaphone, ai: true },
];

/** Everything else, shown under "More". */
const more: Record<string, NavItem[]> = {
  principal: [
    common.assistant,
    { href: "/dashboard/requirements", label: "School Requirements", icon: ClipboardCheck },
    { href: "/dashboard/jobs?tab=worldwide", label: "Worldwide Jobs", icon: Globe },
    { href: "/dashboard/exams", label: "Competitive Exams", icon: Trophy },
    { href: "/dashboard/tours", label: "Educational Tours", icon: Plane },
    { href: "/dashboard/abroad", label: "Abroad Studies", icon: GraduationCap },
    { href: "/dashboard/partnerships", label: "School Partnerships", icon: Handshake },
  ],
  teacher: [
    common.assistant,
    { href: "/dashboard/jobs?tab=worldwide", label: "Worldwide Jobs", icon: Globe },
    { href: "/dashboard/events", label: "Events", icon: CalendarDays },
    { href: "/dashboard/exams", label: "Competitive Exams", icon: Trophy },
    { href: "/dashboard/abroad", label: "Abroad Studies", icon: GraduationCap },
  ],
  vendor: [
    common.assistant,
    { href: "/dashboard/events", label: "Events", icon: CalendarDays },
    { href: "/dashboard/vendors", label: "Marketplace", icon: Store },
  ],
};

/** The LinkedIn-style top bar: a few primary destinations per role (everything else is in the grid menu). */
const top: Record<string, NavItem[]> = {
  principal: [
    common.home,
    { href: "/dashboard/connections", label: "My Network", icon: Users, ai: true },
    { href: "/dashboard/jobs", label: "Jobs", icon: Briefcase },
    common.messaging,
    common.notifications,
    { href: "/dashboard/erp", label: "My School", icon: School },
  ],
  teacher: [
    common.home,
    { href: "/dashboard/connections", label: "My Network", icon: Users, ai: true },
    { href: "/dashboard/jobs/matches", label: "Jobs", icon: Briefcase, ai: true },
    common.messaging,
    common.notifications,
    { href: "/dashboard/ai-teacher", label: "MyTuty", icon: BookOpen, ai: true },
  ],
  vendor: [
    common.home,
    { href: "/dashboard/connections", label: "My Network", icon: Users, ai: true },
    { href: "/dashboard/requirements", label: "Requirements", icon: ClipboardCheck, ai: true },
    common.messaging,
    common.notifications,
    { href: "/dashboard/vendor/marketing", label: "Reach Schools", icon: Megaphone, ai: true },
  ],
};

export function topNavFor(role: string | null | undefined) {
  const { main, more, kind } = navFor(role);
  const primary = top[kind];
  const taken = new Set(primary.map((i) => i.href));
  // Grid menu: every other destination of this role, without duplicates.
  const rest = [...main, ...more].filter((i, idx, all) => !taken.has(i.href) && i.href !== "/dashboard/profile" && all.findIndex((x) => x.href === i.href) === idx);
  return { primary, rest, kind, all: [...main, ...more] };
}

export function navFor(role: string | null | undefined) {
  const r = role === "teacher" ? "teacher" : role === "vendor" ? "vendor" : "principal";
  return { main: r === "teacher" ? teacher : r === "vendor" ? vendor : principal, more: more[r], kind: r };
}
