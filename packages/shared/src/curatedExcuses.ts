import type { DayKey } from "./types.js";

export interface CuratedExcuseItem {
  id: string;
  text: string;
  attribution: string;
  category: "midnight" | "work" | "study" | "morning" | "classic";
  roastReply: string;
}

/**
 * Hand-curated, pre-moderated Excuse of the Day catalog.
 * Replaces an unmoderated public Wall of Excuses to eliminate abuse/NSFW/doxxing moderation risk.
 */
export const CURATED_WALL_POLICY =
  "Public Wall of Excuses was intentionally replaced at launch with a hand-curated daily showcase so zero unmoderated text or PII is ever auto-published.";

export const CURATED_EXCUSES: readonly CuratedExcuseItem[] = [
  {
    id: "curated-01",
    text: "Checking if my friend replied to the reel I sent 4 days ago.",
    attribution: "Anonymous engineer, 11:48 PM",
    category: "midnight",
    roastReply: "They reacted with a skull emoji three days ago. Close the tab.",
  },
  {
    id: "curated-02",
    text: "Doing market research on short-form hook pacing.",
    attribution: "Indie hacker procrastinating landing page",
    category: "work",
    roastReply: "18 cooking videos in and still zero lines of copy written.",
  },
  {
    id: "curated-03",
    text: "Just resting my eyes between LeetCode mediums.",
    attribution: "CS undergrad, 1:15 AM",
    category: "study",
    roastReply: "Your eyeballs ran a 60-metre marathon. That is not rest.",
  },
  {
    id: "curated-04",
    text: "Need a 2-minute dopamine warm-up before opening Figma.",
    attribution: "Product designer at 10:03 AM",
    category: "morning",
    roastReply: "Warm-ups do not usually last 43 minutes.",
  },
  {
    id: "curated-05",
    text: "Looking for that one pasta tutorial I forgot to bookmark.",
    attribution: "Submitted via opt-in email, Sunday",
    category: "classic",
    roastReply: "You could have boiled water twice by now.",
  },
  {
    id: "curated-06",
    text: "Reading the comments to check if this productivity hack actually works.",
    attribution: "Anonymous PM, 3:20 PM",
    category: "work",
    roastReply: "The productivity hack is closing the comments.",
  },
  {
    id: "curated-07",
    text: "Only opening LinkedIn to celebrate my teammate's work anniversary.",
    attribution: "Anonymous recruiter, Tuesday",
    category: "work",
    roastReply: "One 'Congrats!' somehow became four founder essays.",
  },
  {
    id: "curated-08",
    text: "Debugging why a 2019 Reddit thread is not showing the solution.",
    attribution: "Backend dev via opt-in submission",
    category: "study",
    roastReply: "Stick to the thread URL. Step away from r/popular.",
  },
  {
    id: "curated-09",
    text: "Waiting for my coffee to cool down so I earned 3 shorts.",
    attribution: "Morning ritual, 8:40 AM",
    category: "morning",
    roastReply: "Your coffee is iced now.",
  },
  {
    id: "curated-10",
    text: "Just checking bookmarks on X to grab one thread link for notes.",
    attribution: "Researcher in single-permalink mode",
    category: "classic",
    roastReply: "Bookmarks saved you. Stay out of For You.",
  },
];

export function getCuratedExcuseOfDay(dayKey: DayKey): CuratedExcuseItem {
  let hash = 0;
  for (let i = 0; i < dayKey.length; i += 1) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0;
  }
  return CURATED_EXCUSES[hash % CURATED_EXCUSES.length]!;
}
