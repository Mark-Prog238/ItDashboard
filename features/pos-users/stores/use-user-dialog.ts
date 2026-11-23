import { create } from "zustand";
import type { Users } from "../types";

export type UserDialogMode = "create" | "edit" | null;

interface UserDialogStore {
  mode: UserDialogMode;
  selectedUser: Users | null;
  openCreate: () => void;
  openEdit: (user: Users) => void;
  closeDialog: () => void;
}

export const useUserDialog = create<UserDialogStore>((set) => ({
  mode: null,
  selectedUser: null,
  openCreate: () => set({ mode: "create", selectedUser: null }),
  openEdit: (user) => set({ mode: "edit", selectedUser: user }),
  closeDialog: () => set({ mode: null, selectedUser: null }),
}));
