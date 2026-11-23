"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
    ArrowDown,
    ArrowUp,
    Boxes,
    Check,
    ChevronDown,
    ExternalLink,
    Eye,
    EyeOff,
    FolderPlus,
    Loader2,
    Pencil,
    Plus,
    RotateCcw,
    Save,
    TerminalIcon,
    Trash2,
    Undo2,
} from "lucide-react";
import { FadeIn } from "@/components/motion/motion-primitives";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/components/ui/toast";
import {
    resetNavbarConfigAction,
    saveNavbarConfigAction,
} from "../actions/navbar-actions";
import { cloneNavbarConfig } from "../default-nav";
import { NavIcon } from "../icon-registry";
import { useNavbarStore } from "../stores/use-navbar-store";
import {
    isSafeNavUrl,
    type NavbarConfig,
    type NavCatalogCategory,
    type NavCatalogItem,
    type NavCategoryConfig,
    type NavItemConfig,
} from "../types";
import { IconPicker } from "./icon-picker";

interface NavbarSettingsEditorProps {
    initialConfig: NavbarConfig;
    isCustomizedInitial: boolean;
    authorizedCatalog?: NavCatalogCategory[];
}

type CategoryModalState =
    | { mode: "create" }
    | { mode: "edit"; categoryId: string }
    | null;

type ItemModalState =
    | { mode: "create"; categoryId: string }
    | { mode: "edit"; categoryId: string; itemId: string }
    | null;

function createId(prefix: string): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function moveInArray<T>(list: T[], fromIndex: number, toIndex: number): T[] {
    if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) {
        return list;
    }
    const copy = [...list];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    return copy;
}

