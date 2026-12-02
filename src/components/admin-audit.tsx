"use client";

import { useEffect, useState } from "react";
import { getAdminAudit, type AdminAuditEntry, type AdminService } from "@/lib/api-client";

const actions = { created: "Ditambahkan", updated: "Diubah", deleted: "Dihapus" };
const labels: Record<string, string> = {
  name: "Nama", email: "Email", role: "Peran", division_id: "Tim", is_active: "Status",
  description: "Deskripsi", sla: "Target SLA", password_changed: "Kata sandi",
};
const roleLabels: Record<string, string> = { employee: "Karyawan", agent: "Petugas", supervisor: "Supervisor", admin: "Admin" };

function displayValue(key: string, value: unknown, services: AdminService[]): string {
  if (value === undefined || value === null) return "—";
  if (key === "password_changed") return "Diperbarui";
  if (key === "is_active") return value ? "Aktif" : "Nonaktif";
  if (key === "division_id") return services.find((service) => service.id === value)?.name ?? `Tim #${value}`;
  if (key === "role") return roleLabels[String(value)] ?? String(value);
  if (key === "sla" && typeof value === "object") {
    const policies = value as Record<string, { first_response_minutes: number; resolution_minutes: number }>;
    return (["high", "normal", "low"] as const).map((priority) => {
      const policy = policies[priority];
      const label = { high: "Tinggi", normal: "Sedang", low: "Rendah" }[priority];
      return policy ? `${label} · respons ${policy.first_response_minutes} mnt, selesai ${policy.resolution_minutes} mnt` : "";
    }).filter(Boolean).join("\n") || "—";
  }
  return String(value);
}

function Entry({ entry, services }: { entry: AdminAuditEntry; services: AdminService[] }) {
  const changes = Array.from(new Set([...Object.keys(entry.before), ...Object.keys(entry.after)]))
    .filter((key) => JSON.stringify(entry.before[key]) !== JSON.stringify(entry.after[key]));
  const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })
    .format(new Date(entry.created_at));
  return <li>
    <details className="audit-entry">
      <summary><strong>{entry.entity_name}</strong><span>{entry.entity === "account" ? "Akun" : "Layanan"} · {actions[entry.action]}</span><small>{entry.actor_name} · {date} WIB</small></summary>
      <dl>{changes.map((key) => <div key={key}>
        <dt>{labels[key] ?? key}</dt>
        <dd><small>Sebelum</small><span>{displayValue(key, entry.before[key], services)}</span></dd>
        <dd><small>Sesudah</small><span>{displayValue(key, entry.after[key], services)}</span></dd>
      </div>)}</dl>
    </details>
  </li>;
}

export function AdminAudit({ services }: { services: AdminService[] }) {
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; payload: Awaited<ReturnType<typeof getAdminAudit>> }>();
  const [failed, setFailed] = useState("");
  const key = `${entity}:${page}:${retry}`;

  useEffect(() => {
    const controller = new AbortController();
    getAdminAudit(page, entity, controller.signal).then((payload) => setResult({ key, payload }))
      .catch(() => { if (!controller.signal.aborted) setFailed(key); });
    return () => controller.abort();
  }, [key, page, entity]);

  const data = result?.key === key ? result.payload : undefined;
  return <section aria-label="Riwayat pengaturan">
    <div className="settings-toolbar">
      <label className="form-field">Jenis perubahan<select value={entity} onChange={(event) => { setEntity(event.target.value); setPage(1); }}>
        <option value="">Semua perubahan</option><option value="account">Akun</option><option value="service">Layanan &amp; SLA</option>
      </select></label>
    </div>
    {failed === key ? <div className="settings-body"><p role="status">Riwayat gagal dimuat.</p><button className="secondary-button" onClick={() => setRetry((value) => value + 1)}>Coba lagi</button></div>
      : !data ? <p className="settings-body" role="status">Memuat riwayat…</p>
        : !data.data.length ? <p className="settings-body">Belum ada perubahan yang tercatat.</p>
          : <ul className="settings-list">{data.data.map((entry) => <Entry key={entry.id} entry={entry} services={services} />)}</ul>}
    {data && data.last_page > 1 && <nav className="table-footer queue-pagination" aria-label="Halaman riwayat">
      <button className="secondary-button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Sebelumnya</button>
      <span>{data.current_page} / {data.last_page}</span>
      <button className="secondary-button" disabled={page >= data.last_page} onClick={() => setPage((value) => value + 1)}>Berikutnya</button>
    </nav>}
  </section>;
}
