"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Row = { id: string; title: string; edited: boolean };

export function ArticlePicker({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase().replace(/^art(icle|\.)?\s*/, "");
  const found = term
    ? rows
        .filter((r) => r.id.toLowerCase().startsWith(term) || r.title.toLowerCase().includes(term))
        .sort((a, b) => Number(b.id.toLowerCase() === term) - Number(a.id.toLowerCase() === term))
        .slice(0, 30)
    : rows.filter((r) => r.edited);
  return (
    <div className="max-w-3xl">
      <Label htmlFor="article-search">Find an Article</Label>
      <Input id="article-search" type="search" className="mt-1.5" placeholder="21A, or part of its title" value={q} onChange={(e) => setQ(e.target.value)} />
      <h2 className="mt-6 mb-2 text-sm font-medium text-muted-foreground">{term ? "Matches" : "Articles you have edited"}</h2>
      {found.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-muted-foreground">
          {term ? "No Article matches that." : "None yet. Search for an Article to change its explanation, memory trick or text."}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {found.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/constitution/${r.id}`} className="group flex items-center gap-4 px-4 py-3">
                <span className="w-14 shrink-0 font-semibold tabular-nums">{r.id}</span>
                <span className="min-w-0 flex-1 truncate group-hover:text-primary">{r.title}</span>
                {r.edited && <Badge variant="primary">Edited</Badge>}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
