import type { NavbarConfig } from "./types";

export const DEFAULT_NAVBAR_CONFIG: NavbarConfig = {
    categories: [
        {
            id: "overview",
            title: "Overview",
            icon: "LayoutDashboard",
            hidden: false,
            items: [
                {
                    id: "dashboard",
                    title: "Dashboard",
                    icon: "LayoutDashboard",
                    url: "/dashboard",
                    target: "",
                    hidden: false,
                },
            ],
        },
        {
            id: "administration",
            title: "Administration",
            icon: "Shield",
            hidden: false,
            items: [
                {
                    id: "navbar-settings",
                    title: "Navbar Settings",
                    icon: "Settings",
                    url: "/settings",
                    target: "",
                    hidden: false,
                },
            ],
        },
    ],
};

export function cloneNavbarConfig(config: NavbarConfig): NavbarConfig {
    return {
        categories: config.categories.map((cat) => ({
            ...cat,
            items: cat.items.map((item) => ({ ...item })),
        })),
    };
}
