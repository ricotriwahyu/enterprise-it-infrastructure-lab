// Model latihan: satu insiden aktif agar gejala tidak saling menutupi.
const segments = [
  [10, 'HRD', 8],
  [20, 'Finance', 10],
  [30, 'IT', 5],
  [40, 'Operations', 15],
  [50, 'Guest', 0],
  [60, 'Sales', 12],
  [70, 'Servers', 0],
];
const cases = [
  {
    title: 'ISP utama terputus',
    icon: 'wifi',
    area: 'Routing',
    node: 'a',
    symptom: 'Sesi internet sempat putus. Intranet tetap bisa dibuka. ISP B mengambil alih trafik.',
    check:
      'EDGE01: 192.0.2.1 tidak merespons, rute distance 1 nonaktif. Gateway 198.51.100.1 aktif pada distance 2.',
    options: ['Ubah DNS klien', 'Pulihkan sambungan WAN A dan periksa rute', 'Hapus rute WAN B'],
    correct: 1,
    verify: 'Gateway A kembali merespons. Rute distance 1 aktif, B siaga. Sesi baru berhasil.',
  },
  {
    title: 'DNS gagal merespons',
    icon: 'globe',
    area: 'DNS',
    node: 'dc',
    symptom: 'Portal bisa dibuka via 10.42.70.20:8080 tetapi nama web01.corp.nusait.test gagal.',
    check: 'Klien memakai DNS 10.42.70.10. Kueri ke DC01 timeout. Status layanan DNS: Stopped.',
    options: ['Jalankan layanan DNS di DC01', 'Ganti gateway semua klien', 'Restart Nginx'],
    correct: 0,
    verify: 'Nama WEB01 terjawab dengan 10.42.70.20 dan portal mengembalikan HTTP 200.',
  },
  {
    title: 'Klien tidak mendapat IP',
    icon: 'pc',
    area: 'DHCP',
    node: 'lan',
    symptom: 'Laptop Sales memperoleh IP 169.254.8.7 tanpa gateway setelah pindah meja.',
    check:
      'Link aktif. Port akses masuk VLAN 70 (server statis). DHCP VLAN 60 aktif dan masih memiliki alamat kosong.',
    options: [
      'Ganti DNS laptop',
      'Perbesar pool VLAN 60',
      'Pindahkan port ke VLAN 60 dan perbarui lease',
    ],
    correct: 2,
    verify: 'Klien menerima 10.42.60.101/24, gateway 10.42.60.1 dan dapat membuka portal.',
  },
  {
    title: 'Akses folder ditolak',
    icon: 'folder',
    area: 'File server',
    node: 'dc',
    symptom: 'Staf Finance tidak dapat membaca folder HRD. Apakah ini gangguan?',
    check:
      'Keanggotaan hanya GG-Finance. Folder Finance bisa dibuka. Tidak ada persetujuan akses HRD.',
    options: [
      'Berikan akses ke seluruh staf',
      'Pertahankan pembatasan dan jelaskan prosedur izin',
      'Nonaktifkan firewall',
    ],
    correct: 1,
    verify:
      'Akses Finance tetap berhasil, akses HRD tetap ditolak. Kebijakan terpenuhi; tidak ada perubahan izin.',
  },
  {
    title: 'Penonaktifan akun',
    icon: 'user',
    area: 'Active Directory',
    node: 'dc',
    symptom: 'HRD menyetujui offboarding sales12. Login baru harus ditolak.',
    check:
      'Identitas dan persetujuan cocok. Akun masih aktif, terdaftar di GG-Sales dan ada sesi SMB terbuka.',
    options: [
      'Hapus seluruh OU Sales',
      'Ganti nama akun saja',
      'Nonaktifkan akun dan akhiri sesi terkait',
    ],
    correct: 2,
    verify:
      'Login domain baru ditolak dan sesi SMB ditutup. Tinjau token atau sesi aplikasi lain secara terpisah.',
  },
  {
    title: 'Portal web offline',
    icon: 'server',
    area: 'Linux',
    node: 'web',
    symptom: 'LinkPulse melaporkan koneksi WEB01:8080 ditolak. DNS normal.',
    check:
      'Alamat benar, host dapat dijangkau, container portal berstatus Exited setelah pemeliharaan.',
    options: ['Jalankan kembali layanan portal', 'Ubah VLAN server', 'Reset akun pengguna'],
    correct: 0,
    verify: 'Koneksi TCP berhasil. HTTP 200 dan isi halaman NusaIT sesuai dari klien kantor.',
  },
  {
    title: 'Pemulihan berkas',
    icon: 'backup',
    area: 'Backup',
    node: 'web',
    symptom: 'Berkas inventaris hilang setelah perubahan data di WEB01.',
    check:
      'Salinan sebelum perubahan tersedia. Direktori kerja masih memiliki berkas lain yang lebih baru.',
    options: [
      'Timpa seluruh direktori',
      'Pulihkan ke lokasi baru dan cocokkan isi',
      'Buat backup baru dari folder kosong',
    ],
    correct: 1,
    verify: 'Berkas hasil restore identik dengan salinan terverifikasi. Berkas lain tetap utuh.',
  },
];

function parseProof(text) {
  const record = JSON.parse(text);
  const labels = ['HTTP awal', 'Gangguan terdeteksi', 'HTTP pulih', 'Isi berkas identik'];
  const expected = [200, 'refused', 200, true];
  if (
    record?.schema !== 'nusait.local.v1' ||
    typeof record.utc !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(record.utc) ||
    !Number.isFinite(Date.parse(record.utc)) ||
    new Date(record.utc).toISOString() !== record.utc.replace('Z', '.000Z') ||
    !Array.isArray(record.results) ||
    record.results.length !== expected.length ||
    !expected.every((value, i) => record.results[i] === value)
  )
    throw new Error('Invalid drill');
  return { utc: record.utc, checks: labels.map((label, i) => ({ label, value: expected[i] })) };
}
