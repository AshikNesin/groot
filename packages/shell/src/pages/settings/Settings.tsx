import { Navigate, useLocation, useParams } from "react-router-dom";
import { SettingsLayout } from "./SettingsLayout";
import { DEFAULT_SETTINGS_SECTIONS, type SettingsSection } from "./sections";

export type { SettingsItem, SettingsSection } from "./sections";
export { DEFAULT_SETTINGS_SECTIONS } from "./sections";

interface SettingsProps {
  /** The sections, in sidebar order. Defaults to Account, Appearance, Security and Configuration. */
  sections?: SettingsSection[];
}

/**
 * The full-page settings screen. Mount it on a splat route
 * (`<Route path="/settings/*">`) so each section gets its own URL
 * (`/settings/appearance`); the bare path and unknown sections redirect to
 * the first section. Pair it with `fullPage: true` on its `NavDestination`
 * so `Layout` hides the app sidebar here.
 */
export function Settings({ sections = DEFAULT_SETTINGS_SECTIONS }: SettingsProps) {
  const { pathname } = useLocation();
  const splat = useParams()["*"] ?? "";

  // Strip the splat by segment count, not length: the param is decoded, so
  // count the pathname's segments decoded too. (`/settings/a%2Fb` has a splat of
  // `a/b`: two segments against one, which took the prefix for part of the
  // splat.) The base is then built from the pathname as it is, so an encoded
  // character in the mount's own path stays encoded in the links made from it.
  // A pathname that is not valid percent-encoding is counted as it is.
  let segmentCount = pathname.split("/").filter(Boolean).length;
  try {
    segmentCount = decodeURIComponent(pathname).split("/").filter(Boolean).length;
  } catch {
    // Not valid percent-encoding: leave it encoded.
  }
  const splatSegments = splat.split("/").filter(Boolean);
  const baseSegments = pathname
    .split("/")
    .filter(Boolean)
    .slice(0, segmentCount - splatSegments.length);
  const basePath = baseSegments.length > 0 ? `/${baseSegments.join("/")}` : "";

  const first = sections[0];
  if (!first) return null;

  const active = sections.find((section) => section.id === splatSegments[0]);
  if (!active || splatSegments.length > 1) {
    return <Navigate to={`${basePath}/${(active ?? first).id}`} replace />;
  }

  return <SettingsLayout sections={sections} active={active} basePath={basePath} />;
}
