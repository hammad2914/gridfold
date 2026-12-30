import type { Metadata } from 'next';
import { Recipes } from './recipes';

export const metadata: Metadata = {
  title: 'Recipes demo',
  description: 'Recipes that open under their row, each with a grid of its own for the ingredients.',
};

export default function RecipesPage() {
  return <Recipes />;
}
