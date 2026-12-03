// Content of /panduan. `path` is appended to the reader's workspace URL.
export interface GuideSection {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  example?: string;
  path?: string;
  linkLabel?: string;
  /** Absolute links (outside a workspace). */
  href?: string;
  visual?: "board" | "chat" | "submission";
}

export const GUIDE: GuideSection[] = [
  {
    id: "mengenal", title: "Mengenal Kolab",
    summary: "Kolab adalah ruang kerja untuk tim kompetisi mahasiswa: proyek, tugas, obrolan, file, tenggat, dan AI di satu tempat.",
    steps: ["Ruang kerja adalah rumah timmu.", "Di dalamnya ada proyek, satu untuk tiap kompetisi.", "Tiap proyek punya milestone, tugas, file, deliverable, dan kanal obrolan.", "Menu samping (di HP: tombol menu) membawamu ke semua bagian."],
    example: "Tim GEMASTIK membuat satu ruang kerja, lalu proyek “GEMASTIK XIX — Pengembangan Bisnis TIK”.",
  },
  {
    id: "akun", title: "Membuat akun dan masuk",
    summary: "Akun gratis dan hanya perlu email.",
    steps: ["Buka halaman Daftar.", "Isi nama lengkap, email, dan kata sandi (minimal 8 karakter, ada huruf dan angka).", "Kalau diminta, klik tautan konfirmasi di emailmu.", "Selanjutnya cukup Masuk dengan email dan kata sandi. Lupa sandi? Pakai “Lupa kata sandi?”."],
    href: "/register", linkLabel: "Buka halaman daftar",
  },
  {
    id: "ruang-kerja", title: "Membuat ruang kerja",
    summary: "Satu ruang kerja untuk satu tim. Paket PIJAR gratis berlaku otomatis.",
    steps: ["Dari beranda, pilih “Buat ruang kerja”.", "Isi nama tim, pilih ikon dan warna.", "Kamu otomatis menjadi pemilik."],
    example: "Nama ruang kerja: “NEXA Competition Team”.",
    href: "/dashboard", linkLabel: "Ke beranda",
  },
  {
    id: "undang", title: "Mengundang anggota tim",
    summary: "Pemilik dan admin bisa membuat tautan undangan. PIJAR menampung maksimal 5 anggota.",
    steps: ["Buka menu Anggota.", "Pilih “Undang teman”, tentukan peran dan masa berlaku.", "Salin tautan (hanya tampil sekali) dan kirim ke temanmu.", "Temanmu membuka tautan, masuk atau daftar, lalu bergabung."],
    example: "Ketua membuat tautan 7 hari dan membagikannya di grup tim.",
    path: "/members", linkLabel: "Buka Anggota",
  },
  {
    id: "proyek", title: "Membuat proyek kompetisi",
    summary: "PIJAR memperbolehkan 1 proyek aktif. Selesaikan atau arsipkan proyek lama sebelum membuat yang baru.",
    steps: ["Buka menu Proyek, pilih “Buat Project Kompetisi”.", "Ceritakan lombanya, atau unggah flyer (JPG, PNG, WEBP) dan guidebook PDF (maks 30 halaman).", "Tekan “Bantu Siapkan Project” (1 kredit AI), lalu cek dan ubah hasilnya. Perhatikan label “Perlu dikonfirmasi”.", "Tekan “Buat Project”. File aslimu tersimpan di tab File & Tautan. Mau tanpa AI? Pakai “Isi manual”."],
    example: "Pakai templat “Kompetisi Business Plan” untuk mendapat daftar tugas awal.",
    path: "/projects/baru", linkLabel: "Buat Project Kompetisi",
  },
  {
    id: "milestone", title: "Mengatur milestone",
    summary: "Milestone adalah titik penting perjalanan lombamu.",
    steps: ["Buka proyek, pilih tab Milestone.", "Tambah milestone beserta tanggal tenggatnya.", "Urutkan dengan menu aksi, dan tandai selesai saat tercapai."],
    example: "Riset selesai → Proposal rampung → Prototipe selesai → Pengumpulan akhir.",
    path: "/projects", linkLabel: "Pilih proyek",
  },
  {
    id: "tugas", title: "Membuat dan membagikan tugas",
    summary: "Tiap tugas punya penanggung jawab (PIC), prioritas, dan tenggat.",
    steps: ["Di Papan Tugas, pilih “Tugas baru”.", "Tulis judul yang bisa dikerjakan satu orang.", "Pilih penanggung jawab, prioritas, dan tenggat.", "Tugasmu terkumpul di menu “Tugas Saya”."],
    example: "“Wawancarai 5 calon pengguna” · PIC: Raka · Prioritas: Tinggi · Tenggat: Jumat.",
    path: "/my-tasks", linkLabel: "Buka Tugas Saya",
  },
  {
    id: "kanban", title: "Menggunakan papan Kanban",
    summary: "Tiga kolom: Belum Dikerjakan, Dikerjakan, dan Selesai.",
    steps: ["Seret kartu ke kolom lain saat statusnya berubah.", "Klik kartu untuk melihat detail dan menulis komentar.", "Pakai filter penanggung jawab atau prioritas untuk fokus.", "Anggota hanya bisa memindahkan tugas yang dibuat atau ditugaskan kepadanya."],
    visual: "board", path: "/projects", linkLabel: "Pilih proyek",
  },
  {
    id: "obrolan", title: "Menggunakan obrolan tim",
    summary: "Ada kanal umum dan satu kanal untuk tiap proyek.",
    steps: ["Buka Obrolan Tim dan pilih kanal.", "Tulis pesan, tekan Enter untuk mengirim.", "Ketik @ untuk menyebut rekan.", "Pakai pencarian untuk menemukan keputusan lama."],
    visual: "chat", path: "/chat", linkLabel: "Buka Obrolan Tim",
  },
  {
    id: "pesan-ke-tugas", title: "Mengubah pesan menjadi tugas",
    summary: "Supaya keputusan di obrolan tidak tenggelam.",
    steps: ["Arahkan ke pesan (atau buka menu aksinya).", "Pilih “Buat tugas dari pesan”.", "Cek judul, proyek, PIC, dan tenggat.", "Konfirmasi. Tidak ada yang dibuat sebelum kamu setuju."],
    example: "Pesan “Fix pakai ide nomor 2” menjadi tugas “Rinci ide nomor 2”.",
    path: "/chat", linkLabel: "Buka Obrolan Tim",
  },
  {
    id: "file", title: "Mengunggah dan mengelola file",
    summary: "Unggah PDF, DOCX, XLSX, PPTX, PNG, JPG, WEBP, atau ZIP (maks 25 MB per file). Total PIJAR: 500 MB.",
    steps: ["Buka proyek, pilih tab File & Tautan.", "Seret file ke area unggah, atau simpan tautan Figma dan Google Docs.", "Beri kategori agar mudah dicari.", "File bersifat privat untuk anggota ruang kerja."],
    example: "Simpan buku panduan lomba dan draf proposal di satu tempat.",
    path: "/projects", linkLabel: "Pilih proyek",
  },
  {
    id: "deliverable", title: "Mengelola deliverable",
    summary: "Deliverable adalah hasil yang wajib dikumpulkan.",
    steps: ["Buka tab Deliverable di proyek.", "Tambahkan tiap hasil yang diminta panitia, beserta PIC dan tenggatnya.", "Alurnya: dikerjakan → ditinjau → disetujui → terkumpul.", "Pemilik atau admin meninjau dan memberi catatan."],
    example: "Proposal, pitch deck, dan video demo.",
    visual: "submission", path: "/projects", linkLabel: "Pilih proyek",
  },
  {
    id: "pengumpulan", title: "Memantau kesiapan pengumpulan",
    summary: "Pusat Pengumpulan menunjukkan apa yang siap dan apa yang masih kurang.",
    steps: ["Buka tab Pusat Pengumpulan.", "Periksa yang perlu ditinjau, belum lengkap, atau tanpa PIC.", "Kumpulkan ke panitia di situs mereka.", "Baru setelah itu konfirmasi “sudah dikumpulkan” di Kolab."],
    path: "/projects", linkLabel: "Pilih proyek",
  },
  {
    id: "kalender", title: "Menggunakan kalender",
    summary: "Tenggat tugas, milestone, deliverable, dan lomba muncul otomatis.",
    steps: ["Buka proyek, pilih tab Kalender.", "Ganti tampilan Bulan atau Agenda.", "Saring jenis acara, lalu klik tanggal untuk melihat detail."],
    path: "/projects", linkLabel: "Pilih proyek",
  },
  {
    id: "companion", title: "Menggunakan AI Companion",
    summary: "Asisten pribadi untuk merencanakan hari, memecah tugas, menulis, belajar, dan latihan pitching.",
    steps: ["Buka AI Companion.", "Pilih tombol cepat atau tulis pertanyaanmu.", "Pilih konteks proyek bila pertanyaannya soal proyek.", "Usulan tugas hanya dibuat setelah kamu setujui. Cek lagi jawaban AI."],
    example: "“Bantu aku menyiapkan jawaban kalau juri bertanya soal pembeda ide kita.”",
    path: "/companion", linkLabel: "Buka AI Companion",
  },
  {
    id: "mission-control", title: "Menggunakan AI Mission Control",
    summary: "Analisis kondisi proyek berdasarkan data tim.",
    steps: ["Buka Mission Control dan pilih proyek.", "Ringkasan di halaman dihitung langsung dari data, tanpa kredit.", "Tanyakan hambatan, beban kerja, atau rencana 7 hari.", "Periksa bukti, ubah usulan, lalu setujui yang cocok."],
    example: "“Apa hambatan terbesar kita sekarang?”",
    path: "/mission-control", linkLabel: "Buka Mission Control",
  },
  {
    id: "kredit", title: "Memahami kredit AI",
    summary: "1 permintaan AI yang berhasil = 1 kredit, dipakai bersama satu ruang kerja.",
    steps: ["PIJAR mendapat 60 kredit per bulan.", "Permintaan gagal tidak memotong kredit; jawaban dari cache tidak dihitung.", "Kredit reset tiap awal bulan (waktu Jakarta).", "Sisa kredit terlihat di halaman AI dan Pengaturan. Paket berbayar segera hadir."],
    path: "/settings", linkLabel: "Lihat pemakaian",
  },
  {
    id: "profil", title: "Mengatur profil dan ruang kerja",
    summary: "Atur nama, avatar, tema, notifikasi, dan identitas ruang kerja.",
    steps: ["Buka Profil dari menu akun untuk mengubah nama, avatar, dan preferensi.", "Buka Pengaturan untuk nama, ikon, dan deskripsi ruang kerja (pemilik).", "Di Pengaturan kamu juga melihat paket dan batas pemakaian."],
    path: "/settings", linkLabel: "Buka Pengaturan",
  },
];
