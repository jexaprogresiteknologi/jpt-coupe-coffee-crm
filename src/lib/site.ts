export const nav = [
  { id: "home", label: "Home" },
  { id: "menu", label: "Menu" },
  { id: "membership", label: "Membership" },
  { id: "visit", label: "Visit" },
] as const;

export type SectionId = (typeof nav)[number]["id"];

// TODO(client): placeholders from the design — replace with real details.
export const site = {
  // The sidebar/mobile menu says daily 08:00–23:00 while the Visit section
  // lists a weekend variant; the design is inconsistent, kept as drawn.
  hoursShort: ["OPEN DAILY", "08:00 – 23:00"],
  hours: [
    { days: "Mon – Fri", time: "08:00 – 23:00" },
    { days: "Sat – Sun", time: "07:00 – 24:00" },
  ],
  address: "[Street address, city]",
  directionsUrl: "#visit",
  instagramUrl: "#",
  whatsappUrl: "#",
};
