import { create } from "zustand";
import type { Devices } from "../types";

export type DeviceDialogMode = "create" | "edit" | "vnc" | null;

interface DeviceDialogStore {
  open: boolean;
  mode: DeviceDialogMode;
  selectedDevice: Devices | null;
  sessionId: number;
  openCreate: () => void;
  openEdit: (device: Devices) => void;
  openVnc: (device: Devices) => void;
  closeEdit: () => void;
  clearSelection: () => void;
  reset: () => void;
}

export const useDeviceDialog = create<DeviceDialogStore>((set) => ({
  open: false,
  mode: null,
  selectedDevice: null,
  sessionId: 0,
  openCreate: () =>
    set((state) => ({
      open: true,
      mode: "create",
      selectedDevice: null,
      sessionId: state.sessionId + 1,
    })),
  openEdit: (device) =>
    set((state) => ({
      open: true,
      mode: "edit",
      selectedDevice: device,
      sessionId: state.sessionId + 1,
    })),
  openVnc: (device) =>
    set((state) => ({
      open: true,
      mode: "vnc",
      selectedDevice: device,
      sessionId: state.sessionId + 1,
    })),
  closeEdit: () => set({ open: false }),
  clearSelection: () =>
    set((state) =>
      state.open ? state : { mode: null, selectedDevice: null }
    ),
  reset: () => set({ open: false, mode: null, selectedDevice: null }),
}));
