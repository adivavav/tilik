"use client";

import { Building2, History, Plus, Search, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { PasswordField } from "@/components/password-field";
import { AdminAudit } from "@/components/admin-audit";
import {
  deleteAdminAccount, deleteAdminService, getAdminAccounts, getAdminServices,
  saveAdminAccount, saveAdminService, setServiceActive,
  type AdminAccount, type AdminAccountInput, type AdminService, type AdminServiceInput, type ManagedRole,
} from "@/lib/api-client";

const roleNames = { employee: "Karyawan", agent: "Petugas", supervisor: "Supervisor", admin: "Admin" };
const priorities = [
  { key: "high", label: "Tinggi", response: 30, resolution: 240 },
  { key: "normal", label: "Sedang", response: 120, resolution: 480 },
  { key: "low", label: "Rendah", response: 240, resolution: 960 },
] as const;

type AdminData = { accounts: AdminAccount[]; services: AdminService[] };
type Editor = { kind: "account"; item?: AdminAccount } | { kind: "service"; item?: AdminService };

async function loadWorkspace(): Promise<AdminData> {
  const [{ accounts }, { services }] = await Promise.all([getAdminAccounts(), getAdminServices()]);
  return { accounts, services };
}

export function AdminConsole({ onServicesChanged }: { onServicesChanged: () => Promise<void> }) {
  const [tab, setTab] = useState<"accounts" | "services" | "audit">("accounts");
  const [data, setData] = useState<AdminData>();
  const [editor, setEditor] = useState<Editor>();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    loadWorkspace().then((workspace) => {
      if (active) setData(workspace);
    }).catch(() => {
      if (active) setError("Pengaturan gagal dimuat.");
    });
    return () => { active = false; };
  }, []);

  async function refresh() {
    setBusy(true);
    setError("");
    try {
      setData(await loadWorkspace());
    } catch {
      setError("Pengaturan gagal dimuat. Coba muat ulang daftar.");
    } finally {
      setBusy(false);
    }
  }

  async function change(action: () => Promise<unknown>, message: string, refreshServices = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setEditor(undefined);
      setNotice(message);
      try {
        setData(await loadWorkspace());
        if (refreshServices) await onServicesChanged();
      } catch {
        setError("Perubahan sudah disimpan, tetapi daftar belum bisa diperbarui. Muat ulang halaman.");
      }
    } catch (failure) {
      setError(failure instanceof Error && !failure.message.startsWith("validation.")
        ? failure.message : "Perubahan gagal disimpan. Periksa isian dan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function switchTab(next: typeof tab) {
    setTab(next);
    setEditor(undefined);
    setQuery("");
    setError("");
    setNotice("");
  }

  function openEditor(next: Editor) {
    setError("");
    setNotice("");
    setEditor(next);
  }

  const term = query.trim().toLocaleLowerCase("id-ID");
  const accounts = data?.accounts.filter((account) =>
    `${account.name} ${account.email} ${roleNames[account.role]}`.toLocaleLowerCase("id-ID").includes(term)) ?? [];
  const services = data?.services.filter((service) =>
    `${service.name} ${service.description}`.toLocaleLowerCase("id-ID").includes(term)) ?? [];
  const accountView = tab === "accounts";

  return <section className="settings-panel" aria-label="Administrasi Tilik">
    <nav className="settings-tabs" aria-label="Bagian pengaturan">
      <button type="button" aria-pressed={accountView} disabled={busy} onClick={() => switchTab("accounts")}><Users size={17} /> Akun karyawan</button>
      <button type="button" aria-pressed={tab === "services"} disabled={busy} onClick={() => switchTab("services")}><Building2 size={17} /> Layanan &amp; SLA</button>
      <button type="button" aria-pressed={tab === "audit"} disabled={busy} onClick={() => switchTab("audit")}><History size={17} /> Riwayat</button>
    </nav>
    {!editor && error && <p className="settings-feedback login-error" role="alert">{error}</p>}
    {notice && <p className="settings-feedback admin-success" role="status">{notice}</p>}
    {!data && tab !== "audit" && (error
      ? <div className="settings-body"><button type="button" className="secondary-button" disabled={busy} onClick={refresh}>Muat ulang daftar</button></div>
      : <p className="settings-body" role="status">Memuat pengaturan…</p>)}
    {data && editor?.kind === "account" && <AccountForm key={editor.item?.id ?? "new-account"}
      account={editor.item} services={data.services} busy={busy} error={error}
      onCancel={() => { setEditor(undefined); setError(""); }}
      onSave={(values) => change(() => saveAdminAccount(values, editor.item?.id), "Akun karyawan tersimpan.")} />}
    {data && editor?.kind === "service" && <ServiceForm key={editor.item?.id ?? "new-service"}
      service={editor.item} busy={busy} error={error}
      onCancel={() => { setEditor(undefined); setError(""); }}
      onSave={(values) => change(() => saveAdminService(values, editor.item?.id), "Layanan dan target SLA tersimpan.", true)} />}
    {tab === "audit" && <AdminAudit services={data?.services ?? []} />}
    {data && tab !== "audit" && !editor && <>
      <div className="settings-toolbar">
        <label className="search-box"><Search size={16} aria-hidden="true" /><span className="sr-only">{accountView ? "Cari akun" : "Cari layanan"}</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={accountView ? "Cari nama, email, atau peran" : "Cari layanan"} />
        </label>
        <button type="button" className="primary-button" disabled={busy} onClick={() => openEditor({ kind: accountView ? "account" : "service" })}>
          <Plus size={17} aria-hidden="true" />{accountView ? "Tambah akun" : "Tambah layanan"}
        </button>
      </div>
      {accountView ? <ul className="settings-list" aria-label="Daftar akun">
        {accounts.map((account) => {
          const team = data.services.find((service) => service.id === account.division_id);
          return <li className="settings-row" key={account.id}>
            <div className="settings-record"><strong>{account.name}</strong><span>{account.email}</span></div>
            <div className="settings-meta"><strong>{roleNames[account.role]}</strong><span>{team?.name ?? "—"}</span></div>
            <span className="settings-status" data-active={account.is_active}>{account.is_active ? "Aktif" : "Nonaktif"}</span>
            <div className="settings-actions">
              {account.role === "admin" ? <span className="settings-muted">Akun admin dilindungi</span> : <>
                <button type="button" className="secondary-button" aria-label={`Edit akun ${account.name}`} disabled={busy} onClick={() => openEditor({ kind: "account", item: account })}>Edit</button>
                {!account.is_active && <button type="button" className="text-button settings-delete" aria-label={`Hapus akun ${account.name}`} disabled={busy} onClick={() => {
                  if (window.confirm(`Hapus akun ${account.email} secara permanen?`)) {
                    void change(() => deleteAdminAccount(account.id), "Akun dihapus.");
                  }
                }}>Hapus</button>}
              </>}
            </div>
          </li>;
        })}
      </ul> : <ul className="settings-list" aria-label="Daftar layanan">
        {services.map((service) => <li className="settings-row" key={service.id}>
          <div className="settings-record"><strong>{service.name}</strong><span>{service.description}</span></div>
          <div className="settings-meta"><strong>{service.tickets_count} tiket</strong><span>{service.division_users_count} anggota tim</span></div>
          <span className="settings-status" data-active={service.is_active}>{service.is_active ? "Aktif" : "Nonaktif"}</span>
          <div className="settings-actions">
            <button type="button" className="secondary-button" aria-label={`Edit layanan ${service.name}`} disabled={busy} onClick={() => openEditor({ kind: "service", item: service })}>Edit</button>
            <button type="button" className="text-button" disabled={busy} aria-label={`${service.is_active ? "Nonaktifkan" : "Aktifkan"} layanan ${service.name}`} onClick={() => {
              if (service.is_active && !window.confirm(`Nonaktifkan ${service.name}? Karyawan tidak bisa mengajukan tiket baru ke layanan ini.`)) return;
              void change(() => setServiceActive(service.id, !service.is_active), service.is_active ? "Layanan dinonaktifkan." : "Layanan diaktifkan.", true);
            }}>{service.is_active ? "Nonaktifkan" : "Aktifkan"}</button>
            {!service.is_active && service.tickets_count === 0 && service.division_users_count === 0 &&
              <button type="button" className="text-button settings-delete" aria-label={`Hapus layanan ${service.name}`} disabled={busy} onClick={() => {
                if (window.confirm(`Hapus layanan ${service.name} beserta kebijakan SLA?`)) {
                  void change(() => deleteAdminService(service.id), "Layanan dihapus.", true);
                }
              }}>Hapus</button>}
          </div>
        </li>)}
      </ul>}
      {(accountView ? accounts : services).length === 0 && <p className="settings-body" role="status">
        {term ? "Tidak ada hasil yang cocok." : accountView ? "Belum ada akun karyawan." : "Belum ada layanan."}
      </p>}
      <p className="settings-footnote">{accountView
        ? "Nonaktifkan akun untuk mencabut akses. Akun dengan riwayat tiket tetap tersimpan."
        : "Layanan nonaktif hilang dari katalog. Tiket lama tetap bisa ditangani."}</p>
    </>}
  </section>;
}

