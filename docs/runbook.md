# Runbook operator NusaIT

Gunakan [blueprint](blueprint.md) sebagai acuan IP. Ini petunjuk implementasi, bukan hasil uji. Simpan hasil aktual di [lembar bukti](evidence.md). Semua perintah infrastruktur dijalankan di **VM latihan yang sesuai**, bukan di komputer utama. Buat snapshot sebelum setiap tahap. Untuk lab benar-benar offline, siapkan installer, image container, repo dan driver sebelum mengisolasi jaringan.

## 1. Praktik lokal tanpa VM

Di root repo, jalankan `python lab.py drill` dengan Python 3.11+. Layanan sementara hanya mendengarkan `127.0.0.1` pada port acak, menyajikan HTML utama, berhenti lalu aktif lagi di port yang sama. Pemeriksaan menuntut status 200 dan judul NusaIT. Setelah itu satu CSV sementara disalin, dihapus dari folder latihan dan dipulihkan ke folder baru. Empat hasil harus cocok. `results/evidence.json` diganti hanya pada latihan sukses. Cek waktu UTC sebelum mengimpor. Jika koneksi tidak ditolak atau port sudah diambil proses lain, uji gagal; jalankan lagi untuk mendapat port baru.

Untuk mempraktikkan salinan berkas sendiri, gunakan data latihan kecil, direktori tujuan baru dan sumber yang tidak sedang berubah. Contoh dari root repo:

```sh
python lab.py backup web results/web-snapshot-01
python lab.py restore results/web-snapshot-01 results/web-restore-01
```

Bandingkan `web` dengan `results/web-restore-01`. Ubah satu byte di `results/web-snapshot-01/data/app.js`, lalu coba restore ke `results/web-restore-02`: proses harus berhenti sebelum menulis. Manifest SHA-256 memeriksa integritas isi, bukan keaslian sumber, izin NTFS, konsistensi database, atau pemulihan AD. Gunakan snapshot sendiri, tanpa link atau junction. Jika penyalinan terputus, abaikan direktori parsial. Jadwal opsional di WEB01: dengan crontab pengguna khusus yang memiliki akses baca ke data latihan dan akses tulis ke disk backup terpisah, sesuaikan kedua path lalu tambahkan:

```cron
15 1 * * * /usr/bin/python3 /opt/nusait/lab.py backup /srv/lab-data /mnt/lab-backups/$(date +\%F) >> /var/tmp/nusait-backup.log 2>&1
```

Pastikan disk terpasang dan cek kapasitas, log, serta pemulihan berkala. Tidak ada penghapusan otomatis.

## 2. EDGE01 dan ISP-LAB

Gunakan GNS3 atau hypervisor dengan switch VLAN. Kebutuhan awal: dua CHR RouterOS 7 kosong, satu switch Ethernet virtual 10 port dan satu klien DHCP. Siapkan password admin unik dari console. Jangan bridge ke NIC fisik. Simpan snapshot kosong. Gunakan console lokal karena konfigurasi menutup administrasi melalui MAC. Pasang berkas lewat media/transfer lab sebelum mengaktifkan filter, atau tempel script dari console. Hindari import ulang di router yang sudah dikonfigurasi.

1. Sambungkan `ISP-LAB ether1` dengan `EDGE01 ether1` dan `ISP-LAB ether2` dengan `EDGE01 ether2` di dua link berbeda. Hubungkan `EDGE01 ether3` ke port 0 SW01. Peta port: [switch.csv](../network/switch.csv). Atur port 0 ke **Dot1Q**, native 1 tanpa klien. Port lain bertipe **Access**, masing-masing satu VLAN. Port 7–9 sama-sama 70.
2. Di **ISP-LAB** impor `upstream.rsc` dengan `/import file-name=upstream.rsc`. Satu VM ini mewakili dua gateway dan satu IP uji `203.0.113.53`. Lab tidak merutekan trafik ke internet. Ini menguji kegagalan satu link, bukan dua penyedia independen.
3. Di **EDGE01** impor `edge01.rsc` dengan `/import file-name=edge01.rsc`. Jika ada error, simpan pesan dan pulihkan snapshot kosong; import dapat berhenti di tengah konfigurasi. Setelah perubahan IPv6, reboot CHR lalu cek ulang pengaturan.
4. Periksa `/interface vlan print`, `/ip dhcp-server print`, `/ip firewall filter print stats`, `/ip route print detail where dst-address=0.0.0.0/0` dan `/queue simple print stats`. Pastikan tujuh VLAN, enam DHCP aktif, route A dipilih.
5. Sambungkan klien ke port 6. `ipconfig /all` harus menunjukkan `10.42.60.100–199` dan gateway `10.42.60.1`. Jalankan `ping 203.0.113.53` dan `nslookup probe.nusait.test 203.0.113.53`. Ini menguji jalur WAN simulasi tanpa DNS domain. Coba lagi via Guest, lalu pindah kembali ke Sales. Perbarui lease saat ganti port.
6. Putuskan link A di simulator, pertahankan B. Catat waktu putus, status route, paket hilang dan waktu respons baru. Ulangi pemeriksaan dari klien. Sambungkan A dan pastikan failback. Jika kedua jalur gagal, cek pemetaan NIC, gateway, NAT dan counter filter sebelum mengubah konfigurasi.

