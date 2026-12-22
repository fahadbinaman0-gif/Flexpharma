"use client";

import * as React from "react";
import { normalizeLeadingZeros } from "@/lib/number-input";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, onChange, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        onChange={(event) => {
          // Money/quantity fields often start pre-filled with 0;
          // typing a new number must replace it, not append after it
          // ("050" -> "50"). Decimals and empty stay as typed.
          if (type === "number") {
            const normalized = normalizeLeadingZeros(event.target.value);
            if (normalized !== event.target.value) {
              event.target.value = normalized;
            }
          }
          onChange?.(event);
        }}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
