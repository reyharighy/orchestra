# Baseline UI/UX editorial Swiss

> **Dokumen kerja.** Panduan ini mencatat baseline UI/UX editorial Swiss Podium sebagaimana diimplementasikan dan disempurnakan.
>
> **Melanjutkan:** [`002-organization-resource-access-management.md`](./002-organization-resource-access-management.md). Dokumen 003 hanya mengubah lapisan UI/UX di atas kontrak fungsional 002; tidak mengubah aturan akses, skema data, atau kontrak server action.

- **Branch:** `feat/swiss-editorial-ui` (dari `main` terbaru setelah 002)
- **Tanggal:** `2026-12-28`
- **Status:** baseline terimplementasi; penyempurnaan iteratif berjalan

## Tujuan dan ruang lingkup

Ganti antarmuka campuran card-and-slate Podium dengan satu baseline editorial Swiss di seluruh aplikasi:

- Bahasa visual bersama: eyebrow kecil huruf kapital dengan tracking, satu angka besar, judul atau deskripsi yang tenang, hairline, dan baris berbingkai datar alih-alih card bersarang dan bayangan.
- Token kertas/tinta netral dengan aksen slate gelap Podium yang sudah ada (deep slate di light mode, lifted slate di dark mode). Emas tidak diadopsi.
- Tema terang dan gelap dengan gelap sebagai default, disimpan per browser, dengan toggle di header/sidebar dan hotkey `d` di luar input teks.
- Shell terautentikasi: sidebar kiri persisten dengan organization switcher, navigasi sadar-peran, dropdown notifikasi in-app, tautan akun, toggle tema, dan sign out; drawer mobile.
- UX manajemen: catalog frame, row action menu, dialog untuk create/rename/delete/confirm, dan umpan balik server action dipertahankan.
- Halaman katalog khusus untuk workspace dan team, plus detail workspace, detail project, organization settings, dan profile.
- Landing dan autentikasi tetap halaman terpisah. Halaman autentikasi berbagi satu page frame editorial alih-alih slide view gabungan.
- Copy bahasa Inggris yang ringkas. Penjelasan panjang dipindahkan ke deskripsi singkat atau bantuan kontekstual.

Di luar lingkup: semantik autentikasi dan otorisasi, skema database, kontrak server action, path route, provider OAuth, siklus undangan, dan fitur eksekusi AI-agent yang ditunda. Server action yang ada tetap menjadi batas mutasi; perubahan interaksi UI tidak boleh melewatinya.

## Konteks yang dibawa dari 002

Dokumen 002 adalah baseline fungsional yang dipakai UI ini. Hal-hal berikut dari 002 harus dipertahankan:

- **Peran dan akses:** organization `owner`/`admin`/`member`, `workspace_admin` per workspace, dan team grant `editor`/`viewer` untuk workspace/project. Team grant adalah akses eksekusi AI-agent, bukan keanggotaan atau akses manusia. Rules lengkap ada di 002 bagian _Roles and capabilities_ dan _Membership, role, and ownership rules_.
- **Batas otorisasi:** otorisasi tetap di server action/domain, bukan di komponen UI. `session.activeOrganizationId` hanya konteks tampilan; server action wajib mengecek membership/role target.
- **Mutation boundary:** 29 server action di `src/app/dashboard/actions.ts` tetap menjadi satu-satunya jalur mutasi. Perubahan UI (dialog, row action menu, toast, pending state) tidak boleh menambah jalur mutasi baru atau melewati action tersebut.
- **Route dan surface 002:** `/dashboard`, `/dashboard/workspaces/[workspaceId]`, `/dashboard/projects/[projectId]`, `/dashboard/organizations/[organizationId]/settings`, `/profile`, `/invitations/[token]`, serta alur auth (`/sign-in-or-create`, `/verify-email`, `/reset-password`, `/profile/set-password`) dan landing `/`. Path dan perilaku unauthorized/missing (not-found tanpa bocor data) dipertahankan.
- **Perilaku domain yang tampil di UI:**
  - Organisasi tanpa organisasi menampilkan form create-organization; undangan masuk lewat `/invitations/[token]`.
  - Switcher organisasi memanggil `setActive`; fallback ke organisasi pertama bila session context stale/tidak ada, tanpa memutasi session.
  - Project grant dengan efek no-op tetap ditolak domain dan form-nya disabled.
  - Notifikasi in-app adalah `user_notification`; item unread bisa di-dismiss lewat action yang sudah ada.
  - Teams adalah entitas organization-level tanpa human membership; halaman teams hanya untuk aktor yang boleh mengelola teams.
  - Detail resource yang unauthorized/missing memakai not-found UI tanpa membocorkan data.
- **Data/runtime 002:** tidak ada perubahan schema atau aturan otorisasi di 003. Cleanup worker, email/invitation cooldown, dan kontrak response error tetap seperti 002.

Referensi silang: 002 bagian _Key source map_, _Dashboard, routes, and session context_, _Data model and persistence_, dan _Verification_.