## 3. DC01 dan klien Windows

Sediakan Windows Server 2022 Desktop Experience, nama komputer `DC01` setelah reboot, IP `10.42.70.10/24`, gateway `10.42.70.1`, DNS `10.42.70.10`. Gunakan Windows PowerShell 5.1 administrator. Pasang AD DS, DNS dan Group Policy Management. Perintah kedua meminta password pemulihan DSRM dan me-reboot server.

```powershell
Install-WindowsFeature AD-Domain-Services,DNS,GPMC -IncludeManagementTools
Install-ADDSForest -DomainName 'corp.nusait.test' -DomainNetbiosName 'CORP' -InstallDns
```

Login kembali sebagai administrator domain. Cek `Get-ADDomain` dan `dcdiag /test:DNS`. Ambil snapshot. Jalankan dari root repo di DC01:

```powershell
.\windows\Provision.ps1 | Group-Object Department
.\windows\Provision.ps1 -Apply
.\windows\Resources.ps1
.\windows\Resources.ps1 -Apply
Get-ADUser -Filter "Description -eq 'NusaIT Lab'" | Measure-Object
Get-ADGroupMember GG-Finance
Get-SmbShareAccess Finance
Get-GPO -Name 'NusaIT - Screen lock'
Resolve-DnsName web01.corp.nusait.test
```

Tanpa `-Apply`, script hanya menampilkan rencana. `Provision.ps1` membuat akun **nonaktif** tanpa password tersimpan. `Resources.ps1` ditujukan sekali untuk DC baru: lima share, ACL NTFS, GPO kebijakan screen saver pengguna, record DNS WEB01. Jika gagal, cek error dan kembali ke snapshot sebelum mencoba lagi. Pastikan rule bawaan Windows Firewall untuk file sharing pada profil Domain mengizinkan subnet lab yang diperlukan, bukan seluruh jaringan eksternal.

Aktifkan hanya identitas yang sedang diuji, dengan password unik yang diminta secara interaktif:

```powershell
foreach ($id in 'finance01','hrd01','sales12') {
    Set-ADAccountPassword $id -Reset -NewPassword (Read-Host "Password lab $id" -AsSecureString)
    Enable-ADAccount $id
}
```

Pada klien Windows 11 Pro di port 2, cek waktu sistem, DNS `.10` dan `Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.corp.nusait.test`. Join dengan `Add-Computer -DomainName corp.nusait.test -Credential (Get-Credential) -Restart` sebagai admin lokal. Gunakan kredensial domain yang berhak join. Login `CORP\finance01`, jalankan `gpupdate /force` dan `gpresult /r /scope:user`. Cek GPO muncul, screen saver tersedia, serta perilaku lock sesudah 600 detik. Buat file uji di `\\DC01\Finance`, lalu uji `\\DC01\HRD` harus ditolak. Logout sebelum mengganti identitas. Jika keduanya gagal, periksa DNS, TCP 445, login dan grup sebelum mengubah ACL.

**Offboarding:** login `sales12` dari klien lab. Di DC01 lakukan `Disable-ADAccount sales12`. Periksa `Get-SmbSession | Where-Object ClientUserName -eq 'CORP\sales12'`. Tutup hanya sesi latihan terkonfirmasi dengan `Close-SmbSession -SessionId <ID>` setelah menyimpan pekerjaan. Logout klien; coba login domain baru saat DC terhubung. Catat hasil, termasuk bila ada sesi lama yang belum habis. Jangan menyimpulkan semua token langsung dicabut. Pulihkan dengan `Enable-ADAccount sales12` hanya bila akan mengulang.

**Printer sharing:** gunakan dua klien uji di VLAN yang sama, bukan DC. Pada PC pertama bernama `PRINT01`, buat antrean lokal dengan driver lab yang tersedia, pilih *Printer properties → Sharing*, pakai nama `LabPrint` dan berikan izin Print kepada grup uji. Aktifkan rule printer sharing profil Domain hanya untuk subnet itu. Pada klien kedua jalankan `Add-Printer -ConnectionName '\\PRINT01\LabPrint'` dengan driver yang sudah disetujui. Pause antrean, kirim halaman uji, periksa `Get-PrintJob -PrinterName 'LabPrint'` di PRINT01. Batalkan pekerjaan latihan dan lanjutkan antrean. Catat bukti antrean terpisah dari hasil cetak fisik.