function AccountForm({ account, services, busy, error, onCancel, onSave }: {
  account?: AdminAccount; services: AdminService[]; busy: boolean; error: string;
  onCancel: () => void; onSave: (values: AdminAccountInput) => Promise<void>;
}) {
  const [role, setRole] = useState<ManagedRole>(account?.role && account.role !== "admin" ? account.role : "employee");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    void onSave({
      name: String(form.get("name")),
      email: String(form.get("email")),
      role,
      division_id: role === "employee" ? null : Number(form.get("division")),
      is_active: form.get("active") === "yes",
      ...(password ? { password } : {}),
    });
  }
  return <form className="ticket-form settings-editor" onSubmit={submit}>
    <h2>{account ? "Edit akun" : "Tambah akun"}</h2>
    <div className="form-row">
      <label className="form-field">Nama lengkap<input name="name" autoComplete="off" required minLength={2} maxLength={255} defaultValue={account?.name} /></label>
      <label className="form-field">Email perusahaan<input name="email" type="email" autoComplete="off" required maxLength={255} defaultValue={account?.email} /></label>
    </div>
    <div className="form-row">
      <label className="form-field">Peran<select value={role} onChange={(event) => setRole(event.target.value as ManagedRole)}>
        <option value="employee">Karyawan</option><option value="agent">Petugas</option><option value="supervisor">Supervisor</option>
      </select></label>
      {role !== "employee" && <label className="form-field">Tim layanan<select name="division" required defaultValue={account?.division_id ?? ""}>
        <option value="">Pilih tim</option>
        {services.filter((service) => service.is_active || service.id === account?.division_id).map((service) =>
          <option key={service.id} value={service.id}>{service.name}{!service.is_active && " (nonaktif)"}</option>)}
      </select></label>}
    </div>
    <PasswordField label={account ? "Kata sandi baru" : "Kata sandi awal"} autoComplete="new-password" required={!account} minLength={12} maxLength={72} />
    <small className="settings-muted">{account ? "Kosongkan jika kata sandi tetap sama. Kata sandi baru minimal 12 karakter." : "Minimal 12 karakter."}</small>
    <label className="settings-check"><input type="checkbox" name="active" value="yes" defaultChecked={account?.is_active ?? true} /> Akun aktif</label>
    {error && <p className="login-error" role="alert">{error}</p>}
    <EditorActions busy={busy} onCancel={onCancel} />
  </form>;
}

