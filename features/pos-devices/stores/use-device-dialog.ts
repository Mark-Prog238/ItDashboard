import { create } from "zustand";
import type { Devices } from "../types";

export type DeviceDialogMode = "create" | "edit" | "vnc" | null;

interface DeviceDialogStore {
  mode: DeviceDialogMode;
  selectedDevice: Devices | null;
  openCreate: () => void;
  openEdit: (device: Devices) => void;
  openVnc: (device: Devices) => void;
  closeEdit: () => void;
}

export const useDeviceDialog = create<DeviceDialogStore>((set) => ({
  mode: null,
  selectedDevice: null,
  openCreate: () => set({ mode: "create", selectedDevice: null }),
  openEdit: (device) => set({ mode: "edit", selectedDevice: device }),
  openVnc: (device) => set({ mode: "vnc", selectedDevice: device }),
  closeEdit: () => set({ mode: null, selectedDevice: null }),
}));
