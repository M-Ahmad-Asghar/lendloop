"use client";
import { api } from "@convex/_generated/api";
import { ToolForm } from "@/components/app/ToolForm";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, LoadingRegion, Skeleton } from "@/components/ui/Feedback";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

export function EditTool({ id }: { id: string }) {
  const today = useToday();
  const tool = useStableQuery(api.tools.get, { toolId: id, today }).data;
  if (tool === undefined) return <LoadingRegion label="Loading tool"><Skeleton className="h-[520px] rounded-panel" /></LoadingRegion>;
  if (!tool || !tool.isMine) {
    return <EmptyState title="You can't edit this tool" body="It may have been removed, or it belongs to someone else." action={<ButtonLink href="/listings">My listings</ButtonLink>} />;
  }
  return (
    <ToolForm
      toolId={tool._id}
      initial={{ name: tool.name, category: tool.category, condition: tool.condition, description: tool.description }}
    />
  );
}
