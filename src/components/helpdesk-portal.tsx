"use client";

import {
  Activity,
  AlarmClock,
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock3,
  Filter,
  Laptop,
  LifeBuoy,
  Menu,
  Settings2,
  MessageSquareText,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  TicketCheck,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { type SlaOutcome, type Ticket, type TicketStatus } from "@/lib/demo-data";
import { ApiError, assignTicket, getAssignees, localizedStatus, setApiTicketStatus, createApiTicket, currentUser, getServiceCategories, getTickets, signIn, signOut, getTicketActivity, addTicketReply, type TicketActivity, type ApiService, type TicketQueue } from "@/lib/api-client";

import { AdminConsole } from "@/components/admin-console";
import { PasswordField } from "@/components/password-field";

type Section = "requests" | "queue" | "mine" | "services" | "sla" | "admin";
type StatusFilter = "Semua status" | TicketStatus;
type Attention = "all" | "watch" | "breached" | "follow_up" | "confirmation";
const statusBuckets = {
  "Baru": "new", "Dikerjakan": "working", "Menunggu karyawan": "waiting",
  "Perlu tindak lanjut": "follow_up", "Menunggu konfirmasi": "confirmation", "Ditutup": "closed",
} as const;

const sectionCopy: Record<Section, { title: string; description: string }> = {
  queue: { title: "Antrean layanan", description: "Pantau status tiket yang dapat Anda akses." },
  requests: { title: "Permintaan saya", description: "Buat tiket dan pantau balasan dari tim layanan." },
  mine: { title: "Pekerjaan saya", description: "Antrean tiket dari karyawan untuk divisi Anda." },
  services: { title: "Katalog layanan", description: "Jenis layanan dan target respons yang berlaku." },
  sla: { title: "Pemantauan SLA", description: "Tindak lanjuti tiket yang mendekati atau melewati tenggat." },
  admin: { title: "Pengaturan", description: "Kelola akun karyawan, tim layanan, dan target SLA." },
};

const serviceIcon = {
  "IT Support": Laptop,
  Fasilitas: Building2,
  Administrasi: BriefcaseBusiness,
};

function formatAge(minutes: number) {
  if (minutes < 0) return `Lewat ${Math.abs(minutes)} mnt`;
  if (minutes < 60) return `${minutes} mnt`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining ? `${hours} j ${remaining} mnt` : `${hours} jam`;
}

function StatusTag({ status }: { status: TicketStatus }) {
  const icon = (status === "Ditutup" || status === "Menunggu konfirmasi") ? <Check size={13} /> : status === "Menunggu karyawan" ? <MessageSquareText size={13} /> : status === "Baru" ? <Sparkles size={13} /> : <Activity size={13} />;
  return <span className={`status-tag status-${status.toLowerCase().replaceAll(" ", "-")}`}>{icon}{status}</span>;
}

function SlaLabel({ ticket }: { ticket: Ticket }) {
  return (
    <span className={`sla-label sla-${ticket.slaKind}`}>
      {ticket.slaKind === "breached" ? <AlarmClock size={14} /> : <Clock3 size={14} />}
      {ticket.deadline && !["Menunggu karyawan", "Menunggu konfirmasi", "Ditutup"].includes(ticket.status)
        ? `${ticket.slaKind === "breached" ? "Lewat · " : ""}${displayDate(ticket.deadline)}`
        : ticket.slaLabel}
    </span>
  );
}

function displayDate(date: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(date)) + " WIB";
}

function TilikMark() {
  return <span className="brand-icon tilik-mark" aria-hidden="true" />;
}

function Initials({ value, tone = "blue" }: { value: string; tone?: "blue" | "sand" | "slate" }) {
  return <span className={`initials initials-${tone}`} aria-hidden="true">{value}</span>;
}

