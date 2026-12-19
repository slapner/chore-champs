import type { Icon } from "../shared/contract.ts";

export const SEED_CHORES: { title: string; points: number; kind: "earn" | "deduct"; icon: Icon }[] = [
  { title: "Make bed", points: 10, kind: "earn", icon: "bed" },
  { title: "Feed the dog", points: 15, kind: "earn", icon: "dog" },
  { title: "Empty dishwasher", points: 20, kind: "earn", icon: "dishes" },
  { title: "Tidy room", points: 25, kind: "earn", icon: "broom" },
  { title: "Homework done", points: 30, kind: "earn", icon: "book" },
  { title: "Take out trash", points: 15, kind: "earn", icon: "trash" },
  { title: "Help with dinner", points: 25, kind: "earn", icon: "pot" },
  { title: "Kind act", points: 10, kind: "earn", icon: "heart" },
  { title: "Not listening", points: 10, kind: "deduct", icon: "alert" },
  { title: "Screen time over", points: 15, kind: "deduct", icon: "clock" },
];

export const SEED_REWARDS: { title: string; cost: number; icon: Icon }[] = [
  { title: "Pick movie night film", cost: 300, icon: "film" },
  { title: "Extra 30 min screen time", cost: 400, icon: "screen" },
  { title: "Ice cream trip", cost: 600, icon: "icecream" },
  { title: "Stay up late", cost: 750, icon: "moon" },
  { title: "New Lego set", cost: 2000, icon: "lego" },
];
