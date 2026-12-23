import type { Metadata } from "next";
import { LegalPage, List, Part } from "@/components/LegalPage";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Pemberitahuan Privasi · Coupé", robots: { index: false } };

export default function PrivacyPage() {
  return (
    <LegalPage title="Pemberitahuan Privasi">
      <Part title="Siapa yang mengelola data Anda">
        <p>
          Coupé, {site.address}, menentukan bagaimana data anggota The Regulars dipakai. JEXA membuat dan menjalankan
          sistemnya atas nama Coupé.
        </p>
      </Part>
      <Part title="Data yang dikumpulkan dan alasannya">
        <List
          items={[
            "Nama: untuk menyapa Anda dan agar kasir mengenali Anda.",
            "Email: untuk masuk ke akun dan pemberitahuan akun.",
            "Nomor WhatsApp: untuk menemukan kartu Anda di kasir dan memastikan nomor itu milik Anda.",
            "Tanggal dan bulan lahir (boleh dikosongkan, tanpa tahun): untuk manfaat ulang tahun.",
            "Pembelian yang terhubung dengan nomor Anda (waktu, jumlah, barang): untuk stempel, level dan riwayat.",
            "Stempel, hadiah, manfaat yang diberikan, dan persetujuan Anda.",
          ]}
        />
      </Part>
      <Part title="Pihak lain yang menerima data">
        <List
          items={[
            "Runchise (sistem kasir Coupé): nama, nomor telepon dan email.",
            "Resend (pengiriman email, berbasis di Amerika Serikat): alamat email dan isi email.",
            "Cloudflare: lalu lintas situs.",
            "WhatsApp (Meta): bila Anda mengirim pesan kepada kami.",
          ]}
        />
        <p>Kami tidak menjual data Anda.</p>
      </Part>
      <Part title="Berapa lama disimpan">
        <p>Selama Anda menjadi anggota. Data pembelian: [masa simpan diputuskan Coupé].</p>
      </Part>
      <Part title="Hak Anda">
        <List
          items={[
            "Melihat data Anda di halaman anggota, atau meminta salinan lengkap kepada kami.",
            "Memperbaiki data: nama di halaman Profil; email, telepon dan tanggal lahir lewat kasir.",
            "Menarik persetujuan menerima penawaran, kapan saja, di halaman Profil.",
            "Menghapus akun di halaman Profil. Nama, email, telepon dan tanggal lahir dihapus; catatan stempel disimpan tanpa identitas. Data pelanggan di sistem kasir dihapus atas permintaan Anda.",
          ]}
        />
      </Part>
      <Part title="Keamanan">
        <p>
          Akses admin memakai akun bernama dan dicatat. Bila terjadi kebocoran data, kami memberi tahu sesuai ketentuan
          Undang-Undang Pelindungan Data Pribadi (UU 27/2022).
        </p>
      </Part>
      <Part title="Menghubungi kami">
        <p>
          <a href={site.whatsappUrl} className="underline">
            WhatsApp Coupé
          </a>
          , atau langsung di kedai. [Email kontak privasi]
        </p>
      </Part>
    </LegalPage>
  );
}