export default function HelpdeskPortal() {

  const [wide, setWide] = useState(false);
  const [workFilter, setWorkFilter] = useState<"all" | "unassigned" | "assigned" | "waiting">("all");
  const [section, setSection] = useState<Section>("queue");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Semua status");
  const [serviceFilter, setServiceFilter] = useState("");
  const [catalog, setCatalog] = useState<ApiService[]>([]);
  const [slaFilter, setSlaFilter] = useState<Attention>("all");
  const [listPage, setListPage] = useState(1);
  const [queueData, setQueueData] = useState<{ key: string; data: TicketQueue }>();
  const [listFailure, setListFailure] = useState<{ key: string; message: string }>();
  const [revision, setRevision] = useState(0);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [apiState, setApiState] = useState<"connecting" | "signed-out" | "live">("connecting");
  const [currentUserName, setCurrentUserName] = useState("");
  const [currentUserRole, setCurrentUserRole] = useState("employee");
  const [userId, setUserId] = useState<number>();
  const [divisionId, setDivisionId] = useState<number | null>(null);

  const [signingOut, setSigningOut] = useState(false);
  const [apiBusy, setApiBusy] = useState(false);
  const [apiError, setApiError] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [createError, setCreateError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1350px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([currentUser(), getServiceCategories()])
      .then(([user, categories]) => {
        if (!active) return;
        setCurrentUserName(user.name);
        setCurrentUserRole(user.role);
        setUserId(user.id);
        setDivisionId(user.division_id);
        setCatalog(categories);
        setApiState("live");
      })
      .catch(() => {
        if (active) setApiState("signed-out");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedTicket && !createOpen) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (selectedTicket) setSelectedTicket(null);
      else if (createOpen) setCreateOpen(false);
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [createOpen, selectedTicket]);

  const params = new URLSearchParams({
    scope: section === "mine" ? "work" : section === "queue" && currentUserRole === "employee" ? "requests" : section,
    page: String(listPage),
    per_page: "20",
  });
  if (statusFilter !== "Semua status" && statusFilter !== "Selesai") params.set("bucket", statusBuckets[statusFilter]);
  if (serviceFilter) params.set("service_category_id", serviceFilter);
  if (query.trim()) params.set("q", query.trim());
  if (section === "mine") params.set("work", workFilter);
  if (section === "sla") params.set("attention", slaFilter);
  const listKey = params.toString();

  useEffect(() => {
    if (apiState !== "live" || section === "admin" || section === "services") return;
    let active = true;
    let controller = new AbortController();
    async function refresh() {
      controller.abort();
      controller = new AbortController();
      const signal = controller.signal;
      try {
        const data = await getTickets(listKey, signal);
        if (!active || signal.aborted) return;
        if (listPage > data.meta.last_page) {
          setListPage(data.meta.last_page);
          return;
        }
        setQueueData({ key: listKey, data });
        setListFailure(undefined);
      } catch (error) {
        if (!active || signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          setQueueData(undefined);
          setSelectedTicket(null);
          setApiError("Sesi berakhir. Silakan masuk lagi.");
          setApiState("signed-out");
          return;
        }
        setListFailure({ key: listKey, message: "Antrean gagal dimuat. Coba lagi." });
      }
    }
    const first = window.setTimeout(refresh, 220);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(first);
      window.clearInterval(poll);
    };
  }, [apiState, listKey, listPage, revision, section]);

  const list = queueData?.key === listKey ? queueData.data : undefined;
  const listError = listFailure?.key === listKey ? listFailure.message : "";
  const visibleTickets = list?.tickets ?? [];
  const summary = queueData?.data.summary;
  const atRiskCount = summary?.watch ?? 0;
  const breachedCount = summary?.breached ?? 0;
  const activeCount = summary?.open ?? 0;
  const followUpCount = summary?.follow_up ?? 0;
  const confirmationCount = summary?.confirmation ?? 0;
  const attentionCount = atRiskCount + breachedCount + followUpCount + confirmationCount;

  const page = section === "queue" && currentUserRole === "employee"
    ? { title: "Permintaan saya", description: "Pantau tiket yang Anda ajukan dan balasan dari tim layanan." }
    : sectionCopy[section];

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  }

  function changeSection(next: Section) {
    setSection(next);
    setListPage(1);
    setNotificationOpen(false);
    setWorkFilter("all");
    setSelectedTicket(null);
    setSlaFilter("all");
    setServiceFilter("");
    setQuery("");
    setStatusFilter("Semua status");
    setMobileMenuOpen(false);
  }

  function openAttention(filter: Attention) {
    changeSection("sla");
    setSlaFilter(filter);
  }

  function syncTicket(ticket: Ticket) {
    setSelectedTicket((current) => current?.id === ticket.id ? ticket : current);
    setRevision((value) => value + 1);
  }

  async function changeTicket(action: () => Promise<Ticket>, message: string) {
    if (ticketBusy) return;
    setTicketBusy(true);
    try {
      syncTicket(await action());
      showToast(message);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Pembaruan tiket gagal disimpan.");
    } finally {
      setTicketBusy(false);
    }
  }

  async function createTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (apiState !== "live" || apiBusy) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const subject = String(formData.get("subject") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const serviceCategoryId = Number(formData.get("service"));
    const impact = String(formData.get("impact") ?? "medium");
    const urgency = String(formData.get("urgency") ?? "medium");
    const location = String(formData.get("location") ?? "Kantor pusat").trim();
    setCreateError("");
    if ([...subject].length < 5) {
      setCreateError("Ringkasan harus berisi minimal 5 karakter.");
      form.querySelector<HTMLInputElement>('[name="subject"]')?.focus();
      return;
    }
    if ([...description].length < 10) {
      setCreateError("Deskripsi harus berisi minimal 10 karakter.");
      form.querySelector<HTMLTextAreaElement>('[name="description"]')?.focus();
      return;
    }
    if (!catalog.some((service) => service.id === serviceCategoryId)) {
      setCreateError("Layanan ini belum tersedia. Pilih layanan lain.");
      return;
    }
    setApiBusy(true);
    try {
      const saved = await createApiTicket({ serviceCategoryId, subject, description, impact, urgency, location });
      setRevision((value) => value + 1);
      changeSection(currentUserRole === "employee" ? "queue" : "requests");
      setCreateOpen(false);
      form.reset();
      showToast(`${saved.id} berhasil dikirim.`);
    } catch (error) {
      setCreateError(error instanceof Error && !/validation\./.test(error.message) && !(error instanceof TypeError) ? error.message : "Tiket gagal dikirim. Periksa isian dan coba lagi.");
    } finally {
      setApiBusy(false);
    }
  }

  async function leavePortal() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      setQueueData(undefined);
      setSelectedTicket(null);
      setCreateOpen(false);
      setNotificationOpen(false);
      setQuery("");
      setServiceFilter("");
      setApiError("");
      changeSection("queue");
      setApiState("signed-out");
    } catch (error) {
      showToast(error instanceof TypeError ? "Server tidak dapat dijangkau. Coba keluar lagi saat layanan tersedia." : "Sesi gagal diakhiri. Coba lagi.");
    } finally {
      setSigningOut(false);
    }
  }

  async function connectToApi(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (apiBusy) return;
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    setApiBusy(true);
    setApiError("");
    try {
      const user = await signIn(email, password);
      const categories = await getServiceCategories();
      setCurrentUserName(user.name);
      setCurrentUserRole(user.role);
        setUserId(user.id);
        setDivisionId(user.division_id);
      setCatalog(categories);
      setApiState("live");
      showToast("Sesi terhubung ke API Laravel.");
    } catch (error) {
      setApiError(error instanceof TypeError ? "Server login tidak dapat dijangkau. Coba lagi setelah layanan tersedia." : error instanceof Error ? error.message : "Tidak dapat masuk ke portal.");
    } finally {
      setApiBusy(false);
    }
  }

  if (apiState !== "live") {
    return <LoginModal busy={apiBusy || apiState === "connecting"} error={apiError} onSubmit={connectToApi} />;
  }

  function renderNav() {
    return (
      <nav className="side-nav" aria-label="Navigasi utama">
        <p className="nav-label">Meja layanan</p>
        <button className={`nav-item ${section === "queue" ? "nav-item-active" : ""}`} onClick={() => changeSection("queue")}>
          <ClipboardList size={18} strokeWidth={1.8} /><span>{currentUserRole === "employee" ? "Permintaan saya" : "Antrean tiket"}</span><span className="nav-count">{activeCount}</span>
        </button>
        {currentUserRole !== "employee" && <button className={`nav-item ${section === "mine" ? "nav-item-active" : ""}`} onClick={() => changeSection("mine")}>
          <TicketCheck size={18} strokeWidth={1.8} /><span>Pekerjaan saya</span>
        </button>}
        {currentUserRole !== "employee" && <button className={`nav-item ${section === "requests" ? "nav-item-active" : ""}`} onClick={() => changeSection("requests")}>
          <ClipboardList size={18} strokeWidth={1.8} /><span>Permintaan saya</span>
        </button>}
        <p className="nav-label nav-label-spaced">Layanan</p>
        <button className={`nav-item ${section === "services" ? "nav-item-active" : ""}`} onClick={() => changeSection("services")}>
          <LifeBuoy size={18} strokeWidth={1.8} /><span>Katalog layanan</span>
        </button>
        {currentUserRole === "admin" && <button className={`nav-item ${section === "admin" ? "nav-item-active" : ""}`} onClick={() => changeSection("admin")}><Settings2 size={18} /><span>Pengaturan</span></button>}
        {currentUserRole !== "employee" && <button className={`nav-item ${section === "sla" ? "nav-item-active" : ""}`} onClick={() => changeSection("sla")}>
          <AlarmClock size={18} strokeWidth={1.8} /><span>Pemantauan SLA</span>{breachedCount + atRiskCount > 0 && <span className="nav-alert-count">{breachedCount + atRiskCount}</span>}
        </button>}
        <div className="sidebar-spacer" />
        <div className="sidebar-rule" />
        <div className="team-card">
          <span className="team-mark"><ShieldCheck size={17} /></span>
          <span><strong>Tim layanan internal</strong><small>{catalog.length} layanan aktif</small></span>

        </div>
      </nav>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#main" aria-label="Portal layanan internal, ke halaman utama">
          <TilikMark /><span className="brand-copy"><strong>Tilik</strong><small>LAYANAN INTERNAL</small></span>
        </a>
        {renderNav()}
        <div className="sidebar-footer"><span className="secure-dot" /><span>Area kerja internal</span></div>
      </aside>

      {mobileMenuOpen && <button className="mobile-backdrop" aria-label="Tutup navigasi" onClick={() => setMobileMenuOpen(false)} />}
      <div inert={!mobileMenuOpen} className={`mobile-drawer ${mobileMenuOpen ? "mobile-drawer-open" : ""}`}>
        <div className="mobile-drawer-head"><span>Navigasi</span><button className="icon-button" aria-label="Tutup navigasi" onClick={() => setMobileMenuOpen(false)}><X size={18} /></button></div>
        {renderNav()}
      </div>

      <main className={wide && selectedTicket ? "main-panel with-ticket-panel" : "main-panel"} id="main">
        <header className="topbar">
          <button className="icon-button mobile-menu-trigger" aria-label="Buka navigasi" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)}><Menu size={19} /></button>
          <div className="breadcrumb"><strong>{page.title}</strong></div>
          <div className="topbar-actions">
            {section !== "admin" && section !== "services" && <label className="search-box"><Search size={16} /><span className="sr-only">Cari tiket</span><input value={query} onChange={(event) => { setQuery(event.target.value); setListPage(1); }} maxLength={120} placeholder="Cari tiket atau pemohon" /></label>}
            <div className="notification-wrap">
              <button className={`icon-button notification-button ${notificationOpen ? "icon-button-active" : ""}`} aria-label="Perlu perhatian" aria-expanded={notificationOpen} onClick={() => setNotificationOpen((open) => !open)}>
                <Bell size={18} />{attentionCount > 0 && <span className="notification-dot" />}
              </button>
              {notificationOpen && <div className="notification-popover">
                <div className="popover-heading"><strong>Perlu perhatian</strong><span>{attentionCount}</span></div>
                {attentionCount === 0 && <p>Belum ada tiket yang perlu ditindaklanjuti.</p>}
                {breachedCount > 0 && <button className="text-button" onClick={() => openAttention("breached")}>{breachedCount} melewati tenggat SLA</button>}
                {atRiskCount > 0 && <button className="text-button" onClick={() => openAttention("watch")}>{atRiskCount} mendekati tenggat SLA</button>}
                {followUpCount > 0 && <button className="text-button" onClick={() => openAttention("follow_up")}>{followUpCount} perlu tindak lanjut tim</button>}
                {confirmationCount > 0 && <button className="text-button" onClick={() => openAttention("confirmation")}>{confirmationCount} menunggu konfirmasi Anda</button>}
              </div>}
            </div>
            <span className="topbar-divider" />
            <div className="user-identity"><Initials value={currentUserName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()} /><span><strong>{currentUserName}</strong><small>{currentUserRole === "admin" ? "Admin" : currentUserRole === "employee" ? "Pemohon" : catalog.find((service) => service.id === divisionId)?.name ?? "Petugas layanan"}</small></span><button className="text-button" onClick={leavePortal} disabled={signingOut}>{signingOut ? "Keluar…" : "Keluar"}</button></div>
          </div>
        </header>

        <div className="content-wrap">

          <section className="page-heading">
            <div>
              <h1>{section === "sla" && slaFilter === "confirmation" ? "Menunggu konfirmasi Anda" : section === "sla" && slaFilter === "follow_up" ? "Perlu tindak lanjut tim" : page.title}</h1>
              <p>{section === "sla" && slaFilter === "confirmation" ? "Periksa solusi dan konfirmasi jika masalah sudah selesai." : section === "sla" && slaFilter === "follow_up" ? "Tiket yang mendapat balasan atau dibuka kembali oleh pemohon." : page.description}</p>
            </div>
            {(section === "requests" || (section === "queue" && currentUserRole === "employee")) &&
              (catalog.length > 0
                ? <button className="primary-button" onClick={() => { setCreateError(""); setCreateOpen(true); }}><Plus size={17} />Buat tiket</button>
                : <p>Belum ada layanan aktif.</p>)}
          </section>

          {section === "admin" ? currentUserRole === "admin" && <AdminConsole onServicesChanged={async () => {
            setCatalog(await getServiceCategories());
          }} /> : <>{section !== "services" && section !== "requests" && <section className="workspace-metrics" aria-label="Ringkasan tiket">
            <button className="workspace-metric metric-active" aria-pressed={section === "queue" && statusFilter === "Semua status"} onClick={() => changeSection("queue")}>
              <span className="workspace-metric-icon"><ClipboardList size={18} /></span>
              <span className="workspace-metric-text"><strong>{summary?.total ?? "—"}</strong><span>Semua tiket</span></span>
              <ArrowRight className="workspace-metric-arrow" size={16} />
            </button>
            <button className="workspace-metric metric-due" aria-pressed={section === "sla" && slaFilter === "watch"} onClick={() => openAttention("watch")}>
              <span className="workspace-metric-icon"><Clock3 size={18} /></span>
              <span className="workspace-metric-text"><strong>{atRiskCount}</strong><span>Mendekati tenggat</span></span>
              <ArrowRight className="workspace-metric-arrow" size={16} />
            </button>
            <button className="workspace-metric metric-late" aria-pressed={section === "sla" && slaFilter === "breached"} onClick={() => openAttention("breached")}>
              <span className="workspace-metric-icon"><AlarmClock size={18} /></span>
              <span className="workspace-metric-text"><strong>{breachedCount}</strong><span>Melewati tenggat</span></span>
              <ArrowRight className="workspace-metric-arrow" size={16} />
            </button>
          </section>}

          {section === "services" ? (
            <section className="service-view">
              <div className="section-heading-row"><div><h2>Jenis layanan</h2><p>Target SLA untuk prioritas Sedang, dihitung dalam jam kerja.</p></div><span className="quiet-count">{catalog.length} layanan</span></div>
              <div className="service-list">{catalog.map((service) => {
                const Icon = serviceIcon[service.name as keyof typeof serviceIcon] ?? LifeBuoy;
                return <article className="service-row" key={service.name}><span className="service-icon"><Icon size={19} /></span><div className="service-description"><h3>{service.name}</h3><p>{service.description}</p></div><div className="service-target"><small>Respons pertama</small><strong>{formatAge(service.first_response_minutes)}</strong></div><div className="service-target"><small>Penyelesaian</small><strong>{formatAge(service.resolution_minutes)}</strong></div><button className="icon-button service-open" aria-label={`Lihat tiket ${service.name}`} onClick={() => { changeSection("queue"); setServiceFilter(String(service.id)); }}> <ArrowRight size={17} /></button></article>;
              })}</div>
              <div className="service-footnote"><CircleHelp size={15} /><span>Target dapat berubah sesuai prioritas dan kalender kerja.</span></div>
            </section>
          ) : (
            <>

              <section className="ticket-section">
                {section === "mine" && <div className="work-filters" role="group" aria-label="Filter pekerjaan">
                  {([["all", "Semua"], ["unassigned", "Belum diambil"], ["assigned", "Saya tangani"], ["waiting", "Menunggu karyawan"]] as const).map(([value, label]) => <button type="button" className="secondary-button" key={value} aria-pressed={workFilter === value} onClick={() => { setWorkFilter(value); setListPage(1); }}>{label}</button>)}
                </div>}
                <div className="table-toolbar">
                  <div className="table-tabs" role="group" aria-label="Filter tiket berdasarkan status">
                    {(["Semua status", ...Object.keys(statusBuckets)] as StatusFilter[]).map((status) => <button key={status} type="button" aria-pressed={statusFilter === status} className={`table-tab ${statusFilter === status ? "table-tab-active" : ""}`} onClick={() => { setStatusFilter(status); setListPage(1); }}>{status}{status === "Semua status" && <span>{list?.meta.total ?? "—"}</span>}</button>)}
                  </div>
                  <label className="filter-select"><Filter size={15} /><span className="sr-only">Filter layanan</span><select value={serviceFilter} onChange={(event) => { setServiceFilter(event.target.value); setListPage(1); }}>
                    <option value="">Semua layanan</option>{(queueData?.data.services ?? catalog).map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
                  </select><ChevronDown size={14} /></label>
                </div>

                <div className="ticket-table-wrap">
                  <table role="table" className="ticket-table" aria-label="Daftar tiket">
                    <thead><tr><th scope="col" className="ticket-number-col">ID tiket</th><th scope="col">Permintaan</th><th scope="col">Layanan</th><th scope="col">Pemohon</th><th scope="col">Status</th><th scope="col">Tenggat SLA</th><th scope="col"><span className="sr-only">Buka</span></th></tr></thead>
                    <tbody role="rowgroup">
                      {visibleTickets.map((ticket) => {
                        const Icon = serviceIcon[ticket.service as keyof typeof serviceIcon] ?? LifeBuoy;
                        return <tr role="row" key={ticket.id} onClick={() => setSelectedTicket(ticket)} className="ticket-row" tabIndex={0} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setSelectedTicket(ticket); } }}>
                          <td><span className="ticket-id" title={ticket.id}>{ticket.id}</span><span className={`priority-mark priority-${ticket.priority.toLowerCase()}`}><span />{ticket.priority}</span></td>
                          <td><button className="subject-button" onClick={(event) => { event.stopPropagation(); setSelectedTicket(ticket); }}>{ticket.subject}</button><small className="updated-copy">Diperbarui {ticket.updated}</small></td>
                          <td className="ticket-service"><span className="service-cell"><Icon size={15} /><span>{ticket.service}</span></span></td>
                          <td className="ticket-requester"><span className="requester-cell"><Initials value={ticket.requesterInitials} tone="sand" /><span>{ticket.requester}</span></span></td>
                          <td className="ticket-status"><StatusTag status={ticket.status} /></td>
                          <td className="ticket-deadline"><SlaLabel ticket={ticket} /></td>
                          <td><button className="row-open" aria-label={`Buka ${ticket.id}`} onClick={(event) => { event.stopPropagation(); setSelectedTicket(ticket); }}><ArrowRight size={16} /></button></td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                  {listError && <div className="empty-state" role="status"><strong>{listError}</strong><button className="secondary-button" onClick={() => setRevision((value) => value + 1)}>Coba lagi</button></div>}
                  {!list && !listError && <p className="queue-loading" role="status">Memuat tiket…</p>}
                  {list && !listError && visibleTickets.length === 0 && <div className="empty-state"><span className="empty-icon"><Search size={20} /></span>
                    <strong>{query || serviceFilter || statusFilter !== "Semua status" ? "Tidak ada tiket yang cocok" : "Tidak ada tiket di daftar ini"}</strong>
                    {(query || serviceFilter || statusFilter !== "Semua status") && <button className="text-button" onClick={() => { setQuery(""); setServiceFilter(""); setStatusFilter("Semua status"); setListPage(1); }}>Bersihkan filter</button>}
                  </div>}
                </div>
                {list && <div className="table-footer queue-pagination">
                  <span>{list.meta.total ? `${list.meta.from}–${list.meta.to} dari ${list.meta.total} tiket` : "0 tiket"}</span>
                  {list.meta.last_page > 1 && <nav aria-label="Halaman tiket">
                    <button type="button" className="secondary-button" disabled={listPage <= 1} onClick={() => setListPage((value) => value - 1)}>Sebelumnya</button>
                    <span aria-live="polite">{list.meta.current_page} / {list.meta.last_page}</span>
                    <button type="button" className="secondary-button" disabled={listPage >= list.meta.last_page} onClick={() => setListPage((value) => value + 1)}>Berikutnya</button>
                  </nav>}
                </div>}
              </section>

            </>
          )}</>}
        </div>
      </main>


      {selectedTicket?.apiId && <TicketPanel
        compact={!wide} isRequester={selectedTicket.requesterId === userId} ticket={selectedTicket} busy={ticketBusy}
        canManage={currentUserRole === "admin" || (currentUserRole !== "employee" && selectedTicket.serviceId === divisionId)}
        canAssign={currentUserRole === "admin" || (currentUserRole === "supervisor" && selectedTicket.serviceId === divisionId)}
        onClose={() => setSelectedTicket(null)}
        onUpdate={(status) => { const id = selectedTicket.apiId; if (id) void changeTicket(() => setApiTicketStatus(id, status), "Status tiket diperbarui."); }}
        onAssign={(assignee) => { const id = selectedTicket.apiId; if (id) void changeTicket(() => assignTicket(id, assignee), "Penanggung jawab diperbarui."); }}
        onRefresh={syncTicket}
      />}
      {createOpen && <CreateTicketModal catalog={catalog} busy={apiBusy} error={createError} onClose={() => setCreateOpen(false)} onSubmit={createTicket} />}
      {toast && <div className="toast" role="status"><CheckCircle2 size={17} />{toast}<button className="icon-button toast-close" aria-label="Tutup pesan" onClick={() => setToast("")}><X size={15} /></button></div>}
    </div>
  );
}

