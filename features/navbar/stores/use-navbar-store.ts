import { create } from "zustand";
import { cloneNavbarConfig, DEFAULT_NAVBAR_CONFIG } from "../default-nav";
import type { NavbarConfig } from "../types";

interface NavbarStore {
    config: NavbarConfig;
    hydrated: boolean;
    hydrate: (config: NavbarConfig) => void;
    setConfig: (config: NavbarConfig) => void;
    reset: () => void;
    clear: () => void;
}

export const useNavbarStore = create<NavbarStore>((set) => ({
    config: cloneNavbarConfig(DEFAULT_NAVBAR_CONFIG),
    hydrated: false,
    hydrate: (config) => set({ config: cloneNavbarConfig(config), hydrated: true }),
    setConfig: (config) => set({ config: cloneNavbarConfig(config), hydrated: true }),
    reset: () => set({ config: cloneNavbarConfig(DEFAULT_NAVBAR_CONFIG), hydrated: true }),
    clear: () => set({ config: cloneNavbarConfig(DEFAULT_NAVBAR_CONFIG), hydrated: false }),
}));
