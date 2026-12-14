import {
  Building2,
  CalendarDays,
  CreditCard,
  Globe,
  House,
  Package,
  UsersRound,
} from "lucide-react";

export const data = {
  navMain: [
    {
      title: "Dashboard",
      url: "#",
      icon: House,
      isActive: true,
      items: [
        {
          title: "Overview",
          url: "/dashboard",
          circleColor: "bg-primary",
        },
        {
          title: "Analytics",
          url: "/analytics",
          circleColor: "bg-cyan-500",
        },
      ],
    },
    {
      label: "Operations",
    },
    {
      title: "Bookings & Calendar",
      url: "#",
      icon: CalendarDays,
      items: [
        {
          title: "Bookings",
          url: "/booking",
          circleColor: "bg-emerald-500",
        },
        {
          title: "Calendar",
          url: "/calendar",
          circleColor: "bg-blue-500",
        },
      ],
    },
    {
      title: "Counter POS",
      url: "/portal/pos",
      icon: CreditCard,
    },
    {
      title: "Staff & Commissions",
      url: "/portal/staff",
      icon: UsersRound,
    },
    {
      title: "Inventory",
      url: "/portal/inventory",
      icon: Package,
    },
    {
      label: "Platform",
    },
    {
      title: "Zylax HQ",
      url: "/hq",
      icon: Building2,
    },
    {
      title: "Public Site",
      url: "#",
      icon: Globe,
      items: [
        {
          title: "Marketplace Home",
          url: "/",
          circleColor: "bg-primary",
        },
        {
          title: "Explore Venues",
          url: "/explore",
          circleColor: "bg-emerald-500",
        },
        {
          title: "SaaS Pricing",
          url: "/pricing",
          circleColor: "bg-amber-500",
        },
      ],
    },
  ],
};