const outcomeLabels: Record<SlaOutcome, string> = {
  met: "Tercapai", missed: "Terlewati", paused: "Dijeda", pending: "Berjalan",
  unavailable: "Belum ditetapkan", unrecorded: "Respons belum tercatat",
};

function TicketPanel({ compact, isRequester, ticket, busy, canManage, canAssign, onClose, onUpdate, onAssign, onRefresh }: {
  compact: boolean; isRequester: boolean; ticket: Ticket; busy: boolean; canManage: boolean; canAssign: boolean;
  onClose: () => void; onUpdate: (status: string) => void; onAssign: (assignee: number) => void; onRefresh: (ticket: Ticket) => void;
}) {
  const closed = ticket.status === "Ditutup";
  const confirming = ticket.status === "Menunggu konfirmasi";
  const waiting = ticket.status === "Menunggu karyawan";
  const isWorking = ticket.status === "Dikerjakan";
  const nextAction = closed ? "Tiket sudah ditutup" : confirming ? `${ticket.requester} perlu mengonfirmasi solusi`
    : waiting ? `${ticket.requester} perlu membalas`
      : `${ticket.assigneeId ? ticket.assignee : ticket.service} perlu menindaklanjuti`;

  return <div className={compact ? "modal-layer" : "ticket-sidecar"} role="presentation"
    onMouseDown={(event) => { if (compact && event.target === event.currentTarget) onClose(); }}>
    <aside className="detail-panel" role={compact ? "dialog" : "complementary"} aria-modal={compact || undefined} aria-labelledby="ticket-detail-title">
      <div className="detail-topline"><span className="detail-id">{ticket.id}</span><button className="icon-button" aria-label="Tutup detail tiket" onClick={onClose}><X size={18} /></button></div>
      <div className="detail-heading">
        <div className="detail-service">{ticket.service}<span className="detail-dot">·</span><span className={`priority-text priority-text-${ticket.priority.toLowerCase()}`}>{ticket.priority}</span></div>
        <h2 id="ticket-detail-title">{ticket.subject}</h2><p>Dibuat oleh {ticket.requester} · {ticket.location}</p>
      </div>
      <p className="ticket-next"><strong>Tindak lanjut</strong><span>{nextAction}</span></p>
      {ticket.sla && <div className="ticket-sla-results" aria-label="Hasil SLA">
        {([[ "Respons pertama", ticket.sla.response, ticket.responseDue ], ["Penyelesaian", ticket.sla.resolution, ticket.resolutionDue ]] as const).map(([label, outcome, due]) =>
          <div key={label}><strong>{label}</strong><span data-outcome={outcome}>{outcomeLabels[outcome]}</span>{due && <small>Target {displayDate(due)}</small>}</div>)}
      </div>}
      <div className="detail-section"><div className="detail-section-title"><span>RINGKASAN</span><StatusTag status={ticket.status} /></div><p className="detail-description">{ticket.description}</p></div>
      <div className="detail-section">
        <h3>Penanggung jawab</h3><p>{ticket.assignee}</p>
        {canAssign && !closed && !confirming && ticket.apiId &&
          <AssignmentForm key={`${ticket.apiId}-${ticket.assigneeId ?? "open"}`} id={ticket.apiId} current={ticket.assigneeId} busy={busy} onAssign={onAssign} />}
      </div>
      {ticket.apiId && <TicketActivityPanel key={ticket.apiId} id={ticket.apiId} status={ticket.status} assigneeId={ticket.assigneeId} canManage={canManage && !isRequester} onRefresh={onRefresh} />}
      <div className="detail-actions">
        {isRequester && confirming && <>
          <button type="button" className="secondary-button" disabled={busy} onClick={() => onUpdate("needs_follow_up")}>Masalah masih terjadi</button>
          <button type="button" className="primary-button" disabled={busy} onClick={() => onUpdate("closed")}><Check size={16} />Konfirmasi selesai</button>
        </>}
        {canManage && isWorking && ticket.assigneeId && !ticket.hasPublicResponse &&
          <p>Kirim balasan publik sebelum meminta informasi atau mengajukan solusi.</p>}
        {canManage && !closed && !confirming && (
          isWorking && ticket.assigneeId ? <>
            <button type="button" className="secondary-button" disabled={busy || !ticket.hasPublicResponse} onClick={() => onUpdate("waiting_requester")}>Tunggu balasan</button>
            <button type="button" className="primary-button" disabled={busy || !ticket.hasPublicResponse} onClick={() => onUpdate("resolved")}>Ajukan solusi</button>
          </> :
            <button type="button" className="primary-button" disabled={busy} onClick={() => onUpdate("in_progress")}>
              {waiting || ticket.status === "Perlu tindak lanjut" ? "Lanjutkan pekerjaan" : isWorking ? "Ambil tiket" : "Mulai kerjakan"}
            </button>
        )}
      </div>
    </aside>
  </div>;
}

