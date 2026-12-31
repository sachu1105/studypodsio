import { formatDay } from "@/components/constitution/change-list";
import { SOURCE_URL, TEXT_AS_OF } from "@/lib/constitution";

export function SourceNote() {
  return (
    <p className="text-sm text-muted-foreground">
      The text follows the{" "}
      <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">
        Government of India&apos;s official edition
      </a>
      , as on {formatDay(TEXT_AS_OF)}. The explanations and memory tricks are ours, for study only. For legal use, check the official edition.
    </p>
  );
}
