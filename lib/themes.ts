export const themes = [
  { id: "ocean", name: "Ocean", description: "Deep blue and bright cyan", background: "#031827", accent: "#52defe" },
  { id: "amethyst", name: "Amethyst", description: "Plum and lilac", background: "#190f26", accent: "#cea5ff" },
  { id: "forest", name: "Forest", description: "Pine and spring green", background: "#081d19", accent: "#92e9aa" },
  { id: "pearl", name: "Pearl", description: "Porcelain and violet", background: "#f7f4fc", accent: "#6840a0" },
  {
    id: "midnight",
    name: "Midnight",
    description: "Night blue and mint",
    background: "#0a1020",
    accent: "#6cf2ce",
  },
  {
    id: "cinema",
    name: "Cinema",
    description: "Black cherry and amber",
    background: "#180f15",
    accent: "#ffad74",
  },
  {
    id: "daylight",
    name: "Daylight",
    description: "Warm white and teal",
    background: "#faf9f7",
    accent: "#006f68",
  },
  {
    id: "yellow",
    name: "Yellow",
    description: "Espresso and gold",
    background: "#1c160d",
    accent: "#ffc947",
  },
  {
    id: "electric-yellow",
    name: "Electric Yellow",
    description: "Ink black and neon yellow",
    background: "#090e12",
    accent: "#e3ff00",
  },
] as const;
export type ThemeId = (typeof themes)[number]["id"];
export const defaultTheme: ThemeId = "daylight";
export function isTheme(value: unknown): value is ThemeId {
  return themes.some((theme) => theme.id === value);
}
export function resolveTheme(value: unknown): ThemeId {
  return isTheme(value) ? value : defaultTheme;
}
