export type ServiceName = string;
export type TicketStatus = "Baru" | "Dikerjakan" | "Menunggu karyawan" | "Perlu tindak lanjut" | "Menunggu konfirmasi" | "Ditutup" | "Selesai";
export type TicketPriority = "Tinggi" | "Sedang" | "Rendah";

export type SlaOutcome = "met" | "missed" | "paused" | "pending" | "unrecorded" | "unavailable";
export type Ticket = {
  sla?: { response: SlaOutcome; resolution: SlaOutcome };
  responseDue?: string;
  hasPublicResponse?: boolean;
  resolutionDue?: string;
  apiId?: number;
  requesterId?: number;
  assigneeId?: number;
  serviceId?: number;
  slaTarget?: string;
  deadline?: string;
  awaitingConfirmation?: boolean;
  id: string;
  subject: string;
  service: ServiceName;
  requester: string;
  requesterInitials: string;
  assignee: string;
  status: TicketStatus;
  priority: TicketPriority;
  updated: string;
  slaMinutes: number;
  slaLabel: string;
  slaKind: "safe" | "watch" | "breached";
  description: string;
  location: string;
};

export const demoTickets: Ticket[] = [
  {
    id: "HD-2481",
    subject: "Akses VPN terputus setelah pembaruan perangkat",
    service: "IT Support",
    requester: "Nadia Rahman",
    requesterInitials: "NR",
    assignee: "Dimas Putra",
    status: "Dikerjakan",
    priority: "Tinggi",
    updated: "12 menit lalu",
    slaMinutes: 42,
    slaLabel: "42 mnt",
    slaKind: "watch",
    description: "Koneksi VPN berhenti setelah laptop dimulai ulang. Pengguna sudah mencoba menyambungkan ulang dan menerima pesan autentikasi gagal.",
    location: "Kantor pusat · Lantai 8",
  },
  {
    id: "HD-2479",
    subject: "Lampu ruang rapat Kenari berkedip",
    service: "Fasilitas",
    requester: "Raka Wibowo",
    requesterInitials: "RW",
    assignee: "Belum ditugaskan",
    status: "Baru",
    priority: "Sedang",
    updated: "28 menit lalu",
    slaMinutes: 96,
    slaLabel: "1 j 36 mnt",
    slaKind: "safe",
    description: "Lampu di sisi jendela berkedip saat dinyalakan. Ruangan masih dapat digunakan.",
    location: "Kantor pusat · Ruang Kenari",
  },
  {
    id: "HD-2476",
    subject: "Permintaan surat keterangan kerja",
    service: "Administrasi",
    requester: "Siti Maharani",
    requesterInitials: "SM",
    assignee: "Intan Sari",
    status: "Menunggu karyawan",
    priority: "Rendah",
    updated: "46 menit lalu",
    slaMinutes: 240,
    slaLabel: "Dijeda",
    slaKind: "safe",
    description: "Memerlukan surat keterangan kerja untuk keperluan administrasi pribadi.",
    location: "Kantor pusat",
  },
  {
    id: "HD-2472",
    subject: "Monitor eksternal tidak terdeteksi",
    service: "IT Support",
    requester: "Farhan Akbar",
    requesterInitials: "FA",
    assignee: "Dimas Putra",
    status: "Dikerjakan",
    priority: "Sedang",
    updated: "1 jam lalu",
    slaMinutes: 185,
    slaLabel: "3 j 05 mnt",
    slaKind: "safe",
    description: "Monitor tersambung melalui USB-C tetapi tidak muncul pada pengaturan layar.",
    location: "Kantor cabang · Ruang kerja 3A",
  },
  {
    id: "HD-2468",
    subject: "Suhu ruang kerja terlalu dingin",
    service: "Fasilitas",
    requester: "Maya Kusuma",
    requesterInitials: "MK",
    assignee: "Budi Santoso",
    status: "Dikerjakan",
    priority: "Sedang",
    updated: "2 jam lalu",
    slaMinutes: -24,
    slaLabel: "Lewat 24 mnt",
    slaKind: "breached",
    description: "Suhu ruang kerja tetap rendah sejak pagi meski pengaturan termostat sudah diubah.",
    location: "Kantor pusat · Lantai 5",
  },
];

export const services: { name: ServiceName; description: string; response: string; resolution: string }[] = [
  { name: "IT Support", description: "Akun, perangkat, jaringan, dan aplikasi kerja.", response: "2 jam kerja", resolution: "8 jam kerja" },
  { name: "Fasilitas", description: "Ruang kerja, akses gedung, dan peralatan kantor.", response: "4 jam kerja", resolution: "2 hari kerja" },
  { name: "Administrasi", description: "Surat keterangan dan layanan administrasi karyawan.", response: "1 hari kerja", resolution: "3 hari kerja" },
];
