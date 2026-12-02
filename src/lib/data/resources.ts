import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { DELIVERABLE_COLUMNS, RESOURCE_COLUMNS } from "@/lib/resource-columns";
import type { Deliverable, Resource } from "@/lib/types";

export const listProjectResources = cache(async (projectId: string): Promise<Resource[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_resources")
    .select(RESOURCE_COLUMNS)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Resource[];
});

export const listDeliverables = cache(async (projectId: string): Promise<Deliverable[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_deliverables")
    .select(DELIVERABLE_COLUMNS)
    .eq("project_id", projectId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Deliverable[];
});
