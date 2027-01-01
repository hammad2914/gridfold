import type { Metadata } from 'next';
import { Timetable } from './timetable';

export const metadata: Metadata = {
  title: 'Timetable demo',
  description: 'A week of classes in which rows of the same day share one tall cell, whose name stays in view as you scroll.',
};

export default function TimetablePage() {
  return <Timetable />;
}
