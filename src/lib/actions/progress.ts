"use server";

import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";

const schema = z.object({ topicId: z.uuid(), completed: z.boolean() });

export async function setTopicCompleted(input: { topicId: string; completed: boolean }) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Invalid request." };

  const user = await getUser();
  if (!user) return { ok: false as const, error: "Please sign in to track progress." };

  try {
    await getDb()
      .insert(s.topicProgress)
      .values({ userId: user.id, topicId: parsed.data.topicId, completed: parsed.data.completed })
      .onConflictDoUpdate({
        target: [s.topicProgress.userId, s.topicProgress.topicId],
        set: { completed: parsed.data.completed, updatedAt: new Date() },
      });
  } catch (err) {
    console.error("setTopicCompleted failed", err);
    return { ok: false as const, error: "Couldn't save your progress. Please try again." };
  }
  await audit({
    action: parsed.data.completed ? "student.topic.complete" : "student.topic.uncomplete",
    target: { type: "topic", id: parsed.data.topicId },
    summary: parsed.data.completed ? "Marked a topic as done" : "Unmarked a topic",
  });
  return { ok: true as const };
}
