import type { ServiceName, Ticket, TicketPriority, TicketStatus, SlaOutcome } from "@/lib/demo-data";

const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type ApiFailure = { message?: string; errors?: Record<string, string[]> };
export type ApiUser = { id: number; name: string; email: string; role: string; division_id: number | null };
export type ApiService = { id: number; name: ServiceName; slug: string; description: string; first_response_minutes: number; resolution_minutes: number };
type ApiTicket = {
  id: number;
  code: string;
  subject: string;
  description: string;
  location: string | null;
  status: string;
  priority: string;
  impact: string;
  urgency: string;
  first_response_due_at: string | null;
  resolution_due_at: string | null;
  first_responded_at: string | null;
  resolved_at: string | null;
  sla: { response: SlaOutcome; resolution: SlaOutcome; attention: Ticket["slaKind"] };
  paused_seconds: number;
  created_at: string;
  updated_at: string;
  service?: { id: number; name: ServiceName; slug: string };
  requester?: { id: number; name: string };
  assignee?: { id: number; name: string } | null;
};

async function csrfCookie() {
  const response = await fetch(`${apiBase}/sanctum/csrf-cookie`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Tidak dapat menyiapkan sesi aman.");
}

function csrfToken() {
  const cookie = document.cookie.split("; ").find((item) => item.startsWith("XSRF-TOKEN="));
  return cookie ? decodeURIComponent(cookie.slice("XSRF-TOKEN=".length)) : "";
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET" && !navigator.onLine) {
    throw new Error("Sambungkan kembali ke jaringan untuk mengirim perubahan.");
  }
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = csrfToken();
    if (token) headers.set("X-XSRF-TOKEN", token);
  }

  const response = await fetch(`${apiBase}${path}`, { ...init, method, headers, cache: "no-store", credentials: "include" });
  if (!response.ok) {
    const failure = await response.json().catch(() => ({})) as ApiFailure;
    const detail = failure.errors ? Object.values(failure.errors).flat()[0] : failure.message;
    throw new ApiError(response.status, detail || `Permintaan API gagal (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function localizedStatus(status: string): TicketStatus {
  if (status === "new" || status === "triaged" || status === "assigned") return "Baru";
  if (status === "waiting_requester") return "Menunggu karyawan";
  if (status === "needs_follow_up") return "Perlu tindak lanjut";
  if (status === "resolved") return "Menunggu konfirmasi";
  if (status === "closed") return "Ditutup";
  return "Dikerjakan";
}

function localizedPriority(priority: string): TicketPriority {
  if (priority === "high") return "Tinggi";
  if (priority === "low") return "Rendah";
  return "Sedang";
}

function relativeTime(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  return `${hours} jam lalu`;
}

export function toPortalTicket(ticket: ApiTicket): Ticket {
  const deadline = ticket.first_responded_at ? ticket.resolution_due_at : ticket.first_response_due_at;
  const remaining = !deadline
    ? 0
    : Math.floor((new Date(deadline).getTime() - Date.now()) / 60000);
  const status = localizedStatus(ticket.status);
  const slaKind = ticket.sla.attention;
  return {
    apiId: ticket.id,
    sla: { response: ticket.sla.response, resolution: ticket.sla.resolution },
    responseDue: ticket.first_response_due_at ?? undefined,
    hasPublicResponse: Boolean(ticket.first_responded_at),
    resolutionDue: ticket.resolution_due_at ?? undefined,
    requesterId: ticket.requester?.id,
    assigneeId: ticket.assignee?.id,
    serviceId: ticket.service?.id,
    id: ticket.code,
    subject: ticket.subject,
    service: ticket.service?.name ?? "IT Support",
    requester: ticket.requester?.name ?? "Pemohon",
    requesterInitials: (ticket.requester?.name ?? "P").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(),
    assignee: ticket.assignee?.name ?? "Belum ditugaskan",
    status,
    priority: localizedPriority(ticket.priority),
    updated: relativeTime(ticket.updated_at),
    awaitingConfirmation: ticket.status === "resolved",
    deadline: deadline ?? undefined,
    slaMinutes: remaining,
    slaLabel: status === "Ditutup" || status === "Menunggu konfirmasi" ? status : status === "Menunggu karyawan" ? "Dijeda" : !deadline ? "Belum ditetapkan" : remaining < 0 ? `Lewat ${Math.abs(remaining)} mnt` : `${remaining} mnt`,
    slaKind,
    slaTarget: ticket.first_responded_at ? "Target penyelesaian" : "Target respons",
    description: ticket.description,
    location: ticket.location ?? "Belum ditentukan",
  };
}

export async function signIn(email: string, password: string): Promise<ApiUser> {
  await csrfCookie();
  return apiRequest<ApiUser>("/api/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

export async function currentUser(): Promise<ApiUser> {
  return apiRequest<ApiUser>("/api/user");
}

export async function signOut() {
  const endSession = () => apiRequest("/api/logout", { method: "POST" });
  try {
    await endSession();
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) return;
    if (error.status !== 419) throw error;

    await csrfCookie();
    try {
      await endSession();
    } catch (retryError) {
      if (!(retryError instanceof ApiError) || retryError.status !== 401) throw retryError;
    }
  }
}

export async function getServiceCategories(): Promise<ApiService[]> {
  return apiRequest<ApiService[]>("/api/service-categories");
}

export type TicketQueue = {
  tickets: Ticket[];
  meta: { current_page: number; last_page: number; total: number; from: number | null; to: number | null };
  summary: { total: number; open: number; watch: number; breached: number; follow_up: number; confirmation: number };
  services: { id: number; name: string }[];
};

export async function getTickets(params: string, signal?: AbortSignal): Promise<TicketQueue> {
  const { data, ...rest } = await apiRequest<Omit<TicketQueue, "tickets"> & { data: ApiTicket[] }>(`/api/tickets?${params}`, { signal });
  return { ...rest, tickets: data.map(toPortalTicket) };
}

export const getAssignees = async (id: number) =>
  (await apiRequest<{ data: { id: number; name: string }[] }>(`/api/tickets/${id}/assignees`)).data;

export async function assignTicket(id: number, assigneeId: number) {
  const { data } = await apiRequest<{ data: ApiTicket }>(`/api/tickets/${id}/assignee`, {
    method: "PATCH", body: JSON.stringify({ assignee_id: assigneeId }),
  });
  return toPortalTicket(data);
}

export async function createApiTicket(input: {
  serviceCategoryId: number;
  subject: string;
  description: string;
  impact: string;
  urgency: string;
  location: string;
}): Promise<Ticket> {
  const response = await apiRequest<{ data: ApiTicket }>("/api/tickets", {
    method: "POST",
    body: JSON.stringify({
      service_category_id: input.serviceCategoryId,
      subject: input.subject,
      description: input.description,
      impact: input.impact,
      urgency: input.urgency,
      location: input.location,
    }),
  });
  return toPortalTicket(response.data);
}

export async function setApiTicketStatus(apiId: number, status: string): Promise<Ticket> {
  const response = await apiRequest<{ data: ApiTicket }>(`/api/tickets/${apiId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return toPortalTicket(response.data);
}

export type TicketActivity = {
  events: { type: string; created_at: string; from_status: string | null; to_status: string | null; actor: { name: string | null } }[];
  comments: { id: number; body: string; visibility: string; created_at: string; author: { name: string | null } }[];
};

export async function getTicketActivity(id: number) {
  const { data } = await apiRequest<{ data: ApiTicket & TicketActivity }>(`/api/tickets/${id}`);
  return { activity: { events: data.events, comments: data.comments }, ticket: toPortalTicket(data) };
}

export async function addTicketReply(id: number, body: string, visibility: string) {
  await apiRequest(`/api/tickets/${id}/comments`, { method: "POST", body: JSON.stringify({ body, visibility }) });
}

export type AdminServiceInput = { name: string; description: string; is_active: boolean; sla: Record<"low" | "normal" | "high", { first_response_minutes: number; resolution_minutes: number }> };
export type AdminService = ApiService & {
  is_active: boolean;
  tickets_count: number;
  division_users_count: number;
  sla_policies: ({ priority: keyof AdminServiceInput["sla"] } & AdminServiceInput["sla"]["low"])[];
};
export type ManagedRole = "employee" | "agent" | "supervisor";
export type AdminAccount = Omit<ApiUser, "role"> & { role: ManagedRole | "admin"; is_active: boolean };
export type AdminAccountInput = Pick<AdminAccount, "name" | "email" | "division_id" | "is_active"> & { role: ManagedRole; password?: string };

export const getAdminServices = () => apiRequest<{ services: AdminService[] }>("/api/admin/services");
export const getAdminAccounts = () => apiRequest<{ accounts: AdminAccount[] }>("/api/admin/accounts");

export function saveAdminService(data: AdminServiceInput, id?: number) {
  return apiRequest<{ service: AdminService }>(id ? `/api/admin/services/${id}` : "/api/admin/services", {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(data),
  });
}

export const setServiceActive = (id: number, active: boolean) =>
  apiRequest(`/api/admin/services/${id}/active`, { method: "PATCH", body: JSON.stringify({ is_active: active }) });
export const deleteAdminService = (id: number) => apiRequest<void>(`/api/admin/services/${id}`, { method: "DELETE" });

export function saveAdminAccount(data: AdminAccountInput, id?: number) {
  return apiRequest<AdminAccount>(id ? `/api/admin/accounts/${id}` : "/api/admin/accounts", {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(data),
  });
}

export type AdminAuditEntry = {
  id: number;
  actor_name: string;
  entity: "account" | "service";
  entity_name: string;
  action: "created" | "updated" | "deleted";
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  created_at: string;
};
export function getAdminAudit(page: number, entity: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page) });
  if (entity) params.set("entity", entity);
  return apiRequest<{ data: AdminAuditEntry[]; current_page: number; last_page: number }>(`/api/admin/audit?${params}`, { signal });
}

export const deleteAdminAccount = (id: number) => apiRequest<void>(`/api/admin/accounts/${id}`, { method: "DELETE" });