export function NavbarSettingsEditor({
    initialConfig,
    isCustomizedInitial,
    authorizedCatalog = [],
}: NavbarSettingsEditorProps) {
    const router = useRouter();
    const setStoreConfig = useNavbarStore((state) => state.setConfig);

    const [savedSnapshot, setSavedSnapshot] = useState<NavbarConfig>(() =>
        cloneNavbarConfig(initialConfig)
    );
    const [draft, setDraft] = useState<NavbarConfig>(() =>
        cloneNavbarConfig(initialConfig)
    );
    const [isCustomized, setIsCustomized] = useState(isCustomizedInitial);
    const [saving, setSaving] = useState(false);
    const [resetting, setResetting] = useState(false);

    // Modals
    const [catalogDialogOpen, setCatalogDialogOpen] = useState(false);
    const [categoryModal, setCategoryModal] = useState<CategoryModalState>(null);
    const [catTitle, setCatTitle] = useState("");
    const [catIcon, setCatIcon] = useState("Folder");
    const [catError, setCatError] = useState<string | null>(null);

    const [itemModal, setItemModal] = useState<ItemModalState>(null);
    const [itemTitle, setItemTitle] = useState("");
    const [itemUrl, setItemUrl] = useState("");
    const [itemIcon, setItemIcon] = useState("Globe");
    const [itemTarget, setItemTarget] = useState<"" | "_blank">("");
    const [itemTargetTouched, setItemTargetTouched] = useState(false);
    const [itemCategoryId, setItemCategoryId] = useState("");
    const [itemError, setItemError] = useState<string | null>(null);

    const [resetDialogOpen, setResetDialogOpen] = useState(false);
    const [deleteCategoryTarget, setDeleteCategoryTarget] =
        useState<NavCategoryConfig | null>(null);

    const hasUnsavedChanges = useMemo(
        () => JSON.stringify(draft) !== JSON.stringify(savedSnapshot),
        [draft, savedSnapshot]
    );

    const visiblePreviewCategories = useMemo(
        () =>
            draft.categories
                .filter((cat) => !cat.hidden)
                .map((cat) => ({
                    ...cat,
                    items: cat.items.filter((item) => !item.hidden),
                })),
        [draft]
    );

    const draftUrls = useMemo(() => {
        const set = new Set<string>();
        for (const cat of draft.categories) {
            for (const item of cat.items) {
                set.add(item.url.trim().toLowerCase());
            }
        }
        return set;
    }, [draft]);

    // --- Catalog re-add action ---
    const handleAddCatalogItem = (
        catalogCategory: NavCatalogCategory,
        catalogItem: NavCatalogItem
    ) => {
        setDraft((prev) => {
            const existingCat = prev.categories.find(
                (c) =>
                    c.id === catalogCategory.id ||
                    c.title.toLowerCase() === catalogCategory.title.toLowerCase()
            );

            const newItem: NavItemConfig = {
                id: prev.categories.some((c) =>
                    c.items.some((i) => i.id === catalogItem.id)
                )
                    ? createId(catalogItem.id)
                    : catalogItem.id,
                title: catalogItem.title,
                url: catalogItem.url,
                icon: catalogItem.icon,
                target: catalogItem.target,
                hidden: false,
            };

            if (existingCat) {
                return {
                    categories: prev.categories.map((c) =>
                        c.id === existingCat.id
                            ? {
                                  ...c,
                                  hidden: false,
                                  items: [...c.items, newItem],
                              }
                            : c
                    ),
                };
            }

            const newCat: NavCategoryConfig = {
                id: catalogCategory.id,
                title: catalogCategory.title,
                icon: catalogCategory.icon,
                hidden: false,
                items: [newItem],
            };

            return {
                categories: [...prev.categories, newCat],
            };
        });

        toast.add({
            title: "Added to navbar draft",
            description: `${catalogItem.title} was added under ${catalogCategory.title}.`,
            type: "success",
        });
    };

    // --- Category actions ---
    const openCreateCategory = () => {
        setCatTitle("");
        setCatIcon("Folder");
        setCatError(null);
        setCategoryModal({ mode: "create" });
    };

    const openEditCategory = (cat: NavCategoryConfig) => {
        setCatTitle(cat.title);
        setCatIcon(cat.icon);
        setCatError(null);
        setCategoryModal({ mode: "edit", categoryId: cat.id });
    };

    const handleSaveCategoryModal = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedTitle = catTitle.trim();
        if (!trimmedTitle) {
            setCatError("Category name is required.");
            return;
        }
        if (trimmedTitle.length > 60) {
            setCatError("Category name must be 60 characters or fewer.");
            return;
        }

        if (categoryModal?.mode === "create") {
            const newCategory: NavCategoryConfig = {
                id: createId("cat"),
                title: trimmedTitle,
                icon: catIcon,
                hidden: false,
                items: [],
            };
            setDraft((prev) => ({
                categories: [...prev.categories, newCategory],
            }));
        } else if (categoryModal?.mode === "edit") {
            setDraft((prev) => ({
                categories: prev.categories.map((cat) =>
                    cat.id === categoryModal.categoryId
                        ? { ...cat, title: trimmedTitle, icon: catIcon }
                        : cat
                ),
            }));
        }

        setCategoryModal(null);
    };

    const handleMoveCategory = (index: number, delta: -1 | 1) => {
        setDraft((prev) => ({
            categories: moveInArray(prev.categories, index, index + delta),
        }));
    };

    const handleToggleCategoryHidden = (categoryId: string) => {
        setDraft((prev) => ({
            categories: prev.categories.map((cat) =>
                cat.id === categoryId ? { ...cat, hidden: !cat.hidden } : cat
            ),
        }));
    };

    const handleDeleteCategory = (cat: NavCategoryConfig) => {
        if (cat.items.length > 0) {
            setDeleteCategoryTarget(cat);
            return;
        }
        setDraft((prev) => ({
            categories: prev.categories.filter((c) => c.id !== cat.id),
        }));
    };

    const confirmDeleteCategory = () => {
        if (!deleteCategoryTarget) return;
        const targetId = deleteCategoryTarget.id;
        setDraft((prev) => ({
            categories: prev.categories.filter((c) => c.id !== targetId),
        }));
        setDeleteCategoryTarget(null);
    };

    // --- Link item actions ---
    const openCreateItem = (categoryId: string) => {
        setItemTitle("");
        setItemUrl("");
        setItemIcon("Globe");
        setItemTarget("");
        setItemTargetTouched(false);
        setItemCategoryId(categoryId);
        setItemError(null);
        setItemModal({ mode: "create", categoryId });
    };

    const openEditItem = (categoryId: string, item: NavItemConfig) => {
        setItemTitle(item.title);
        setItemUrl(item.url);
        setItemIcon(item.icon);
        setItemTarget(item.target);
        setItemTargetTouched(true);
        setItemCategoryId(categoryId);
        setItemError(null);
        setItemModal({ mode: "edit", categoryId, itemId: item.id });
    };

    const handleItemUrlChange = (nextUrl: string) => {
        setItemUrl(nextUrl);
        if (!itemTargetTouched) {
            const trimmed = nextUrl.trim().toLowerCase();
            if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                setItemTarget("_blank");
            } else if (trimmed.startsWith("/")) {
                setItemTarget("");
            }
        }
    };

    const handleSaveItemModal = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedTitle = itemTitle.trim();
        const trimmedUrl = itemUrl.trim();

        if (!trimmedTitle) {
            setItemError("Link name is required.");
            return;
        }
        if (trimmedTitle.length > 60) {
            setItemError("Link name must be 60 characters or fewer.");
            return;
        }
        if (!trimmedUrl) {
            setItemError("URL is required.");
            return;
        }
        if (!isSafeNavUrl(trimmedUrl)) {
            setItemError(
                "Enter an internal path (e.g. /mobilepos/devices) or a valid http(s):// URL."
            );
            return;
        }

        const destinationCatId =
            itemCategoryId || itemModal?.categoryId || draft.categories[0]?.id;
        if (!destinationCatId) {
            setItemError("Please select a category.");
            return;
        }

        if (itemModal?.mode === "create") {
            const newItem: NavItemConfig = {
                id: createId("item"),
                title: trimmedTitle,
                url: trimmedUrl,
                icon: itemIcon,
                target: itemTarget,
                hidden: false,
            };
            setDraft((prev) => ({
                categories: prev.categories.map((cat) =>
                    cat.id === destinationCatId
                        ? { ...cat, items: [...cat.items, newItem] }
                        : cat
                ),
            }));
        } else if (itemModal?.mode === "edit") {
            const sourceCatId = itemModal.categoryId;
            const existingItem = draft.categories
                .find((c) => c.id === sourceCatId)
                ?.items.find((i) => i.id === itemModal.itemId);

            const updatedItem: NavItemConfig = {
                id: itemModal.itemId,
                title: trimmedTitle,
                url: trimmedUrl,
                icon: itemIcon,
                target: itemTarget,
                hidden: existingItem?.hidden ?? false,
            };

            setDraft((prev) => {
                if (sourceCatId === destinationCatId) {
                    return {
                        categories: prev.categories.map((cat) =>
                            cat.id === sourceCatId
                                ? {
                                      ...cat,
                                      items: cat.items.map((item) =>
                                          item.id === updatedItem.id
                                              ? updatedItem
                                              : item
                                      ),
                                  }
                                : cat
                        ),
                    };
                }

                return {
                    categories: prev.categories.map((cat) => {
                        if (cat.id === sourceCatId) {
                            return {
                                ...cat,
                                items: cat.items.filter(
                                    (item) => item.id !== updatedItem.id
                                ),
                            };
                        }
                        if (cat.id === destinationCatId) {
                            return {
                                ...cat,
                                items: [...cat.items, updatedItem],
                            };
                        }
                        return cat;
                    }),
                };
            });
        }

        setItemModal(null);
    };

    const handleMoveItem = (
        categoryId: string,
        itemIndex: number,
        delta: -1 | 1
    ) => {
        setDraft((prev) => ({
            categories: prev.categories.map((cat) =>
                cat.id === categoryId
                    ? {
                          ...cat,
                          items: moveInArray(
                              cat.items,
                              itemIndex,
                              itemIndex + delta
                          ),
                      }
                    : cat
            ),
        }));
    };

    const handleToggleItemHidden = (categoryId: string, itemId: string) => {
        setDraft((prev) => ({
            categories: prev.categories.map((cat) =>
                cat.id === categoryId
                    ? {
                          ...cat,
                          items: cat.items.map((item) =>
                              item.id === itemId
                                  ? { ...item, hidden: !item.hidden }
                                  : item
                          ),
                      }
                    : cat
            ),
        }));
    };

    const handleDeleteItem = (categoryId: string, itemId: string) => {
        setDraft((prev) => ({
            categories: prev.categories.map((cat) =>
                cat.id === categoryId
                    ? {
                          ...cat,
                          items: cat.items.filter((item) => item.id !== itemId),
                      }
                    : cat
            ),
        }));
    };

    // --- Persistence actions ---
    const handleSaveAll = async () => {
        setSaving(true);
        try {
            const result = await saveNavbarConfigAction(draft);
            if (!result.ok) {
                toast.add({
                    title: "Could not save navbar",
                    description: result.error,
                    type: "error",
                });
                return;
            }

            const cloned = cloneNavbarConfig(result.config);
            setSavedSnapshot(cloned);
            setDraft(cloned);
            setIsCustomized(true);
            setStoreConfig(cloned);
            router.refresh();

            toast.add({
                title: "Navbar saved",
                description: "Your custom sidebar has been updated and synced.",
                type: "success",
            });
        } catch {
            toast.add({
                title: "Could not save navbar",
                description: "Unexpected error while saving settings.",
                type: "error",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleDiscard = () => {
        setDraft(cloneNavbarConfig(savedSnapshot));
    };

    const handleResetToDefault = async () => {
        setResetting(true);
        try {
            const result = await resetNavbarConfigAction();
            if (!result.ok) {
                toast.add({
                    title: "Reset failed",
                    description: result.error,
                    type: "error",
                });
                return;
            }

            const cloned = cloneNavbarConfig(result.config);
            setSavedSnapshot(cloned);
            setDraft(cloned);
            setIsCustomized(false);
            setStoreConfig(cloned);
            setResetDialogOpen(false);
            router.refresh();

            toast.add({
                title: "Navbar reset to default",
                description: "Built-in categories and links have been restored.",
                type: "success",
            });
        } catch {
            toast.add({
                title: "Reset failed",
                description: "Unexpected error while resetting settings.",
                type: "error",
            });
        } finally {
            setResetting(false);
        }
    };

    const selectedCategoryLabel =
        draft.categories.find((c) => c.id === itemCategoryId)?.title ??
        "Select category";

    const opensInNewTab = itemTarget === "_blank";

    return (
        <div className="space-y-6">
            {/* Page header & toolbar */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                        <h1 className="text-2xl font-semibold tracking-tight">
                            Navbar Settings
                        </h1>
                        {hasUnsavedChanges ? (
                            <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                                Unsaved changes
                            </span>
                        ) : isCustomized ? (
                            <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                Custom
                            </span>
                        ) : (
                            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                                Default
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Add custom categories, URLs, icons, or browse authorized
                        catalog routes and optional IT tools.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {authorizedCatalog.length > 0 && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setCatalogDialogOpen(true)}
                        >
                            <Boxes aria-hidden="true" />
                            Browse Catalog &amp; IT Tools
                        </Button>
                    )}

                    <Button
                        type="button"
                        variant="outline"
                        onClick={openCreateCategory}
                    >
                        <FolderPlus aria-hidden="true" />
                        Add Category
                    </Button>

                    {hasUnsavedChanges && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={handleDiscard}
                            disabled={saving}
                        >
                            <Undo2 aria-hidden="true" />
                            Discard
                        </Button>
                    )}

                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setResetDialogOpen(true)}
                        disabled={saving || resetting}
                    >
                        <RotateCcw aria-hidden="true" />
                        Reset to Default
                    </Button>

                    <Button
                        type="button"
                        onClick={handleSaveAll}
                        disabled={!hasUnsavedChanges || saving}
                    >
                        {saving ? (
                            <Loader2 aria-hidden="true" className="animate-spin" />
                        ) : (
                            <Save aria-hidden="true" />
                        )}
                        {saving ? "Saving..." : "Save Changes"}
                    </Button>
                </div>
            </div>

            {/* Editor + Live Preview grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
                {/* Left: Categories & Links editor */}
                <div className="space-y-4">
                    {draft.categories.length === 0 ? (
                        <Card>
                            <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                                <p className="text-sm font-medium">
                                    No navbar categories configured
                                </p>
                                <p className="max-w-sm text-xs text-muted-foreground">
                                    Create your first category to start adding internal
                                    pages or external tool shortcuts, or reset to the
                                    default layout.
                                </p>
                                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                    <Button
                                        type="button"
                                        onClick={openCreateCategory}
                                    >
                                        <FolderPlus aria-hidden="true" />
                                        Add Category
                                    </Button>
                                    {authorizedCatalog.length > 0 && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setCatalogDialogOpen(true)}
                                        >
                                            <Boxes aria-hidden="true" />
                                            Browse Catalog
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setResetDialogOpen(true)}
                                    >
                                        <RotateCcw aria-hidden="true" />
                                        Reset to Default
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        draft.categories.map((category, catIndex) => (
                            <FadeIn key={category.id} y={6}>
                                <Card
                                    className={
                                        category.hidden ? "opacity-65" : undefined
                                    }
                                >
                                    <CardHeader className="border-b">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                                                    <NavIcon
                                                        name={category.icon}
                                                        className="size-4"
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <CardTitle className="truncate">
                                                            {category.title}
                                                        </CardTitle>
                                                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                                                            {category.items.length}{" "}
                                                            {category.items.length === 1
                                                                ? "link"
                                                                : "links"}
                                                        </span>
                                                        {category.hidden && (
                                                            <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                                                Hidden
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    title="Move category up"
                                                    aria-label={`Move ${category.title} category up`}
                                                    disabled={catIndex === 0}
                                                    onClick={() =>
                                                        handleMoveCategory(
                                                            catIndex,
                                                            -1
                                                        )
                                                    }
                                                >
                                                    <ArrowUp aria-hidden="true" />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    title="Move category down"
                                                    aria-label={`Move ${category.title} category down`}
                                                    disabled={
                                                        catIndex ===
                                                        draft.categories.length - 1
                                                    }
                                                    onClick={() =>
                                                        handleMoveCategory(
                                                            catIndex,
                                                            1
                                                        )
                                                    }
                                                >
                                                    <ArrowDown aria-hidden="true" />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    title={
                                                        category.hidden
                                                            ? "Show category"
                                                            : "Hide category"
                                                    }
                                                    aria-label={
                                                        category.hidden
                                                            ? `Show ${category.title} category`
                                                            : `Hide ${category.title} category`
                                                    }
                                                    onClick={() =>
                                                        handleToggleCategoryHidden(
                                                            category.id
                                                        )
                                                    }
                                                >
                                                    {category.hidden ? (
                                                        <EyeOff aria-hidden="true" />
                                                    ) : (
                                                        <Eye aria-hidden="true" />
                                                    )}
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    title="Edit category"
                                                    aria-label={`Edit ${category.title} category`}
                                                    onClick={() =>
                                                        openEditCategory(category)
                                                    }
                                                >
                                                    <Pencil aria-hidden="true" />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon-sm"
                                                    title="Delete category"
                                                    aria-label={`Delete ${category.title} category`}
                                                    className="text-destructive hover:text-destructive"
                                                    onClick={() =>
                                                        handleDeleteCategory(
                                                            category
                                                        )
                                                    }
                                                >
                                                    <Trash2 aria-hidden="true" />
                                                </Button>
                                            </div>
                                        </div>
                                    </CardHeader>

                                    <CardContent className="space-y-2">
                                        {category.items.length === 0 ? (
                                            <p className="py-3 text-center text-xs text-muted-foreground">
                                                No links in this category yet.
                                            </p>
                                        ) : (
                                            <div className="divide-y rounded-lg border bg-background/60">
                                                {category.items.map(
                                                    (item, itemIndex) => (
                                                        <div
                                                            key={item.id}
                                                            className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 ${
                                                                item.hidden
                                                                    ? "opacity-55"
                                                                    : ""
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                                <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted/70 text-foreground">
                                                                    <NavIcon
                                                                        name={
                                                                            item.icon
                                                                        }
                                                                        className="size-3.5"
                                                                    />
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex items-center gap-1.5">
                                                                        <span className="truncate text-sm font-medium">
                                                                            {
                                                                                item.title
                                                                            }
                                                                        </span>
                                                                        {item.target ===
                                                                            "_blank" && (
                                                                            <span
                                                                                title="Opens in new tab"
                                                                                className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                                                                            >
                                                                                <ExternalLink
                                                                                    aria-hidden="true"
                                                                                    className="size-2.5"
                                                                                />
                                                                                New tab
                                                                            </span>
                                                                        )}
                                                                        {item.hidden && (
                                                                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                                                                Hidden
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <p className="truncate font-mono text-xs text-muted-foreground">
                                                                        {item.url}
                                                                    </p>
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center gap-0.5 shrink-0">
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon-xs"
                                                                    title="Move link up"
                                                                    aria-label={`Move ${item.title} link up`}
                                                                    disabled={
                                                                        itemIndex ===
                                                                        0
                                                                    }
                                                                    onClick={() =>
                                                                        handleMoveItem(
                                                                            category.id,
                                                                            itemIndex,
                                                                            -1
                                                                        )
                                                                    }
                                                                >
                                                                    <ArrowUp aria-hidden="true" />
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon-xs"
                                                                    title="Move link down"
                                                                    aria-label={`Move ${item.title} link down`}
                                                                    disabled={
                                                                        itemIndex ===
                                                                        category
                                                                            .items
                                                                            .length -
                                                                            1
                                                                    }
                                                                    onClick={() =>
                                                                        handleMoveItem(
                                                                            category.id,
                                                                            itemIndex,
                                                                            1
                                                                        )
                                                                    }
                                                                >
                                                                    <ArrowDown aria-hidden="true" />
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon-xs"
                                                                    title={
                                                                        item.hidden
                                                                            ? "Show link"
                                                                            : "Hide link"
                                                                    }
                                                                    aria-label={
                                                                        item.hidden
                                                                            ? `Show ${item.title} link`
                                                                            : `Hide ${item.title} link`
                                                                    }
                                                                    onClick={() =>
                                                                        handleToggleItemHidden(
                                                                            category.id,
                                                                            item.id
                                                                        )
                                                                    }
                                                                >
                                                                    {item.hidden ? (
                                                                        <EyeOff aria-hidden="true" />
                                                                    ) : (
                                                                        <Eye aria-hidden="true" />
                                                                    )}
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon-xs"
                                                                    title="Edit link"
                                                                    aria-label={`Edit ${item.title} link`}
                                                                    onClick={() =>
                                                                        openEditItem(
                                                                            category.id,
                                                                            item
                                                                        )
                                                                    }
                                                                >
                                                                    <Pencil aria-hidden="true" />
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon-xs"
                                                                    title="Delete link"
                                                                    aria-label={`Delete ${item.title} link`}
                                                                    className="text-destructive hover:text-destructive"
                                                                    onClick={() =>
                                                                        handleDeleteItem(
                                                                            category.id,
                                                                            item.id
                                                                        )
                                                                    }
                                                                >
                                                                    <Trash2 aria-hidden="true" />
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    )
                                                )}
                                            </div>
                                        )}

                                        <div className="pt-1">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    openCreateItem(category.id)
                                                }
                                            >
                                                <Plus aria-hidden="true" />
                                                Add Link
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            </FadeIn>
                        ))
                    )}
                </div>

                {/* Right: Live Sidebar Preview */}
                <Card className="lg:sticky lg:top-[calc(var(--header-height)+1.5rem)]">
                    <CardHeader className="border-b">
                        <CardTitle>Live Preview</CardTitle>
                        <CardDescription>
                            Visible items in your sidebar
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="rounded-xl border bg-sidebar p-3 text-sidebar-foreground">
                            <div className="flex items-center gap-2 pb-3">
                                <div className="flex size-7 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                                    <TerminalIcon
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                </div>
                                <div className="leading-tight">
                                    <div className="text-xs font-medium">
                                        Butan Plin
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                        Dashboard
                                    </div>
                                </div>
                            </div>

                            <Separator className="mb-2.5" />

                            <div className="px-1.5 pb-1.5 text-[11px] font-medium text-muted-foreground">
                                Platform
                            </div>

                            {visiblePreviewCategories.length === 0 ? (
                                <p className="px-1.5 py-4 text-xs text-muted-foreground">
                                    All categories are currently hidden. You can always
                                    return to Settings from your profile menu.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {visiblePreviewCategories.map((cat) => (
                                        <div key={cat.id} className="space-y-1">
                                            <div className="flex items-center justify-between rounded-md px-1.5 py-1 text-xs font-medium">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <NavIcon
                                                        name={cat.icon}
                                                        className="size-3.5 shrink-0"
                                                    />
                                                    <span className="truncate">
                                                        {cat.title}
                                                    </span>
                                                </div>
                                                {cat.items.length > 0 && (
                                                    <ChevronDown
                                                        aria-hidden="true"
                                                        className="size-3 text-muted-foreground shrink-0"
                                                    />
                                                )}
                                            </div>
                                            {cat.items.length > 0 && (
                                                <div className="ml-3.5 space-y-0.5 border-l border-sidebar-border pl-2.5">
                                                    {cat.items.map((item) => (
                                                        <div
                                                            key={item.id}
                                                            className="flex items-center gap-2 rounded-md px-1.5 py-1 text-xs text-sidebar-foreground/85"
                                                        >
                                                            <NavIcon
                                                                name={item.icon}
                                                                className="size-3.5 shrink-0 text-muted-foreground"
                                                            />
                                                            <span className="truncate flex-1">
                                                                {item.title}
                                                            </span>
                                                            {item.target ===
                                                                "_blank" && (
                                                                <ExternalLink
                                                                    aria-hidden="true"
                                                                    className="size-2.5 shrink-0 text-muted-foreground"
                                                                />
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Authorized Catalog & Optional IT Tools Dialog */}
            <Dialog
                open={catalogDialogOpen}
                onOpenChange={setCatalogDialogOpen}
            >
                <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>
                            Authorized Catalog &amp; Optional IT Tools
                        </DialogTitle>
                        <DialogDescription>
                            Re-add built-in dashboard pages you have permission to
                            access, or add optional external IT tool shortcuts.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        {authorizedCatalog.map((cat) => (
                            <div
                                key={cat.id}
                                className="rounded-xl border bg-card p-3 space-y-2.5"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <div className="flex size-7 items-center justify-center rounded-md bg-muted text-foreground">
                                            <NavIcon
                                                name={cat.icon}
                                                className="size-3.5"
                                            />
                                        </div>
                                        <span className="text-sm font-semibold">
                                            {cat.title}
                                        </span>
                                        {!cat.defaultVisible && (
                                            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                                                Optional IT Tools
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="divide-y rounded-lg border bg-background/60">
                                    {cat.items.map((item) => {
                                        const alreadyInDraft = draftUrls.has(
                                            item.url.trim().toLowerCase()
                                        );
                                        return (
                                            <div
                                                key={item.id}
                                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                    <NavIcon
                                                        name={item.icon}
                                                        className="size-4 shrink-0 text-muted-foreground"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="truncate text-sm font-medium">
                                                                {item.title}
                                                            </span>
                                                            {item.target ===
                                                                "_blank" && (
                                                                <ExternalLink
                                                                    aria-hidden="true"
                                                                    className="size-3 text-muted-foreground"
                                                                />
                                                            )}
                                                        </div>
                                                        <p className="truncate font-mono text-xs text-muted-foreground">
                                                            {item.url}
                                                        </p>
                                                    </div>
                                                </div>

                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant={
                                                        alreadyInDraft
                                                            ? "ghost"
                                                            : "outline"
                                                    }
                                                    disabled={alreadyInDraft}
                                                    onClick={() =>
                                                        handleAddCatalogItem(
                                                            cat,
                                                            item
                                                        )
                                                    }
                                                >
                                                    {alreadyInDraft ? (
                                                        <>
                                                            <Check aria-hidden="true" />
                                                            Added
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Plus aria-hidden="true" />
                                                            Add
                                                        </>
                                                    )}
                                                </Button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>

                    <DialogFooter>
                        <DialogClose
                            render={
                                <Button type="button" variant="outline">
                                    Done
                                </Button>
                            }
                        />
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Category Create / Edit Dialog */}
            <Dialog
                open={categoryModal !== null}
                onOpenChange={(open) => !open && setCategoryModal(null)}
            >
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            {categoryModal?.mode === "create"
                                ? "Add Category"
                                : "Edit Category"}
                        </DialogTitle>
                        <DialogDescription>
                            Categories group related pages and external links in the
                            sidebar.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSaveCategoryModal}>
                        <FieldGroup>
                            {catError && (
                                <p className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                                    {catError}
                                </p>
                            )}

                            <Field>
                                <Label htmlFor="cat-title">Category Name</Label>
                                <Input
                                    id="cat-title"
                                    value={catTitle}
                                    onChange={(e) => setCatTitle(e.target.value)}
                                    placeholder="e.g. Monitoring, Quick Links, HR Tools"
                                    autoFocus
                                />
                            </Field>

                            <Field>
                                <Label>Category Icon</Label>
                                <IconPicker
                                    value={catIcon}
                                    onChange={setCatIcon}
                                />
                            </Field>

                            <DialogFooter>
                                <DialogClose
                                    render={
                                        <Button type="button" variant="outline">
                                            Cancel
                                        </Button>
                                    }
                                />
                                <Button type="submit">
                                    {categoryModal?.mode === "create"
                                        ? "Add Category"
                                        : "Apply Changes"}
                                </Button>
                            </DialogFooter>
                        </FieldGroup>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Link Create / Edit Dialog */}
            <Dialog
                open={itemModal !== null}
                onOpenChange={(open) => !open && setItemModal(null)}
            >
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            {itemModal?.mode === "create"
                                ? "Add Link"
                                : "Edit Link"}
                        </DialogTitle>
                        <DialogDescription>
                            Add an internal dashboard route (e.g.{" "}
                            <code className="text-xs">/mobilepos/devices</code>) or
                            an external URL (e.g.{" "}
                            <code className="text-xs">https://...</code>).
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSaveItemModal}>
                        <FieldGroup>
                            {itemError && (
                                <p className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                                    {itemError}
                                </p>
                            )}

                            <Field>
                                <Label htmlFor="item-title">Link Name</Label>
                                <Input
                                    id="item-title"
                                    value={itemTitle}
                                    onChange={(e) => setItemTitle(e.target.value)}
                                    placeholder="e.g. Proxmox, Grafana, POS Units"
                                    autoFocus
                                />
                            </Field>

                            <Field>
                                <Label htmlFor="item-url">URL</Label>
                                <Input
                                    id="item-url"
                                    value={itemUrl}
                                    onChange={(e) =>
                                        handleItemUrlChange(e.target.value)
                                    }
                                    placeholder="/primopredaja or https://tool.butanplin.si"
                                />
                            </Field>

                            {draft.categories.length > 1 && (
                                <Field>
                                    <Label>Category</Label>
                                    <Select
                                        value={itemCategoryId}
                                        onValueChange={(val) => {
                                            if (val) setItemCategoryId(val);
                                        }}
                                    >
                                        <SelectTrigger className="w-full">
                                            <SelectValue>
                                                {selectedCategoryLabel}
                                            </SelectValue>
                                        </SelectTrigger>
                                        <SelectContent>
                                            {draft.categories.map((cat) => (
                                                <SelectItem
                                                    key={cat.id}
                                                    value={cat.id}
                                                >
                                                    <NavIcon
                                                        name={cat.icon}
                                                        className="size-4"
                                                    />
                                                    <span>{cat.title}</span>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </Field>
                            )}

                            <Field>
                                <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3 py-2">
                                    <Label
                                        htmlFor="item-target-switch"
                                        className="cursor-pointer text-sm font-normal"
                                    >
                                        Open link in a new browser tab
                                    </Label>
                                    <button
                                        id="item-target-switch"
                                        type="button"
                                        role="switch"
                                        aria-checked={opensInNewTab}
                                        aria-label="Open link in a new browser tab"
                                        onClick={() => {
                                            setItemTargetTouched(true);
                                            setItemTarget(
                                                opensInNewTab ? "" : "_blank"
                                            );
                                        }}
                                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
                                            opensInNewTab
                                                ? "bg-primary"
                                                : "bg-input"
                                        }`}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={`pointer-events-none block size-4 rounded-full bg-background shadow-xs transition-transform ${
                                                opensInNewTab
                                                    ? "translate-x-4"
                                                    : "translate-x-0.5"
                                            }`}
                                        />
                                    </button>
                                </div>
                            </Field>

                            <Field>
                                <Label>Icon</Label>
                                <IconPicker
                                    value={itemIcon}
                                    onChange={setItemIcon}
                                />
                            </Field>

                            <DialogFooter>
                                <DialogClose
                                    render={
                                        <Button type="button" variant="outline">
                                            Cancel
                                        </Button>
                                    }
                                />
                                <Button type="submit">
                                    {itemModal?.mode === "create"
                                        ? "Add Link"
                                        : "Apply Changes"}
                                </Button>
                            </DialogFooter>
                        </FieldGroup>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Delete non-empty category confirmation */}
            <Dialog
                open={deleteCategoryTarget !== null}
                onOpenChange={(open) => !open && setDeleteCategoryTarget(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete category?</DialogTitle>
                        <DialogDescription>
                            &ldquo;{deleteCategoryTarget?.title}&rdquo; contains{" "}
                            {deleteCategoryTarget?.items.length}{" "}
                            {deleteCategoryTarget?.items.length === 1
                                ? "link"
                                : "links"}
                            . Deleting it will also remove those links from your draft.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose
                            render={
                                <Button type="button" variant="outline">
                                    Cancel
                                </Button>
                            }
                        />
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={confirmDeleteCategory}
                        >
                            Delete Category
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Reset to default confirmation */}
            <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Reset navbar to default?</DialogTitle>
                        <DialogDescription>
                            This removes your personal navbar customization and
                            restores the default Butan Plin sidebar layout for your
                            Active Directory permissions.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose
                            render={
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={resetting}
                                >
                                    Cancel
                                </Button>
                            }
                        />
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={resetting}
                            onClick={handleResetToDefault}
                        >
                            {resetting ? (
                                <Loader2
                                    aria-hidden="true"
                                    className="animate-spin"
                                />
                            ) : (
                                <RotateCcw aria-hidden="true" />
                            )}
                            {resetting ? "Resetting..." : "Reset to Default"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
