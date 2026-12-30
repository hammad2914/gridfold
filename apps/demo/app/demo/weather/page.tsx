import type { Metadata } from 'next';
import { Weather } from './weather';

export const metadata: Metadata = {
  title: 'Weather demo',
  description: 'Made-up weather readings that keep changing, in a grid that keeps itself in order.',
};

export default function WeatherPage() {
  return <Weather />;
}
