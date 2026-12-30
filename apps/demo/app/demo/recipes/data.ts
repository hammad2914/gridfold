export const EFFORTS = ['Easy', 'Some work', 'For a weekend'] as const;

export interface Ingredient {
  name: string;
  amount: string;
}

export interface Recipe {
  id: string;
  name: string;
  course: string;
  from: string;
  minutes: number;
  serves: number;
  effort: (typeof EFFORTS)[number];
  vegetarian: boolean;
  ingredients: Ingredient[];
  steps: string[];
}

type Row = [name: string, course: string, from: string, minutes: number, serves: number, effort: 0 | 1 | 2, vegetarian: boolean, ingredients: string, steps: string];

/** Ingredients are written as `amount name`, with the amount before the colon. */
const ROWS: Row[] = [
  ['Tomato soup', 'Starter', 'Spain', 35, 4, 0, true, '1 kg:Ripe tomatoes|1:Onion|2 cloves:Garlic|3 tbsp:Olive oil|500 ml:Vegetable stock', 'Roast the tomatoes, onion and garlic with the oil until soft.|Add the stock and blend until smooth.|Warm through, and season to taste.'],
  ['Lentil curry', 'Main', 'India', 45, 4, 0, true, '300 g:Red lentils|400 ml:Coconut milk|1:Onion|2 tbsp:Curry paste|200 g:Spinach|1:Lime', 'Fry the onion, then stir in the curry paste.|Add the lentils, coconut milk and a glass of water. Simmer for 25 minutes.|Fold in the spinach and squeeze over the lime.'],
  ['Mushroom risotto', 'Main', 'Italy', 40, 2, 1, true, '200 g:Risotto rice|250 g:Mushrooms|1:Shallot|800 ml:Hot stock|50 g:Hard cheese|30 g:Butter', 'Brown the mushrooms and set them aside.|Toast the rice with the shallot, then add the stock a ladle at a time.|Stir in the butter, cheese and mushrooms, and rest for two minutes.'],
  ['Fish tacos', 'Main', 'Mexico', 30, 4, 0, false, '500 g:White fish|8:Small tortillas|¼:Red cabbage|1:Avocado|150 g:Yoghurt|2:Limes', 'Season the fish and fry it for three minutes a side.|Shred the cabbage and dress it with lime.|Warm the tortillas and let everyone build their own.'],
  ['Chicken pie', 'Main', 'United Kingdom', 95, 6, 1, false, '800 g:Chicken thighs|2:Leeks|300 ml:Stock|100 ml:Cream|1 sheet:Puff pastry|1:Egg', 'Cook the chicken and leeks in the stock until tender.|Stir in the cream and pour into a dish.|Cover with pastry, brush with egg and bake until golden.'],
  ['Flatbread', 'Side', 'Turkey', 80, 6, 0, true, '400 g:Flour|7 g:Dried yeast|250 ml:Warm water|2 tbsp:Olive oil|1 tsp:Salt', 'Mix everything and knead for eight minutes.|Leave to rise for an hour.|Roll out thin and cook in a hot dry pan.'],
  ['Rice noodle salad', 'Main', 'Vietnam', 25, 2, 0, true, '150 g:Rice noodles|1:Cucumber|2:Carrots|1 bunch:Mint|50 g:Peanuts|3 tbsp:Lime dressing', 'Soak the noodles and rinse them cold.|Cut the vegetables into thin strips.|Toss with the dressing and scatter over the peanuts.'],
  ['Beef stew', 'Main', 'France', 210, 6, 2, false, '1.2 kg:Stewing beef|4:Carrots|2:Onions|500 ml:Stock|2 tbsp:Tomato paste|3 sprigs:Thyme', 'Brown the beef in batches.|Soften the onions and carrots, then stir in the tomato paste.|Add the stock and thyme, and cook gently for three hours.'],
  ['Chickpea stew', 'Main', 'Morocco', 50, 4, 0, true, '2 tins:Chickpeas|1:Aubergine|1 tin:Tomatoes|1 tsp:Cumin|1 tsp:Cinnamon|80 g:Dried apricots', 'Fry the aubergine until brown.|Add the spices, then the tomatoes and chickpeas.|Simmer with the apricots for half an hour.'],
  ['Dumplings', 'Starter', 'China', 120, 4, 2, false, '300 g:Minced pork|40:Dumpling wrappers|200 g:Cabbage|3 cm:Ginger|2 tbsp:Soy sauce', 'Chop the cabbage finely, salt it and squeeze it dry.|Mix the filling and fold a spoonful into each wrapper.|Fry until crisp below, add a little water and steam under a lid.'],
  ['Potato gratin', 'Side', 'France', 90, 6, 1, true, '1.2 kg:Potatoes|400 ml:Cream|200 ml:Milk|1 clove:Garlic|80 g:Cheese', 'Slice the potatoes as thinly as you can.|Warm the cream and milk with the garlic, then layer it all in a dish.|Bake for 75 minutes with the cheese on top.'],
  ['Green shakshuka', 'Breakfast', 'Tunisia', 30, 2, 0, true, '4:Eggs|300 g:Spinach|1:Leek|100 g:Feta|1 tsp:Cumin', 'Soften the leek with the cumin, then wilt the spinach.|Make four hollows and crack in the eggs.|Cover until the whites are set, and crumble over the feta.'],
  ['Pancakes', 'Breakfast', 'Netherlands', 25, 4, 0, true, '250 g:Flour|500 ml:Milk|2:Eggs|1 pinch:Salt|30 g:Butter', 'Whisk the flour, eggs and half the milk smooth, then add the rest.|Rest the batter for ten minutes.|Fry thin pancakes in a little butter.'],
  ['Apple cake', 'Dessert', 'Germany', 75, 8, 1, true, '4:Apples|200 g:Flour|150 g:Sugar|150 g:Butter|3:Eggs|1 tsp:Cinnamon', 'Beat the butter and sugar, then the eggs, then fold in the flour.|Press the sliced apples into the top.|Dust with cinnamon and bake for 50 minutes.'],
  ['Mango sorbet', 'Dessert', 'Thailand', 260, 6, 0, true, '3:Ripe mangoes|120 g:Sugar|120 ml:Water|1:Lime', 'Boil the sugar and water to a syrup and let it cool.|Blend with the mango and lime.|Freeze for four hours, and stir it every hour.'],
  ['Cinnamon buns', 'Dessert', 'Sweden', 150, 12, 2, true, '500 g:Flour|250 ml:Milk|7 g:Dried yeast|100 g:Butter|90 g:Sugar|2 tbsp:Cinnamon', 'Make a soft dough and let it double in size.|Roll out, spread with butter, sugar and cinnamon, then roll up and slice.|Rise once more and bake for 12 minutes.'],
];

export const RECIPES: Recipe[] = ROWS.map(([name, course, from, minutes, serves, effort, vegetarian, ingredients, steps], row) => ({
  id: String(row + 1),
  name,
  course,
  from,
  minutes,
  serves,
  effort: EFFORTS[effort],
  vegetarian,
  ingredients: ingredients.split('|').map((line) => {
    const [amount, what] = line.split(':') as [string, string];
    return { amount, name: what };
  }),
  steps: steps.split('|'),
}));

/** 95 minutes as '1 h 35 min'. */
export function formatMinutes(value: unknown): string {
  if (typeof value !== 'number') return '';
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return [hours ? `${hours} h` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ');
}