## Baseline visual

- **Tipografi:** Geist sans untuk UI, Geist Mono untuk slug dan identifier. Eyebrow 10px, uppercase, medium weight, tracking 0.16em, muted. Judul memakai `text-2xl font-medium tracking-tight`; figure katalog memakai `text-5xl leading-none font-medium tracking-tight tabular-nums`.
- **Palet:** token kertas dan tinta oklch netral (`background`, `foreground`, `card`, `popover`, `secondary`, `muted`, `accent`, `border`, `input`, `destructive`) dengan aksen deep slate Podium untuk kontrol utama, aturan navigasi aktif, progress mark, dan focus ring. Tema gelap mengangkat aksen untuk kontras di permukaan mendekati hitam.
- **Geometri:** `--radius: 0rem`; permukaan hairline datar, tanpa bayangan dekoratif kecuali toast/dialog sementara. Kontrol terpilih memakai aksen sebagai aturan; hover memakai pergeseran latar muted.
- **Tema:** strategi class `next-themes`, default gelap, toggle terang, tanpa tema sistem, tanpa flash transisi.
- **Motion:** 160ms ease `[0.4, 0, 0.2, 1]` untuk baris/panel/toast yang masuk, motion skala dialog Radix, reduced-motion short-circuit. Spinner level route tidak emas/dekoratif.
- **Loading:** hairline `workspace-skeleton` atau tanda indeterminate dalam frame; figure katalog menampilkan hairline skeleton sampai siap. Toast tetap sementara dan dapat ditutup.

## Shell dan navigasi

- Shell client `AppShell` dengan sidebar desktop 280px dan drawer mobile beranimasi.
- Urutan sidebar: mark/wordmark Podium, organization switcher aktif, navigasi sadar-peran (Workspaces, Teams bila diizinkan, Organization settings bila diizinkan), lonceng notifikasi, lalu blok akun dengan tautan profile, role organisasi aktif, toggle tema, dan sign out.
- Notifikasi pindah dari halaman dashboard ke dropdown notifikasi shell; tiap item unread dapat di-dismiss lewat server action yang ada.
- Organization switcher tetap memanggil Better Auth `setActive` dan refresh; nilai sesi aktif yang stale atau hilang fallback ke organisasi pertama tanpa memutasi sesi.
- State not-found berada di dalam shell terautentikasi dengan tautan kembali ke workspaces.

## Halaman dan pola interaksi

- **Landing (`/`):** halaman editorial terpisah dengan header, copy hero, aksi akun utama, lapisan organization/workspace/project bergaris, dan field bermerek gelap. Tidak ada slide gabungan ke sign-in.
- **Halaman autentikasi:** `/sign-in-or-create`, `/forgot-password`, `/reset-password`, `/verify-email`, `/profile/set-password`, dan `/invitations/[token]` berbagi page frame editorial dengan header merek, toggle tema, tautan kembali bila perlu, dan konten dipisah hairline. Semua provider, tab, cooldown, dan return path yang ada tetap utuh.
- **Dashboard (`/dashboard`):** katalog workspaces dengan figure jumlah, deskripsi ringkas, satu aksi create utama yang membuka dialog, tautan baris dan row action menu, state kosong, dan state keanggotaan self-service untuk plain member.
- **Teams (`/dashboard/teams`):** katalog teams lingkup organisasi untuk pengguna yang boleh mengelola teams, dengan dialog create dan dialog rename/delete baris.
- **Detail workspace (`/dashboard/workspaces/[workspaceId]`):** header dengan tautan kembali, meta slug/role, dan menu aksi; section hairline untuk workspace admin, grant lingkup workspace, dan project. Form penugasan/grant/pembuatan terbuka di dialog; penghapusan dan aksi destruktif memakai dialog konfirmasi.
- **Detail project (`/dashboard/projects/[projectId]`):** header dengan tautan kembali dan menu aksi; section hairline untuk akses efektif, grant workspace yang diwarisi, dan grant khusus project. Form project grant mempertahankan guard no-effect dan terbuka di dialog.
- **Organization settings (`/dashboard/organizations/[organizationId]/settings`):** header dengan role badge; section untuk detail organisasi, anggota dan transfer kepemilikan, undangan, keanggotaan sendiri, dan penghapusan organisasi khusus owner. Operasi role/transfer/removal anggota memakai row menu; undangan memakai dialog plus cooldown kirim ulang dan konfirmasi revoke.
- **Profile (`/profile`):** shell bersama; header akun editorial; section untuk detail profil, akun tertaut, dan password.
- **Permukaan empty/loading/error:** semua skeleton dan editorial memakai token; detail resource unauthorized/missing mempertahankan respons not-found tanpa membocorkan data.

## Keputusan teknis

