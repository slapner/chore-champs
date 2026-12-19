import type { CSSProperties } from "react";
import type { Avatar as AvatarKey } from "../../shared/contract";

/**
 * Canonical avatar drawings live in /design/avatars/*.svg (shared with the TV app).
 * They use the literal token "#KIDCOLOR" wherever the kid's color goes.
 */
const files = import.meta.glob<string>("../../../../design/avatars/*.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});

const RAW: Record<string, string> = {};
for (const [path, svg] of Object.entries(files)) {
  const key = path.split("/").pop()!.replace(/\.svg$/, "");
  RAW[key] = svg.replace(/^<svg /, '<svg width="100%" height="100%" focusable="false" ');
}

export const AVATAR_LABELS: Record<AvatarKey, string> = {
  fox: "Fox",
  owl: "Owl",
  whale: "Whale",
  bear: "Bear",
  cat: "Cat",
  bunny: "Bunny",
};

const cache = new Map<string, string>();
function markup(avatar: string, color: string): string {
  const k = avatar + color;
  let m = cache.get(k);
  if (!m) {
    m = (RAW[avatar] ?? RAW.fox ?? "").replaceAll("#KIDCOLOR", color);
    cache.set(k, m);
  }
  return m;
}

interface Props {
  avatar: AvatarKey;
  color: string;
  size?: number;
  /** Draw on a round backdrop (white by default). */
  backdrop?: string | false;
  ring?: boolean;
  className?: string;
  label?: string;
}

export function Avatar({ avatar, color, size = 48, backdrop = "#FFFFFF", ring = false, className, label }: Props) {
  const style: CSSProperties = {
    width: size,
    height: size,
    background: backdrop || "transparent",
    boxShadow: ring ? `inset 0 0 0 ${Math.max(2, Math.round(size / 40))}px ${color}` : undefined,
  };
  return (
    <span
      className={"avatar" + (backdrop ? " avatar--disc" : "") + (className ? " " + className : "")}
      style={style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className="avatar__art" dangerouslySetInnerHTML={{ __html: markup(avatar, color) }} />
    </span>
  );
}
