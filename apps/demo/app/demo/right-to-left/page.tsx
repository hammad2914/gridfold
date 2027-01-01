import type { Metadata } from 'next';
import { Buses } from './buses';

export const metadata: Metadata = {
  title: 'Right to left demo',
  description: 'A list of buses in Urdu, in a grid that runs from right to left. Switch the language and the whole grid turns around.',
};

export default function RightToLeftPage() {
  return <Buses />;
}
