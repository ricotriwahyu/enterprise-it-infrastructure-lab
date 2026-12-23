# NusaIT • Rancangan lab kantor

Tujuan: satu lab yang memperlihatkan kemampuan teknisi L1 menelusuri gangguan, admin jaringan mengatur segmentasi, dan pengembang mengoperasikan aplikasi. Semua nama dan akun fiktif. Gunakan jaringan virtual terisolasi, bukan LAN kantor atau rumah.

## Tiga jalur pembuktian

1. **Simulasi browser** — recruiter membuka `index.html` tanpa akun, memilih insiden, membandingkan gejala dengan hasil diagnosis, menentukan tindakan dan memverifikasi pemulihan. Simulasi deterministik, tanpa koneksi ke perangkat. Laporan sesi mencatat pilihan keliru dan hasil akhir.
2. **Praktik lokal** — jalankan uji layanan HTTP sementara, gangguan dan pemulihan, serta backup dan restore berkas. Impor bukti JSON ke dashboard. Tidak memerlukan VM, hak admin, atau internet.
3. **Implementasi VM** — operator menyiapkan CHR, switch, Windows Server, Ubuntu dan satu atau dua klien. Terapkan konfigurasi hanya ke VM kosong, ambil snapshot sebelumnya, lalu catat pengukuran. Laporan browser tidak membuktikan deployment VM.

## Topologi target

```mermaid
flowchart TB
  A[ISP A · 192.0.2.1] --> R[EDGE01 · MikroTik CHR]
  B[ISP B · 198.51.100.1] --> R
  R -->|ether3 · trunk 802.1Q| S[SW01 · L2]
  S --> H[10 HRD]
  S --> F[20 Finance]
  S --> I[30 IT]
  S --> O[40 Operations]
  S --> G[50 Guest]
  S --> L[60 Sales]
  S --> V[70 Servers]
  V --> D[DC01 · AD DS / DNS / SMB]
  V --> W[WEB01 · Ubuntu / Nginx]
  V --> M[MON01 · LinkPulse]
```

| VLAN | Segmen | Subnet /24 | Akun AD | Alamat |
|---|---|---|---:|---|
| 10 | HRD | 10.42.10.0 | 8 | DHCP .100–.199 |
| 20 | Finance | 10.42.20.0 | 10 | DHCP .100–.199 |
| 30 | IT | 10.42.30.0 | 5 | DHCP .100–.199 |
| 40 | Operations | 10.42.40.0 | 15 | DHCP .100–.199 |
| 50 | Guest | 10.42.50.0 | 0 | DHCP .100–.199 |
| 60 | Sales | 10.42.60.0 | 12 | DHCP .100–.199 |
| 70 | Servers | 10.42.70.0 | 0 | DC01 .10, WEB01 .20, MON01 .30 |

Gateway `.1` di setiap subnet. Lima divisi, 50 identitas, bukan 50 VM. Guest terpisah. Domain `corp.nusait.test`. WAN A dan B masing-masing memakai `.2/30` di router. Dua gateway simulasi perlu disiapkan sendiri. Failover memeriksa next hop, bukan kesehatan internet di luar gateway.

## Kebijakan dan batas desain

- Klien kantor boleh mengakses layanan domain/DNS/SMB DC01 dan HTTP WEB01:8080. Hak baca/tulis departemen ditentukan grup Windows, bukan IP. IT juga dapat mengelola router dan SSH WEB01. Antar-VLAN klien ditolak. Guest hanya DHCP dan WAN; batasi total 5 Mbps per arah. WAN hanya menuju upstream lab terisolasi.
- DC01 merangkap file server untuk menghemat RAM. Windows Firewall tetap aktif. MON01 melakukan pemeriksaan TCP; trafik sesama VLAN 70 tidak melewati firewall router. DC tunggal dan switch tunggal merupakan titik kegagalan. Backup latihan berkas bukan backup AD atau citra VM.
- Dashboard statis tidak menerima kredensial dan tidak mengubah router. Hanya impor hasil uji lokal terstruktur. Riwayat simulasi hidup di tab sampai reload; unduh sebelum menutup. Rahasia, snapshot konfigurasi aktif dan data pengguna asli tidak masuk repo.

## Kriteria penerimaan

| Tahap | Bukti yang dicari |
|---|---|
| Demo | Tujuh insiden dapat dipulihkan, jawaban salah tidak menutup tiket, akses Guest ditolak, laporan dapat diunduh. |
| Lokal | HTTP menghasilkan 200, gagal ketika dihentikan, kembali 200; data yang dipulihkan identik. JSON rusak ditolak. |
| VM jaringan | Klien memperoleh subnet yang benar, Guest gagal membuka WEB01, IT berhasil; rute cadangan aktif saat gateway A putus. |
| VM Windows | 50 akun dalam lima OU, akses folder sesuai grup, kebijakan klien terpasang dan akun nonaktif gagal login baru. |
| VM Linux | Portal dapat dibuka dari klien kantor, gangguan teramati di monitor dan tiket ditutup setelah uji ulang. |

Urutan kerja: jalankan demo dan uji lokal, bangun jaringan, pasang server, sambungkan klien, lalu jalankan [runbook](runbook.md). Gunakan [lembar bukti](evidence.md) untuk mengisi hasil VM; status awal belum diuji.
