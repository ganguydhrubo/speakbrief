import type { Mission, TrackFile, TrackId } from '../../shared/content.ts';
import everyday from '../../content/missions/everyday.json';
import student from '../../content/missions/student.json';
import office from '../../content/missions/office.json';
import data from '../../content/missions/data.json';
import building from '../../content/missions/building.json';
import agents from '../../content/missions/agents.json';

// The lessons ship inside the app, so every one of them works with no network.
export const TRACKS = [everyday, student, office, data, building, agents] as unknown as TrackFile[];

export type Lesson = Mission & { track: TrackId };

export const LESSONS: Lesson[] = TRACKS.flatMap((t) => t.missions.map((m) => ({ ...m, track: t.track.id })));

const byId = new Map(LESSONS.map((l) => [l.id, l]));

export function lesson(id: string): Lesson | undefined {
  return byId.get(id);
}

export function nextLesson(id: string): Lesson | undefined {
  const i = LESSONS.findIndex((l) => l.id === id);
  return i >= 0 ? LESSONS[i + 1] : undefined;
}

export const FIRST_LESSON_ID = 'everyday-01';
