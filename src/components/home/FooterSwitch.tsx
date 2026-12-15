"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/** The home page has its own short footer; every other page keeps the full one. */
export default function FooterSwitch({ home, children }: { home: ReactNode; children: ReactNode }) {
  return <>{usePathname() === "/" ? home : children}</>;
}
