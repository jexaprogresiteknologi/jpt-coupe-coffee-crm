import type { TierId } from "@/crm/tiers";

/** The card's metal for each level. */
export const TIER_STYLE: Record<TierId, { card: string; ink: string; soft: string; logo: string; dot: string }> = {
  bronze: {
    card: "linear-gradient(135deg, #e3b48b 0%, #a9713f 38%, #d39a6c 55%, #94602f 100%)",
    ink: "#2b1708",
    soft: "#4a2c14",
    logo: "#2b1708",
    dot: "#2b1708",
  },
  silver: {
    card: "linear-gradient(135deg, #e6e7e6 0%, #b9bbbb 38%, #dadbda 55%, #a9abab 100%)",
    ink: "#1d1b19",
    soft: "#3a3631",
    logo: "#4e3220",
    dot: "#4e3220",
  },
  gold: {
    card: "linear-gradient(135deg, #f7e3a6 0%, #c9a24c 38%, #eed583 55%, #b08a35 100%)",
    ink: "#2e2207",
    soft: "#4d3a10",
    logo: "#3d2a08",
    dot: "#3d2a08",
  },
  platinum: {
    card: "linear-gradient(135deg, #55585e 0%, #24262a 38%, #46494f 55%, #191b1e 100%)",
    ink: "#f4f1ea",
    soft: "#cfccc4",
    logo: "#f4f1ea",
    dot: "#d8f23a",
  },
};
