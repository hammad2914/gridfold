/** What a small café that does not exist spends in a year, in whole dollars. */
export interface Cost {
  id: string;
  area: string;
  item: string;
  /** The most it may cost in a month. */
  limit: number;
  /** January to December. */
  months: number[];
}

/** Each cost, what it comes to in a usual month, and how much that moves up and down. */
const COSTS: [area: string, item: string, usual: number, moves: number][] = [
  ['Staff', 'Kitchen wages', 6200, 0.05],
  ['Staff', 'Counter wages', 5400, 0.08],
  ['Staff', 'Cleaning', 640, 0],
  ['Staff', 'Training', 120, 0.4],
  ['Food and drink', 'Coffee beans', 1850, 0.12],
  ['Food and drink', 'Milk', 920, 0.1],
  ['Food and drink', 'Bread and pastries', 1480, 0.1],
  ['Food and drink', 'Fruit and vegetables', 760, 0.18],
  ['Food and drink', 'Tea and juice', 410, 0.15],
  ['The building', 'Rent', 3200, 0],
  ['The building', 'Electricity', 540, 0.2],
  ['The building', 'Water', 130, 0.1],
  ['The building', 'Internet', 60, 0],
  ['The building', 'Repairs', 180, 0.6],
  ['Equipment', 'Cups and plates', 140, 0.5],
  ['Equipment', 'Coffee machine service', 160, 0],
  ['Equipment', 'Card reader', 75, 0.1],
  ['Finding guests', 'Flyers', 90, 0.4],
  ['Finding guests', 'Website', 45, 0],
  ['Finding guests', 'Tasting evenings', 220, 0.35],
];

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The same numbers on every visit, so the server and the browser draw the same page. */
export function makeCosts(): Cost[] {
  return COSTS.map(([area, item, usual, moves], row) => ({
    id: String(row + 1),
    area,
    item,
    limit: Math.ceil((usual * (1 + moves * 0.7)) / 10) * 10,
    months: MONTHS.map((_, month) => {
      const swing = Math.sin(row * 12.9898 + month * 78.233) * 43758.5453;
      return Math.round((usual * (1 + moves * ((swing - Math.floor(swing)) * 2 - 1))) / 5) * 5;
    }),
  }));
}
