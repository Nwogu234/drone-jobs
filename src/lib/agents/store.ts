import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentName } from "@/config/agents";

/** Database helpers shared by the Worker AI and the Manager AI. */

export type ActionStatus = "done" | "skipped" | "failed";
export type Severity = "info" | "warn" | "urgent";
export type FindingAbout = "worker_ai" | "human" | "site" | "business";

export interface AgentSetting {
  agent: AgentName;
  enabled: boolean;
  state: Record<string, unknown>;
  last_run_at: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface AgentAction {
  id: string;
  created_at: string;
  agent: AgentName;
  run_id: string | null;
  kind: string;
  status: ActionStatus;
  summary: string;
  detail: Record<string, unknown> | null;
}

export interface AgentFinding {
  id: string;
  created_at: string;
  key: string;
  severity: Severity;
  about: FindingAbout;
  title: string;
  body: string;
  assigned_to: string | null;
  status: "open" | "resolved";
  resolved_by: string | null;
  resolved_at: string | null;
}

export interface FindingInput {
  key: string;
  severity: Severity;
  about: FindingAbout;
  title: string;
  body?: string;
  assignedTo?: string | null;
}

export async function getSetting(supabase: SupabaseClient, agent: AgentName): Promise<AgentSetting | null> {
  const { data, error } = await supabase.from("agent_settings").select("*").eq("agent", agent).maybeSingle();
  if (error) throw new Error(`Agent tables are missing. Run supabase/ai-agents.sql in Supabase. (${error.message})`);
  return (data as AgentSetting | null) ?? null;
}

export async function saveState(
  supabase: SupabaseClient,
  agent: AgentName,
  state: Record<string, unknown>,
): Promise<void> {
  await supabase
    .from("agent_settings")
    .update({ state, last_run_at: new Date().toISOString() })
    .eq("agent", agent);
}

/** One step an agent took. Every action is logged so a person can check it. */
export class RunLog {
  readonly runId = crypto.randomUUID();
  readonly actions: Omit<AgentAction, "id" | "created_at" | "run_id">[] = [];

  constructor(
    private readonly supabase: SupabaseClient,
    readonly agent: AgentName,
  ) {}

  async add(kind: string, status: ActionStatus, summary: string, detail?: Record<string, unknown>): Promise<void> {
    const row = { agent: this.agent, kind, status, summary: summary.slice(0, 1000), detail: detail ?? null };
    this.actions.push(row);
    const { error } = await this.supabase.from("agent_actions").insert({ ...row, run_id: this.runId });
    if (error) console.error(`[agents] could not log ${kind}`, error.message);
  }
}

/**
 * Opens a finding unless the same problem is already open. Returns true when it is new.
 * Findings the Manager AI no longer sees are closed by closeMissingFindings.
 */
export async function openFinding(supabase: SupabaseClient, finding: FindingInput): Promise<boolean> {
  const { data: existing } = await supabase
    .from("agent_findings")
    .select("id")
    .eq("key", finding.key)
    .eq("status", "open")
    .maybeSingle();
  if (existing) {
    await supabase
      .from("agent_findings")
      .update({ severity: finding.severity, title: finding.title, body: finding.body ?? "" })
      .eq("id", existing.id);
    return false;
  }
  const { error } = await supabase.from("agent_findings").insert({
    key: finding.key,
    severity: finding.severity,
    about: finding.about,
    title: finding.title.slice(0, 300),
    body: (finding.body ?? "").slice(0, 4000),
    assigned_to: finding.assignedTo ?? null,
  });
  return !error;
}

/** Closes open findings (of the keys this run checks) whose problem has gone away. */
export async function closeMissingFindings(
  supabase: SupabaseClient,
  checkedPrefixes: string[],
  stillOpenKeys: Set<string>,
): Promise<number> {
  const { data } = await supabase.from("agent_findings").select("id, key").eq("status", "open");
  const gone = (data ?? []).filter(
    (f: { key: string }) => checkedPrefixes.some((p) => f.key.startsWith(p)) && !stillOpenKeys.has(f.key),
  );
  for (const f of gone) {
    await supabase
      .from("agent_findings")
      .update({ status: "resolved", resolved_by: "Manager AI (fixed)", resolved_at: new Date().toISOString() })
      .eq("id", f.id);
  }
  return gone.length;
}

export async function openFindings(supabase: SupabaseClient, assignedTo?: string): Promise<AgentFinding[]> {
  let query = supabase.from("agent_findings").select("*").eq("status", "open").order("created_at", { ascending: false });
  if (assignedTo) query = query.eq("assigned_to", assignedTo);
  const { data } = await query.limit(200);
  return (data ?? []) as AgentFinding[];
}
