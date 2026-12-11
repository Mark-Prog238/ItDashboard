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
import { useLocale } from "@/lib/i18n/client";
import { resolveNavLabel } from "@/lib/i18n/translate";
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
    const { locale, t } = useLocale();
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
            title: t("settings.savedToastTitle"),
            description: `${resolveNavLabel(catalogItem.id, catalogItem.title, locale)} → ${resolveNavLabel(catalogCategory.id, catalogCategory.title, locale)}`,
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
        setCatTitle(resolveNavLabel(cat.id, cat.title, locale));
        setCatIcon(cat.icon);
        setCatError(null);
        setCategoryModal({ mode: "edit", categoryId: cat.id });
    };

    const handleSaveCategoryModal = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedTitle = catTitle.trim();
        if (!trimmedTitle) {
            setCatError(t("settings.validationTitleRequired"));
            return;
        }
        if (trimmedTitle.length > 60) {
            setCatError(t("settings.validationTitleRequired"));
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
        setItemTitle(resolveNavLabel(item.id, item.title, locale));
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
            setItemError(t("settings.validationTitleRequired"));
            return;
        }
        if (trimmedTitle.length > 60) {
            setItemError(t("settings.validationTitleRequired"));
            return;
        }
        if (!trimmedUrl) {
            setItemError(t("settings.validationUrlRequired"));
            return;
        }
        if (!isSafeNavUrl(trimmedUrl)) {
            setItemError(t("settings.validationUrlInvalid"));
            return;
        }

        const destinationCatId =
            itemCategoryId || itemModal?.categoryId || draft.categories[0]?.id;
        if (!destinationCatId) {
            setItemError(t("settings.validationCategoryRequired"));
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
                    title: t("settings.saveErrorToastTitle"),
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
                title: t("settings.savedToastTitle"),
                description: t("settings.savedToastDesc"),
                type: "success",
            });
        } catch {
            toast.add({
                title: t("settings.saveErrorToastTitle"),
                description: t("errors.somethingWentWrongDesc"),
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
                    title: t("settings.resetErrorToastTitle"),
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
                title: t("settings.resetToastTitle"),
                description: t("settings.resetToastDesc"),
                type: "success",
            });
        } catch {
            toast.add({
                title: t("settings.resetErrorToastTitle"),
                description: t("errors.somethingWentWrongDesc"),
                type: "error",
            });
        } finally {
            setResetting(false);
        }
    };

    const selectedCategory = draft.categories.find(
        (c) => c.id === itemCategoryId
    );
    const selectedCategoryLabel = selectedCategory
        ? resolveNavLabel(selectedCategory.id, selectedCategory.title, locale)
        : t("settings.validationCategoryRequired");

    const opensInNewTab = itemTarget === "_blank";

    return (
        <div className="space-y-6">
            {/* Page header & toolbar */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                        <h2 className="text-lg font-semibold tracking-tight">
                            {t("settings.navSectionTitle")}
                        </h2>
                        {hasUnsavedChanges ? (
                            <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                                {t("settings.unsavedChanges")}
                            </span>
                        ) : isCustomized ? (
                            <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                {t("settings.customActive")}
                            </span>
                        ) : (
                            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                                {t("settings.defaultLayout")}
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        {t("settings.navSectionDescription")}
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
                            {t("settings.addFromCatalog")}
                        </Button>
                    )}

                    <Button
                        type="button"
                        variant="outline"
                        onClick={openCreateCategory}
                    >
                        <FolderPlus aria-hidden="true" />
                        {t("settings.addCategory")}
                    </Button>

                    {hasUnsavedChanges && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={handleDiscard}
                            disabled={saving}
                        >
                            <Undo2 aria-hidden="true" />
                            {t("common.reset")}
                        </Button>
                    )}

                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setResetDialogOpen(true)}
                        disabled={saving || resetting}
                    >
                        <RotateCcw aria-hidden="true" />
                        {t("settings.resetDefault")}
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
                        {saving
                            ? t("settings.savingLayout")
                            : t("settings.saveLayout")}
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
                                    {t("settings.emptyTitle")}
                                </p>
                                <p className="max-w-sm text-xs text-muted-foreground">
                                    {t("settings.emptyDescription")}
                                </p>
                                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                    <Button
                                        type="button"
                                        onClick={openCreateCategory}
                                    >
                                        <FolderPlus aria-hidden="true" />
                                        {t("settings.addCategory")}
                                    </Button>
                                    {authorizedCatalog.length > 0 && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setCatalogDialogOpen(true)}
                                        >
                                            <Boxes aria-hidden="true" />
                                            {t("settings.addFromCatalog")}
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setResetDialogOpen(true)}
                                    >
                                        <RotateCcw aria-hidden="true" />
                                        {t("settings.resetDefault")}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        draft.categories.map((category, catIndex) => {
                            const catTitleDisplay = resolveNavLabel(
                                category.id,
                                category.title,
                                locale
                            );
                            return (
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
                                                            {catTitleDisplay}
                                                        </CardTitle>
                                                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                                                            {t("settings.itemsCount", {
                                                                count: category.items.length,
                                                            })}
                                                        </span>
                                                        {category.hidden && (
                                                            <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                                                {t("settings.hiddenInSidebar")}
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
                                                    title={t("settings.moveCategoryUp")}
                                                    aria-label={t("settings.moveCategoryUp")}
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
                                                    title={t("settings.moveCategoryDown")}
                                                    aria-label={t("settings.moveCategoryDown")}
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
                                                            ? t("settings.showCategory")
                                                            : t("settings.hideCategory")
                                                    }
                                                    aria-label={
                                                        category.hidden
                                                            ? t("settings.showCategory")
                                                            : t("settings.hideCategory")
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
                                                    title={t("settings.editCategory")}
                                                    aria-label={t("settings.editCategory")}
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
                                                    title={t("settings.deleteCategory")}
                                                    aria-label={t("settings.deleteCategory")}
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
                                                {t("settings.noLinksInCategory")}
                                            </p>
                                        ) : (
                                            <div className="divide-y rounded-lg border bg-background/60">
                                                {category.items.map(
                                                    (item, itemIndex) => {
                                                        const itemTitleDisplay = resolveNavLabel(
                                                            item.id,
                                                            item.title,
                                                            locale
                                                        );
                                                        return (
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
                                                                            {itemTitleDisplay}
                                                                        </span>
                                                                        {item.target ===
                                                                            "_blank" && (
                                                                            <span
                                                                                title={t("settings.externalLinkToggle")}
                                                                                className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                                                                            >
                                                                                <ExternalLink
                                                                                    aria-hidden="true"
                                                                                    className="size-2.5"
                                                                                />
                                                                                {t("settings.externalBadge")}
                                                                            </span>
                                                                        )}
                                                                        {item.hidden && (
                                                                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                                                                {t("settings.hiddenInSidebar")}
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
                                                                    title={t("settings.moveItemUp")}
                                                                    aria-label={t("settings.moveItemUp")}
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
                                                                    title={t("settings.moveItemDown")}
                                                                    aria-label={t("settings.moveItemDown")}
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
                                                                            ? t("settings.showItem")
                                                                            : t("settings.hideItem")
                                                                    }
                                                                    aria-label={
                                                                        item.hidden
                                                                            ? t("settings.showItem")
                                                                            : t("settings.hideItem")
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
                                                                    title={t("settings.editItem")}
                                                                    aria-label={t("settings.editItem")}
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
                                                                    title={t("settings.deleteItem")}
                                                                    aria-label={t("settings.deleteItem")}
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
                                                        );
                                                    }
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
                                                {t("settings.addLink")}
                                            </Button>
                                        </div>
                                    </CardContent>
                                </Card>
                            </FadeIn>
                            );
                        })
                    )}
                </div>

                {/* Right: Live Sidebar Preview */}
                <Card className="lg:sticky lg:top-[calc(var(--header-height,3.5rem)+1.5rem)]">
                    <CardHeader className="border-b">
                        <CardTitle>{t("settings.livePreviewTitle")}</CardTitle>
                        <CardDescription>
                            {t("settings.livePreviewSubtitle")}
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
                                        {t("common.dashboard")}
                                    </div>
                                </div>
                            </div>

                            <Separator className="mb-2.5" />

                            <div className="px-1.5 pb-1.5 text-[11px] font-medium text-muted-foreground">
                                {t("nav.platform")}
                            </div>

                            {visiblePreviewCategories.length === 0 ? (
                                <p className="px-1.5 py-4 text-xs text-muted-foreground">
                                    {t("settings.livePreviewEmpty")}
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
                                                        {resolveNavLabel(cat.id, cat.title, locale)}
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
                                                                {resolveNavLabel(item.id, item.title, locale)}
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
                            {t("settings.catalogDialogTitle")}
                        </DialogTitle>
                        <DialogDescription>
                            {t("settings.catalogDialogDescription")}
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
                                            {resolveNavLabel(cat.id, cat.title, locale)}
                                        </span>
                                        {!cat.defaultVisible && (
                                            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                                                {t("nav.categories.it-tools")}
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
                                                                {resolveNavLabel(item.id, item.title, locale)}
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
                                                            {t("settings.alreadyAdded")}
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Plus aria-hidden="true" />
                                                            {t("settings.addItemBtn")}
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
                                    {t("common.close")}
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
                                ? t("settings.categoryDialogCreateTitle")
                                : t("settings.categoryDialogEditTitle")}
                        </DialogTitle>
                        <DialogDescription>
                            {t("settings.categoryDialogDescription")}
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
                                <Label htmlFor="cat-title">
                                    {t("settings.categoryTitleLabel")}
                                </Label>
                                <Input
                                    id="cat-title"
                                    value={catTitle}
                                    onChange={(e) => setCatTitle(e.target.value)}
                                    placeholder={t("settings.categoryTitlePlaceholder")}
                                    autoFocus
                                />
                            </Field>

                            <Field>
                                <Label>{t("settings.iconLabel")}</Label>
                                <IconPicker
                                    value={catIcon}
                                    onChange={setCatIcon}
                                />
                            </Field>

                            <DialogFooter>
                                <DialogClose
                                    render={
                                        <Button type="button" variant="outline">
                                            {t("common.cancel")}
                                        </Button>
                                    }
                                />
                                <Button type="submit">
                                    {categoryModal?.mode === "create"
                                        ? t("settings.addCategory")
                                        : t("common.apply")}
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
                                ? t("settings.linkDialogCreateTitle")
                                : t("settings.linkDialogEditTitle")}
                        </DialogTitle>
                        <DialogDescription>
                            {t("settings.linkDialogDescription")}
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
                                <Label htmlFor="item-title">
                                    {t("settings.linkTitleLabel")}
                                </Label>
                                <Input
                                    id="item-title"
                                    value={itemTitle}
                                    onChange={(e) => setItemTitle(e.target.value)}
                                    placeholder={t("settings.linkTitlePlaceholder")}
                                    autoFocus
                                />
                            </Field>

                            <Field>
                                <Label htmlFor="item-url">
                                    {t("settings.linkUrlLabel")}
                                </Label>
                                <Input
                                    id="item-url"
                                    value={itemUrl}
                                    onChange={(e) =>
                                        handleItemUrlChange(e.target.value)
                                    }
                                    placeholder={t("settings.linkUrlPlaceholder")}
                                />
                            </Field>

                            {draft.categories.length > 1 && (
                                <Field>
                                    <Label>{t("settings.linkCategoryLabel")}</Label>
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
                                                    <span>
                                                        {resolveNavLabel(cat.id, cat.title, locale)}
                                                    </span>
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
                                        {t("settings.externalLinkToggle")}
                                    </Label>
                                    <button
                                        id="item-target-switch"
                                        type="button"
                                        role="switch"
                                        aria-checked={opensInNewTab}
                                        aria-label={t("settings.externalLinkToggle")}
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
                                <Label>{t("settings.iconLabel")}</Label>
                                <IconPicker
                                    value={itemIcon}
                                    onChange={setItemIcon}
                                />
                            </Field>

                            <DialogFooter>
                                <DialogClose
                                    render={
                                        <Button type="button" variant="outline">
                                            {t("common.cancel")}
                                        </Button>
                                    }
                                />
                                <Button type="submit">
                                    {itemModal?.mode === "create"
                                        ? t("settings.addLink")
                                        : t("common.apply")}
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
                        <DialogTitle>
                            {t("settings.deleteCategoryConfirmTitle")}
                        </DialogTitle>
                        <DialogDescription>
                            {t("settings.deleteCategoryConfirmDesc", {
                                title: deleteCategoryTarget
                                    ? resolveNavLabel(
                                          deleteCategoryTarget.id,
                                          deleteCategoryTarget.title,
                                          locale
                                      )
                                    : "",
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose
                            render={
                                <Button type="button" variant="outline">
                                    {t("common.cancel")}
                                </Button>
                            }
                        />
                        <Button
                            type="button"
                            variant="destructive"
                            onClick={confirmDeleteCategory}
                        >
                            {t("common.confirmDelete")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Reset to default confirmation */}
            <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t("settings.resetConfirmTitle")}</DialogTitle>
                        <DialogDescription>
                            {t("settings.resetConfirmDesc")}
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
                                    {t("common.cancel")}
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
                            {resetting
                                ? t("common.loading")
                                : t("settings.resetDefault")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
