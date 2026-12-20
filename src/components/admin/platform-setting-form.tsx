"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updatePlatformSettingAction } from "@/lib/server/platform-settings-actions";
import type { PlatformSettingKey } from "@/lib/validation/platform-settings";

type Props = {
  settingKey: PlatformSettingKey;
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
};

/**
 * One editable platform setting: a number input with a Save button.
 * Submits through the server action; a bad value is refused with a
 * short message, a good one reloads the page with the new value.
 */
export function PlatformSettingForm({
  settingKey,
  label,
  description,
  value,
  min,
  max,
  unit = "days",
}: Props) {
  const [current, setCurrent] = useState(String(value));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    const formData = new FormData();
    formData.set("key", settingKey);
    formData.set("value", current);
    startTransition(async () => {
      const result = await updatePlatformSettingAction(formData);
      if (!result.ok) {
        setError(result.error ?? "Could not update the setting.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-md">
        <p className="text-[15px] font-semibold leading-snug">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
        {error ? (
          <p className="mt-1 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          aria-label={label}
          className="w-24"
          disabled={pending}
        />
        <span className="text-sm text-muted-foreground">{unit}</span>
        <Button
          type="button"
          size="sm"
          onClick={save}
          disabled={pending || Number(current) === value}
        >
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </div>
  );
}