## 4. WEB01 dan MON01

Gunakan Ubuntu dengan Python 3.11+, Docker Engine dan Compose v2. WEB01 `10.42.70.20/24`, MON01 `10.42.70.30/24`, gateway `.1`. Pada WEB01 dari root repo:

```sh
LAB_IP=10.42.70.20 docker compose up -d --wait
docker compose ps
curl -fsS http://10.42.70.20:8080/
```

Tanpa `LAB_IP`, portal hanya tersedia di `127.0.0.1:8080`. Gunakan IP lab yang sesuai, bukan `0.0.0.0`. Compose hanya memasang HTML dan folder web. Uji dari Finance via `http://web01.corp.nusait.test:8080/`. Dari Guest uji IP langsung, `Test-NetConnection 10.42.70.20 -Port 8080` harus gagal. Ulangi dari Finance sebagai kontrol. Untuk SSH, aktifkan SSH di WEB01 dengan kunci admin lab dan batasi firewall host ke VLAN 30. Uji akses dari IT dan penolakan dari Finance.

Pada MON01, dari folder `monitoring` di terminal Bash, pilih password Grafana unik. Password awal hanya digunakan untuk database baru. Simpan di pengelola password.

```bash
read -rsp 'Grafana admin: ' GRAFANA_PASSWORD
export GRAFANA_PASSWORD
docker compose up -d
docker compose ps
```

Buka `http://127.0.0.1:3000` di MON01, login `admin`, buka **NusaIT · Service checks**. Tunggu minimal dua interval 15 detik. Periksa tiga target. `probe_success` mengukur hasil pemeriksaan, bukan SLA berbasis waktu; nilai kosong bukan sukses. Jika tidak ada data, periksa `docker compose logs prometheus exporter grafana`. Untuk notifikasi, buat alert rule Grafana dengan query `probe_success{job="nusait"}` (instant), kondisi di bawah 1 selama 1 menit, evaluasi setiap 30 detik. Tinjau penanganan *No Data* dan error. Pada lab offline gunakan riwayat alert. Jika MON01 memiliki egress terpisah yang diizinkan, buat contact point **Telegram** di Grafana dengan token bot serta chat ID privat, kirim tes, pilih contact point di rule dan uji notifikasi pulih. Jangan simpan token di repo atau laporan. Jangan menghubungkan WAN simulasi ke jaringan fisik.

**Integrasi help desk.** Salin `monitoring/services.json` ke direktori lokal [LinkPulse](https://github.com/ricotriwahyu/linkpulse-monitor) di MON01. Dari direktori LinkPulse jalankan `python monitor.py --config services.json --serve --interval 15`. Buka tampilan lokal `http://127.0.0.1:8765`. Di WEB01 jalankan `docker compose stop portal`. Periksa Grafana dan LinkPulse, ekspor *outages* dari LinkPulse, lalu gunakan **Import LinkPulse** di [Deskflow](https://github.com/ricotriwahyu/deskflow-helpdesk). Buat tiket dan catat pemilik. Di WEB01, `docker compose start portal`, cek `docker compose ps`, verifikasi HTTP dari Finance dan data Grafana, kemudian tutup tiket secara manual. Jangan mengimpor `evidence.json` ke Deskflow. Koneksi TCP saja bukan bukti layanan aplikasi sehat.

## 5. Rekam uji segmentasi dari klien

Dari root repo di klien dengan satu NIC, jalankan `New-Item -Type Directory -Force results` lalu ` .\windows\Test-Client.ps1 -Vlan 20 | Export-Csv results/finance.csv -NoTypeInformation` pada port Finance. Ulangi di Guest dengan `-Vlan 50` dan nama `guest.csv`. Tambahkan `-CheckSsh` setelah SSH aktif dan ulangi juga pada VLAN 30. Script memeriksa gateway dan IP sebelum uji TCP pada layanan lab. Bandingkan hasil izin dan penolakan dalam periode yang sama. Penolakan saja tidak membuktikan firewall bekerja jika layanan mati. Cek counter firewall dan status server.

## 6. Penutupan lab

Di WEB01 jalankan `docker compose down` dari root. Di MON01 jalankan `docker compose down` dari `monitoring` dalam shell dengan variabel masih diatur, lalu `unset GRAFANA_PASSWORD`. Volume histori dipertahankan. Simpan bukti tersanitasi sebelum mengembalikan snapshot satu set VM. Jangan memulihkan DC produksi dengan prosedur lab ini.
