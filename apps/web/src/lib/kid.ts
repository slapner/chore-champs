import type { CSSProperties } from "react";

/** Sets the --kid CSS variable so components can tint with the kid's color. */
export const kidVars = (color: string) => ({ "--kid": color }) as CSSProperties;
