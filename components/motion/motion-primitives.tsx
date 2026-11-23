"use client";

import * as React from "react";
import { MotionConfig, motion, type HTMLMotionProps } from "motion/react";

/**
 * Shared motion vocabulary for the dashboard.
 * - Short, ease-out, transform/opacity only (GPU friendly).
 * - `MotionProvider` sets reducedMotion="user" so OS "reduce motion" is respected.
 */

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

type FadeInProps = HTMLMotionProps<"div"> & {
  delay?: number;
  /** vertical offset in px the element rises from */
  y?: number;
};

export function FadeIn({
  delay = 0,
  y = 8,
  children,
  ...rest
}: FadeInProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_OUT, delay }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

type StaggerProps = HTMLMotionProps<"div"> & {
  /** delay between children in seconds */
  step?: number;
  delay?: number;
};

export function Stagger({
  step = 0.05,
  delay = 0,
  children,
  ...rest
}: StaggerProps) {
  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: step, delayChildren: delay } },
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  ...rest
}: HTMLMotionProps<"div">) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        show: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.28, ease: EASE_OUT },
        },
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
