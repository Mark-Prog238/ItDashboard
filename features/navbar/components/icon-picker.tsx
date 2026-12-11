"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { useTranslations } from "@/lib/i18n/client";
import { NAVBAR_ICON_LIST, NavIcon } from "../icon-registry";

interface IconPickerProps {
    value: string;
    onChange: (iconName: string) => void;
}

export function IconPicker({ value, onChange }: IconPickerProps) {
    const t = useTranslations();
    const [query, setQuery] = useState("");

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return NAVBAR_ICON_LIST;
        return NAVBAR_ICON_LIST.filter(
            (entry) =>
                entry.name.toLowerCase().includes(q) ||
                entry.label.toLowerCase().includes(q) ||
                entry.keywords.some((kw) => kw.includes(q))
        );
    }, [query]);

    const selectedMeta = useMemo(
        () => NAVBAR_ICON_LIST.find((entry) => entry.name === value),
        [value]
    );

    return (
        <div className="space-y-2">
            <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-2.5 h-8 text-xs font-medium shrink-0">
                    <NavIcon name={value} className="size-4 text-primary" />
                    <span className="max-w-28 truncate">
                        {selectedMeta?.label ?? value}
                    </span>
                </div>
                <div className="relative flex-1">
                    <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground"
                    />
                    <Input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        aria-label={t("settings.searchIcons")}
                        placeholder={t("settings.searchIconsPlaceholder")}
                        className="pl-8"
                    />
                </div>
            </div>

            <div className="max-h-44 overflow-y-auto rounded-lg border bg-muted/20 p-2">
                {filtered.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                        {t("settings.noIconsMatch", { query })}
                    </p>
                ) : (
                    <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                        {filtered.map((entry) => {
                            const Icon = entry.icon;
                            const isSelected = entry.name === value;
                            return (
                                <button
                                    key={entry.name}
                                    type="button"
                                    title={`${entry.label} (${entry.name})`}
                                    aria-label={t("settings.iconTooltip", { label: entry.label })}
                                    aria-pressed={isSelected}
                                    onClick={() => onChange(entry.name)}
                                    className={`flex flex-col items-center justify-center rounded-md p-2 transition-colors border ${
                                        isSelected
                                            ? "border-primary bg-primary text-primary-foreground shadow-xs"
                                            : "border-transparent bg-background/80 text-foreground hover:bg-accent hover:border-border"
                                    }`}
                                >
                                    <Icon aria-hidden="true" className="size-4" />
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
