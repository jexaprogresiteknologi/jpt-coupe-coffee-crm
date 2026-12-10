export const nav = [
  { id: "home", label: "Home" },
  { id: "menu", label: "Menu" },
  { id: "membership", label: "Loyalty Program" },
] as const;

export type SectionId = (typeof nav)[number]["id"];

// TODO(client): placeholders from the design — replace with real details.
export const site = {
  hours: [
    { days: "Mon – Fri", weekdays: [1, 2, 3, 4, 5], opens: "08:00", closes: "23:00" },
    { days: "Sat – Sun", weekdays: [6, 0], opens: "07:00", closes: "24:00" },
  ],
  address: "Jl. Andi Djemma, Palopo",
  directionsUrl: "https://maps.app.goo.gl/jASkJr11iJeLqrbT9",
  instagramUrl: "https://www.instagram.com/coupecoffee.id",
  whatsappUrl: "https://wa.me/6281355011182",
};
