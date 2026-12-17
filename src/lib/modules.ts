import {
  Users, Briefcase, Store, LayoutDashboard, Brain, Trophy, Plane,
  Award, GraduationCap, Handshake, CalendarDays, Sparkles, type LucideIcon,
} from "lucide-react";

export type ModuleDef = {
  slug: string;
  name: string;
  short: string;
  icon: LucideIcon;
  description: string;
  features: string[];
  accent: string; // tailwind bg class for icon tile
};

export const MODULES: ModuleDef[] = [
  { slug: "assistant", name: "AI Assistant", short: "AI Assistant", icon: Sparkles, accent: "bg-gold-400",
    description: "Type or speak any requirement — the assistant matches it with members, schools, vendors and programmes.",
    features: ["Voice & text requests", "Live matching across the network", "Reports & comparisons"] },
  { slug: "network", name: "Principals Network", short: "Network", icon: Users, accent: "bg-sky-500",
    description: "Connect, follow, message and share educational experiences with school leaders worldwide.",
    features: ["Connect & follow", "Direct messages", "Experience feed"] },
  { slug: "jobs", name: "Global Job Portal", short: "Jobs", icon: Briefcase, accent: "bg-indigo-500",
    description: "Principal, vice-principal, teacher and administrative vacancies across the world.",
    features: ["Post vacancies", "One-click apply", "Accommodation filter"] },
  { slug: "vendors", name: "Vendor Marketplace", short: "Vendors", icon: Store, accent: "bg-emerald-500",
    description: "Educational products, software and services with instant quotation requests.",
    features: ["Verified vendors", "Request quotations", "List your products"] },
  { slug: "erp", name: "School ERP", short: "School ERP", icon: LayoutDashboard, accent: "bg-violet-500",
    description: "Admissions, fees, attendance, HR, transportation and academics in one place.",
    features: ["Admissions & fees", "Daily attendance", "Staff & transport"] },
  { slug: "ai-teacher", name: "AI Teacher", short: "AI Teacher", icon: Brain, accent: "bg-rose-500",
    description: "NCERT, international curricula, NEET and IIT-JEE — an expert tutor for every student.",
    features: ["NCERT & IB/IGCSE", "NEET & JEE prep", "Practice questions"] },
  { slug: "exams", name: "Competitive Exams", short: "Exams", icon: Trophy, accent: "bg-amber-500",
    description: "Space science, AI, mathematics, science, Olympiads and scholarships.",
    features: ["Filter by grade", "Register students", "Scholarships"] },
  { slug: "tours", name: "Educational Tours", short: "Tours", icon: Plane, accent: "bg-cyan-500",
    description: "NASA, ISRO, Europe and international student exchange programmes.",
    features: ["NASA & ISRO tours", "Group enquiries", "Student exchange"] },
  { slug: "training", name: "Teacher Development", short: "Training", icon: Award, accent: "bg-orange-500",
    description: "Training, certification and professional development for leaders and teachers.",
    features: ["Certified courses", "Leadership tracks", "Enrol your staff"] },
  { slug: "abroad", name: "Abroad Studies", short: "Abroad", icon: GraduationCap, accent: "bg-teal-500",
    description: "International university admissions guidance for your students.",
    features: ["Top universities", "Admission counselling", "Intakes & fees"] },
  { slug: "partnerships", name: "School Partnerships", short: "Partnerships", icon: Handshake, accent: "bg-fuchsia-500",
    description: "Global collaborations, cultural exchange and sister-school programmes.",
    features: ["Sister schools", "Exchange programmes", "Post opportunities"] },
  { slug: "events", name: "Education Events", short: "Events", icon: CalendarDays, accent: "bg-blue-600",
    description: "Conferences, webinars and workshops for the education community.",
    features: ["Upcoming events", "RSVP", "Host your own"] },
];

export const ROLES = [
  { value: "principal", label: "Principal / School Leader", hint: "Principals, vice-principals, heads of school" },
  { value: "school", label: "School / Institution", hint: "Register your school or school group" },
  { value: "teacher", label: "Teacher / Educator", hint: "Teachers and academic staff" },
  { value: "vendor", label: "Vendor / Service Provider", hint: "Education products & services" },
] as const;

export const BOARDS = ["CBSE", "ICSE / ISC", "State Board", "IB", "British (IGCSE / A-Level)", "American", "Other"];
export const VENDOR_CATEGORIES = [
  "School ERP", "Smart Classroom", "Lab Equipment", "STEM & Robotics", "Furniture", "Uniforms",
  "Transport", "Library", "Security", "Learning Platform", "Cafeteria", "Infrastructure", "Other",
];
