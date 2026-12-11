import { create } from "zustand";
import type { Users } from "../types";

export type UserDialogMode = "create" | "edit" | null;

interface UserDialogStore {
  open: boolean;
  mode: UserDialogMode;
  selectedUser: Users | null;
  sessionId: number;
  openCreate: () => void;
  openEdit: (user: Users) => void;
  closeDialog: () => void;
  clearSelection: () => void;
  reset: () => void;
}

export const useUserDialog = create<UserDialogStore>((set) => ({
  open: false,
  mode: null,
  selectedUser: null,
  sessionId: 0,
  openCreate: () =>
    set((state) => ({
      open: true,
      mode: "create",
      selectedUser: null,
      sessionId: state.sessionId + 1,
    })),
  openEdit: (user) =>
    set((state) => ({
      open: true,
      mode: "edit",
      selectedUser: user,
      sessionId: state.sessionId + 1,
    })),
  closeDialog: () => set({ open: false }),
  clearSelection: () =>
    set((state) => (state.open ? state : { mode: null, selectedUser: null })),
  reset: () => set({ open: false, mode: null, selectedUser: null }),
}));
