import type { Metadata } from "next";
import { LegalPage, List, Part } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Syarat Program · Coupé", robots: { index: false } };

export default function TermsPage() {
  return (
    <LegalPage title="Syarat Program The Regulars">
      <Part title="Keanggotaan">
        <List
          items={[
            "Gratis. Daftar dengan nama, email dan nomor WhatsApp milik Anda sendiri.",
            "Satu akun per orang. [Usia minimum]",
            "Nomor telepon harus dikonfirmasi sebelum riwayat pembelian, hadiah dan manfaat bisa dipakai.",
          ]}
        />
      </Part>
      <Part title="Stempel">
        <List
          items={[
            "Diberikan untuk pembelian yang tercatat atas nomor Anda, menurut aturan yang berlaku: [aturan stempel dan batas harian].",
            "Ditarik bila transaksi dibatalkan atau uang dikembalikan.",
            "Tidak dapat diuangkan atau dipindahkan ke orang lain. [perlu konfirmasi]",
            "Masa berlaku: [diputuskan Coupé].",
          ]}
        />
      </Part>
      <Part title="Hadiah">
        <List
          items={[
            "Tukarkan stempel dengan hadiah yang tersedia. Anda mendapat kode yang berlaku beberapa menit.",
            "Bila kode tidak dipakai atau dibatalkan, stempel kembali.",
          ]}
        />
      </Part>
      <Part title="Level dan manfaat">
        <List
          items={[
            "Level dihitung dari total belanja 12 bulan terakhir, sehingga dapat naik dan turun.",
            "Manfaat mengikuti level saat ini dan batas pemakaiannya (setiap kunjungan, sebulan sekali, atau di bulan ulang tahun).",
          ]}
        />
      </Part>
      <Part title="Perubahan dan penyalahgunaan">
        <p>
          Coupé dapat mengubah atau menghentikan program dengan pemberitahuan [jangka waktu]. Akun yang disalahgunakan dapat
          diblokir.
        </p>
      </Part>
    </LegalPage>
  );
}