- Tambah dependency UI untuk primitif aksesibel dan tematisasi: `next-themes`, `clsx`, `tailwind-merge`, `class-variance-authority`, `motion`, `@radix-ui/react-alert-dialog`, `@radix-ui/react-dropdown-menu`, dan `@radix-ui/react-slot`.
- Pertahankan pola Next.js Cache Components (`await io()` plus Suspense) dan server action. Layout dashboard memuat shell sekali (sesi, organisasi, role aktif, permission, dan notifikasi unread); `getDashboardData` tidak lagi memuat notifikasi karena shell yang memiliki data itu.
- Bagikan perilaku submit action lewat satu client runner (`useActionRunner`: toast, router refresh/redirect, pending state) yang dipakai form inline, dialog, row menu, dan tombol cooldown. Aksi dialog dapat bernavigasi ke tujuan setelah sukses (misalnya menghapus workspace kembali ke katalog workspaces).
- Aksi mutasi dashboard hanya mengembalikan result state; client runner me-refresh route setelah menampilkan feedback. Server action tidak lagi memanggil `revalidatePath`, karena refresh RSC layout segera menutupi feedback sukses dengan meng-unmount baris/dialog pemicunya. Aksi profile mempertahankan revalidasi lingkup route-nya.
- Nonaktifkan overlay development indicator framework agar tidak menutupi blok akun sidebar saat development.
- Format tanggal bersama memakai UTC (`formatDateTimeUtc` / `formatDateUtc`) untuk kedaluwarsa undangan, notifikasi, transfer, dan metadata team.
- Tidak ada tabel database atau aturan otorisasi baru.

## Status implementasi

- [x] Token desain, theme provider, hotkey tema, dan primitif UI bersama
- [x] Shell aplikasi, organization switcher, dropdown notifikasi, dan layout dashboard
- [x] Katalog dashboard, halaman teams, detail workspace, detail project, organization settings
- [x] Profile, landing, halaman autentikasi, undangan, not-found, state loading
- [x] Update test dan cakupan UI baru (`ui-system.test.tsx`, update test detail/dashboard, cakupan integrasi loader teams)
- [x] Formatting, lint, typecheck, test, build, dan verifikasi browser

## Catatan implementasi utama

- Token ada di `src/app/globals.css`; aksen memakai slate gelap Podium (`--primary`, `--mark`, `--mark-field`) dengan varian lifted slate di dark mode.
- Primitif ada di bawah `src/components/ui/` (`button`, `alert-dialog`, `dropdown-menu`, `catalog-frame`, `page-header`, `section`, `capsule-badge`, `mode-toggle`, `toast-provider`, `type`).
- Shell dan auth frame: `src/components/app-shell.tsx`, `app-shell-frame.tsx`, `auth-shell.tsx`, `app-logo.tsx`, `brand-field.tsx`, `role-badge.tsx`, `src/lib/auth/shell.ts`, `src/app/dashboard/layout.tsx`.
- Aksi dashboard: `src/app/dashboard/action-form.tsx` (runner dan inline form), `action-dialog.tsx`, `row-action-menu.tsx`, `notification-menu.tsx`, `project-grant-form.tsx`.
- View: `dashboard-view.tsx`, `teams-view.tsx`, `teams/page.tsx`, `workspace-detail-view.tsx`, `project-detail-view.tsx`, `organization-settings-view.tsx`, `detail-views.tsx`, `dashboard/not-found.tsx`, `not-found.tsx` root.
- Loader teams: `src/lib/auth/teams.ts` (`getTeamsPageData`); helper tanggal UTC bersama: `src/lib/format-date.ts`.

## Verifikasi

- `pnpm format`, `pnpm check` (`eslint`, `next typegen && tsc --noEmit`, Prettier check) lulus.
- `pnpm test` dengan `DATABASE_URL` dari `.env.development`: **14 file test, 249 test lulus**. Cakupan mencakup ActionDialog, RowActionMenu, AppShell, dropdown notifikasi, TeamsView, dialog project grant, dialog self-removal workspace, dan perilaku loader `getTeamsPageData` yang baru, bersama seluruh suite domain/integrasi/server-action yang ada.
- `pnpm build` lulus dengan tabel route lengkap termasuk `/dashboard/teams`.
- Verifikasi browser terhadap stack development yang berjalan lulus 10 grup skenario tanpa error halaman atau console: landing gelap/terang dan toggle tema, route auth terpisah, dismiss shell/organization context/notifications dropdown, create/rename workspace lewat dialog dan row menu, detail workspace, create/rename teams, grant lingkup workspace dan khusus project dengan akses efektif, organization settings dan dialog undangan, profile, not-found di dalam shell, halaman undangan tidak valid, dashboard terang, dan drawer mobile. Verifikasi hanya membuat record user/organization/session/notification sementara yang terisolasi dan menghapus semuanya setelahnya; data yang sudah ada tidak tersentuh. Screenshot disimpan di luar repositori untuk review.

## Catatan tertunda dan iterasi

- Iterasi mendatang dapat menyempurnakan wording, kepadatan, dan interaksi per layar setelah baseline digunakan.
- Tidak ada penyimpanan audit/riwayat, organisasi personal, project admin, human team membership, atau direct user grant yang diperkenalkan di sini.