function ServiceForm({ service, busy, error, onCancel, onSave }: {
  service?: AdminService; busy: boolean; error: string;
  onCancel: () => void; onSave: (values: AdminServiceInput) => Promise<void>;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const sla = Object.fromEntries(priorities.map(({ key }) => [key, {
      first_response_minutes: Number(form.get(`${key}-response`)),
      resolution_minutes: Number(form.get(`${key}-resolution`)),
    }])) as AdminServiceInput["sla"];
    void onSave({ name: String(form.get("name")), description: String(form.get("description")), is_active: service?.is_active ?? true, sla });
  }
  return <form className="ticket-form settings-editor" onSubmit={submit}>
    <h2>{service ? "Edit layanan dan SLA" : "Tambah layanan"}</h2>
    <label className="form-field">Nama layanan<input name="name" defaultValue={service?.name} required minLength={2} maxLength={80} /></label>
    <label className="form-field">Deskripsi<textarea name="description" defaultValue={service?.description} required minLength={5} maxLength={500} rows={3} /></label>
    <fieldset className="settings-sla">
      <legend>Target SLA dalam menit kerja</legend>
      {priorities.map(({ key, label, response, resolution }) => {
        const policy = service?.sla_policies.find((item) => item.priority === key);
        return <div className="settings-sla-row" key={key}>
          <strong>{label}</strong>
          <label className="form-field">Respons pertama<input name={`${key}-response`} type="number" min={1} max={10080} required defaultValue={policy?.first_response_minutes ?? response} aria-label={`Respons pertama prioritas ${label}`} /></label>
          <label className="form-field">Penyelesaian<input name={`${key}-resolution`} type="number" min={1} max={20160} required defaultValue={policy?.resolution_minutes ?? resolution} aria-label={`Penyelesaian prioritas ${label}`} /></label>
        </div>;
      })}
    </fieldset>
    {error && <p className="login-error" role="alert">{error}</p>}
    <EditorActions busy={busy} onCancel={onCancel} />
  </form>;
}

function EditorActions({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  return <div className="form-actions">
    <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>Batal</button>
    <button type="submit" className="primary-button" disabled={busy}>{busy ? "Menyimpan…" : "Simpan"}</button>
  </div>;
}
