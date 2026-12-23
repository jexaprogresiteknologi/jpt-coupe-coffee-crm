# 08 — SOP kasir: The Regulars

Draf. Diperbarui setelah uji di kasir (spike S-03 dan S-04) dan dilatih ke kasir di tugas L-03.
Bagian bertanda **[cek]** bergantung pada hasil uji.

## Saat pelanggan memesan

1. Tanya: "Sudah member The Regulars, Kak?"
2. **Sudah member:** minta tunjukkan QR di HP.
   - Arahkan scanner ke QR saat kolom pencarian pelanggan di Runchise aktif. **[cek: cara membuka kolom
     pelanggan di layar kasir]**
   - Kalau scanner tidak membaca, ketik nomor HP yang tertulis di bawah QR.
   - Pastikan nama yang muncul sama dengan nama di HP pelanggan.
3. **Belum member:** "Daftar gratis di coupecoffee.id/member, langsung dapat kartu stempel."
   Jangan mendaftarkan pelanggan memakai nomor HP kasir atau nomor lain.
4. Selesaikan pesanan dan pembayaran seperti biasa. Stempel masuk otomatis setelah dibayar, dalam
   sekitar satu menit.

## Saat pelanggan menukar hadiah

1. Pelanggan membuka kode hadiah di HP (contoh `RG-7K4Q9M`) dengan hitungan mundur.
2. Masukkan kode di kolom promo Runchise. **[cek: langkah memasukkan kode promo]**
3. Kalau Runchise menolak kode: kode mungkin sudah kedaluwarsa atau sudah dipakai. Minta pelanggan
   membatalkan kode di HP (stempel kembali) lalu membuat kode baru.
4. Jangan memberi diskon manual sebagai pengganti kode.

## Yang tidak boleh

- Memakai QR atau nomor milik orang lain untuk mengumpulkan stempel.
- Menempelkan member ke pesanan orang lain.
- Menukar poin Runchise langsung di kasir (fitur ini dimatikan untuk program ini).

## Kalau ada masalah

- "Stempel saya tidak masuk": catat nomor struk dan nama, laporkan ke pemilik. Pemilik bisa menambah
  stempel di halaman admin dengan alasan "lupa scan".
- Pesanan dibatalkan (void) atau di-refund: stempel ditarik otomatis. Jelaskan ke pelanggan bila bertanya.

## Halaman Counter di CRM (`/admin/counter`)

Kasir masuk dengan akun berperan **Cashier**, di HP atau tablet di samping layar Runchise. **[cek: uji di
perangkat kasir yang dipakai]**

- **Pelanggan menunjukkan kode hadiah:** ketik kodenya di *Reward code*, tekan **Use code**, lalu berikan
  hadiah yang tertulis. Kalau ditolak, baca pesannya; jangan berikan hadiah.
- **Manfaat level:** ketik nomor member atau nomor HP di *Find a member*. Tekan **Give** pada manfaat
  yang diberikan. Manfaat bulanan dan ulang tahun hanya bisa sekali.
- **Nomor belum dikonfirmasi:** periksa bahwa pesan WhatsApp dengan kode yang tertulis datang dari nomor
  itu (atau pelanggan menunjukkannya di HP dengan nomor itu), lalu tekan **Confirm number**. Jangan
  konfirmasi tanpa melihatnya.
