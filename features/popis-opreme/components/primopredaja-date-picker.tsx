"use client";

import * as React from "react";
import { format } from "date-fns";
import { enUS, sl } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/day-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useLocale } from "@/lib/i18n/client";

interface PrimopredajaDatePickerProps {
  id?: string;
  date?: Date;
  setDate?: (date?: Date) => void;
}

export function PrimopredajaDatePicker({
  id,
  date: propDate,
  setDate: propSetDate,
}: PrimopredajaDatePickerProps) {
  const { locale, t } = useLocale();
  const [open, setOpen] = React.useState(false);
  const [internalDate, setInternalDate] = React.useState<Date | undefined>(
    () => propDate ?? new Date()
  );

  const isControlled = propSetDate !== undefined;
  const currentDate = isControlled ? propDate : internalDate;
  const updateDate = propSetDate ?? setInternalDate;
  const dateFnsLocale = locale === "en" ? enUS : sl;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            data-empty={!currentDate}
            className="w-full justify-between text-left font-normal h-9 text-xs tabular-nums data-[empty=true]:text-muted-foreground"
          >
            <span suppressHydrationWarning>
              {currentDate
                ? format(currentDate, "dd. MM. yyyy", { locale: dateFnsLocale })
                : t("primopredaja.pickDate")}
            </span>
            <CalendarIcon className="h-4 w-4 opacity-50" aria-hidden="true" />
          </Button>
        }
      />
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={dateFnsLocale}
          selected={currentDate}
          onSelect={(nextDate) => {
            if (!nextDate) {
              // Keep existing selected date when clicking the already-selected day
              setOpen(false);
              return;
            }
            updateDate(nextDate);
            setOpen(false);
          }}
          defaultMonth={currentDate}
        />
      </PopoverContent>
    </Popover>
  );
}
