"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";

interface ThemeToggleProps {
  className?: string;
  id?: string;
}

export default function ThemeToggle({
  className,
  id = "theme-toggle",
}: ThemeToggleProps) {
  const [mounted, setMounted] = useState(false);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const defaultClassName =
    "flex h-11 w-11 items-center justify-center rounded-[10px] border border-border bg-surface text-text transition-colors hover:border-border-strong";
  const btnClassName = className || defaultClassName;

  if (!mounted) {
    return (
      <button className={btnClassName} aria-hidden="true" disabled>
        <div className="h-[18px] w-[18px] opacity-0" />
      </button>
    );
  }

  return (
    <button
      onClick={() => {
        const newTheme = theme === "dark" ? "light" : "dark";
        setTheme(newTheme);
        trackUserAction(AnalyticsEvents.THEME_TOGGLE, { new_theme: newTheme });
      }}
      className={btnClassName}
      aria-label="Toggle Theme"
      id={id}
    >
      {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
