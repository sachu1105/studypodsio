"use client";

import { FileUp, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createTopicFileUpload, recordTopicFile } from "@/lib/actions/admin/content";
import { createClient } from "@/lib/supabase/client";

/** Uploads straight to Supabase Storage with a one-time signed URL (no size limits from the app server). */
export function PdfUpload({ topicId }: { topicId: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) return toast.error("Choose a PDF first.");
    const name = title.trim() || file.name.replace(/\.pdf$/i, "");
    setBusy(true);
    try {
      const start = await createTopicFileUpload({ topicId, fileName: file.name, size: file.size, type: file.type });
      if (!start.ok) return void toast.error(start.error);

      const { error } = await createClient()
        .storage.from("topic-files")
        .uploadToSignedUrl(start.path, start.token, file, { contentType: "application/pdf" });
      if (error) return void toast.error("Upload failed. Please try again.");

      const rec = await recordTopicFile({ topicId, path: start.path, title: name, size: file.size });
      if (!rec.ok) return void toast.error(rec.error);

      toast.success("PDF uploaded.");
      setTitle("");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="pdf-file">PDF file (max 25 MB)</Label>
        <input
          ref={fileRef}
          id="pdf-file"
          type="file"
          accept="application/pdf"
          className="block w-full text-sm file:mr-3 file:h-9 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:font-medium file:text-primary-soft-foreground"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pdf-title">Title</Label>
        <Input id="pdf-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Uses the file name if empty" />
      </div>
      <Button type="button" onClick={upload} disabled={busy} variant="soft">
        {busy ? <LoaderCircle className="animate-spin" /> : <FileUp />}
        {busy ? "Uploading…" : "Upload PDF"}
      </Button>
    </div>
  );
}