function AssignmentForm({ id, current, busy, onAssign }: { id: number; current?: number; busy: boolean; onAssign: (id: number) => void }) {
  const [people, setPeople] = useState<{ id: number; name: string }[]>();
  const [error, setError] = useState("");
  const [choice, setChoice] = useState("");
  useEffect(() => {
    let active = true;
    getAssignees(id).then((result) => { if (active) setPeople(result); })
      .catch(() => { if (active) setError("Daftar petugas gagal dimuat."); });
    return () => { active = false; };
  }, [id]);

  if (error) return <p role="status">{error}</p>;
  if (!people) return <p role="status">Memuat petugas…</p>;
  const options = people.filter((person) => person.id !== current);
  if (!options.length) return <p>Tidak ada petugas aktif lain di tim ini.</p>;

  return <form className="ticket-form assignment-form" onSubmit={(event) => { event.preventDefault(); if (choice) onAssign(Number(choice)); }}>
    <label className="form-field">Petugas aktif<select value={choice} required onChange={(event) => setChoice(event.target.value)}>
      <option value="">Pilih petugas</option>
      {options.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
    </select></label>
    <button type="submit" className="secondary-button" disabled={!choice || busy}>{current ? "Alihkan tiket" : "Tugaskan tiket"}</button>
  </form>;
}

function CreateTicketModal({ catalog, busy, error, onClose, onSubmit }: { catalog: ApiService[]; busy: boolean; error: string; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <div className="modal-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-ticket-title">
    <div className="modal-heading"><span className="modal-title-mark"><Plus size={18} /></span><div><h2 id="create-ticket-title">Buat tiket layanan</h2><p>Jelaskan kebutuhan agar tim yang tepat dapat membantu.</p></div><button className="icon-button modal-close" aria-label="Tutup formulir" onClick={onClose}><X size={18} /></button></div>
    <form className="ticket-form" onSubmit={onSubmit}>
      <label className="form-field"><span>Jenis layanan</span><select name="service" required defaultValue=""><option value="" disabled>Pilih layanan</option>{catalog.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
      <label className="form-field"><span>Ringkasan permintaan</span><input name="subject" required minLength={5} maxLength={120} aria-describedby="ticket-subject-hint" placeholder="Contoh: Akses aplikasi tidak tersedia" /><small id="ticket-subject-hint">Minimal 5 karakter.</small></label>
      <label className="form-field"><span>Jelaskan masalah atau kebutuhan</span><textarea name="description" required minLength={10} maxLength={4000} aria-describedby="ticket-description-hint" rows={4} placeholder="Contoh: Lampu ruang rapat berkedip sejak pagi." /><small id="ticket-description-hint">Minimal 10 karakter. Sebutkan apa yang terjadi atau bantuan yang Anda butuhkan.</small></label>
      <div className="form-row"><label className="form-field"><span>Dampak pekerjaan</span><select name="impact" defaultValue="medium"><option value="low">Rendah</option><option value="medium">Sedang</option><option value="high">Tinggi</option></select></label><label className="form-field"><span>Urgensi</span><select name="urgency" defaultValue="medium"><option value="low">Rendah</option><option value="medium">Sedang</option><option value="high">Tinggi</option></select></label></div>
      <label className="form-field"><span>Lokasi</span><input name="location" maxLength={120} placeholder="Kantor atau ruang kerja" /></label>
      {error && <p className="login-error" role="alert">{error}</p>}
      <p className="form-note"><ShieldCheck size={14} />Jangan masukkan kata sandi, kode verifikasi, atau data pribadi sensitif.</p>
      <div className="form-actions"><button type="button" className="secondary-button" onClick={onClose}>Batal</button><button type="submit" className="primary-button" disabled={busy}><Send size={15} />{busy ? "Mengirim…" : "Kirim tiket"}</button></div>
    </form>
  </section></div>;
}

function LoginModal({ busy, error, onSubmit }: { busy: boolean; error: string; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <main className="modal-layer login-layer"><section className="create-modal login-modal" aria-labelledby="login-title">
    <div className="modal-heading"><TilikMark /><div><h2 id="login-title">Masuk ke Tilik</h2><p>Masuk dengan akun perusahaan untuk membuat atau menangani tiket.</p></div></div>
    <form className="ticket-form" onSubmit={onSubmit}>
      <label className="form-field"><span>Email perusahaan</span><input name="email" type="email" autoComplete="username" required maxLength={255} /></label>
      <PasswordField label="Kata sandi" autoComplete="current-password" required maxLength={255} />
      {error && <p className="login-error" role="alert">{error}</p>}
      <div className="form-actions"><button type="submit" className="primary-button" disabled={busy}>{busy ? "Menghubungkan…" : "Masuk"}</button></div>
    </form>
  </section></main>;
}

function TicketActivityPanel({ id, status, assigneeId, canManage, onRefresh }: { id: number; status: TicketStatus; assigneeId?: number; canManage: boolean; onRefresh: (ticket: Ticket) => void }) {
  const [activity, setActivity] = useState<TicketActivity>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getTicketActivity(id).then(({ activity }) => {
      if (active) setActivity(activity);
    }).catch(() => {
      if (active) setError("Riwayat tiket gagal dimuat.");
    });
    return () => { active = false; };
  }, [id, status, assigneeId]);

  async function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = String(data.get("body") ?? "").trim();
    if (!body || busy) return;
    setBusy(true);
    setError("");
    try {
      await addTicketReply(id, body, String(data.get("visibility") ?? "public"));
      form.reset();
      const { activity, ticket } = await getTicketActivity(id);
      setActivity(activity);
      onRefresh(ticket);
    } catch {
      setError("Balasan atau riwayat gagal dimuat. Periksa riwayat sebelum mengirim ulang.");
    } finally {
      setBusy(false);
    }
  }

  const labels: Record<string, string> = { created: "Tiket dibuat", status_changed: "Status diperbarui", assigned: "Penanggung jawab diperbarui", assignment_released: "Tiket kembali ke antrean tim", public_reply: "Balasan dikirim" };
  return <section className="detail-section">
    <h3>Riwayat dan balasan</h3>
    {error && <p role="alert">{error}</p>}
    {!activity && !error && <p>Memuat riwayat…</p>}
    <ul>{activity?.events.map((event, index) => <li key={index}>{event.type === "status_changed" && event.to_status ? `Status menjadi ${localizedStatus(event.to_status)}` : labels[event.type] ?? "Tiket diperbarui"} · {event.actor.name ?? "Sistem"} · {displayDate(event.created_at)}</li>)}</ul>
    {activity?.comments.map((comment) => <div key={comment.id}><strong>{comment.author.name ?? "Pengguna"}{comment.visibility === "internal" && " · Internal"}</strong><small> · {displayDate(comment.created_at)}</small><p>{comment.body}</p></div>)}
    {status !== "Ditutup" && <form className="ticket-form" onSubmit={reply}>
      <label className="form-field">Balasan<textarea name="body" required maxLength={4000} rows={3} /></label>
      {canManage && <label className="form-field">Visibilitas<select name="visibility"><option value="public">Pemohon dan petugas</option><option value="internal">Catatan internal</option></select></label>}
      <button className="primary-button" disabled={busy}>{busy ? "Mengirim…" : "Kirim balasan"}</button>
    </form>}
  </section>;
}
