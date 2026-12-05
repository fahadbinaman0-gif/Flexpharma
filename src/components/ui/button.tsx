import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * The digital look (user, 2026-12-04 — every button in the software):
 * rounded corners, a soft shadow, and a little lift on hover, so a
 * button reads as a thing you press, not flat text. Round 2
 * (2026-12-04, "aro digital"): the primary is a richer three-stop
 * gradient (500 → 600 → 800) with a glassy inner highlight
 * (ring-white/25) and a deeper brand glow, so it shines like a
 * digital control; it lifts a touch more on hover and presses back
 * down on click. The outline/secondary ones get the same treatment
 * in miniature (faint gradient, stronger hover shadow). Ghost stays
 * flat on purpose — it is the quiet action. The press feedback
 * (active:scale) is from the 2026-12-03 popups work.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] touch-manipulation [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 font-semibold text-white ring-1 ring-inset ring-white/25 shadow-lg shadow-brand-900/30 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-brand-900/30 active:translate-y-0",
        secondary:
          "border border-brand-200 bg-gradient-to-b from-white to-brand-50 text-brand-800 shadow-sm hover:-translate-y-px hover:to-brand-100 hover:shadow-md dark:from-brand-950 dark:to-brand-100 dark:hover:to-brand-200",
        outline:
          "border border-brand-300 bg-gradient-to-b from-white to-brand-50/60 text-brand-700 shadow-sm hover:-translate-y-px hover:to-brand-100 hover:text-brand-800 hover:shadow-md dark:from-brand-950 dark:to-brand-100/60 dark:hover:to-brand-200",
        ghost: "text-brand-700 hover:bg-brand-50 hover:text-brand-800",
        destructive:
          "bg-gradient-to-b from-red-500 via-red-600 to-red-800 font-semibold text-white ring-1 ring-inset ring-white/25 shadow-lg shadow-red-900/30 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-red-900/30 active:translate-y-0",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-lg px-3",
        lg: "h-11 rounded-xl px-8",
        icon: "h-10 w-10 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
