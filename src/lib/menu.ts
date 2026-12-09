export type MenuItem = {
  name: string;
  /** Price in IDR ×1000, shown as-is (the menu header says "PRICES IN IDR ×1000"). */
  price: string;
  description: string;
  tag?: "HOUSE" | "SEASONAL";
  /** Public path to a drink photo. Leave unset to show the empty frame. */
  image?: string;
};

export type MenuCategory = {
  id: string;
  title: string;
  note: string;
  items: MenuItem[];
};

// NOTE: items, prices and descriptions are drafted placeholders from the
// design. Replace with the client's real menu (and add `image` paths).
export const menu: MenuCategory[] = [
  {
    id: "classic",
    title: "Classic",
    note: "The everyday cups. Our house blend, done carefully.",
    items: [
      { name: "Black", price: "28", description: "A clean, bold brew. Nutty, sweet, crisp." },
      { name: "White", price: "35", description: "Espresso with silky milk and a chocolate finish." },
      { name: "Flat White", price: "34", description: "Short, strong, silky." },
    ],
  },
  {
    id: "signature",
    title: "Signature",
    note: "Only at Coupé. Ask the bar what’s seasonal.",
    items: [
      { name: "Coupé Latte", price: "38", description: "House blend, steamed milk, a little caramel.", tag: "HOUSE" },
      { name: "Iced Aren Latte", price: "35", description: "Palm sugar, double shot, over ice." },
      { name: "Pandan Cloud", price: "40", description: "Espresso under pandan cream.", tag: "SEASONAL" },
    ],
  },
  {
    id: "notcoffee",
    title: "Not coffee",
    note: "For the afternoon, or the friend who doesn’t.",
    items: [
      { name: "Matcha Latte", price: "38", description: "Ceremonial-grade matcha, oat or dairy." },
      { name: "Chocolate", price: "35", description: "Dark cocoa, steamed milk." },
      { name: "Lychee Tea", price: "30", description: "Black tea, lychee, over ice." },
    ],
  },
  {
    id: "plates",
    title: "Plates",
    note: "Small and big. Kitchen open till 22:00.",
    items: [
      { name: "Butter Croissant", price: "30", description: "Baked every morning." },
      { name: "Truffle Fries", price: "45", description: "Parmesan, truffle oil, aioli." },
      { name: "Nasi Goreng Coupé", price: "58", description: "Fried rice, fried egg, kerupuk." },
    ],
  },
];
