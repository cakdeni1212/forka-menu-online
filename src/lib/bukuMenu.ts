/**
 * Halaman buku menu (dari PDF "beverage menu forka", diubah jadi JPG 1131x1600 supaya ringan di HP).
 * Ganti buku menu: taruh gambar baru di public/buku-menu/ lalu sesuaikan daftar ini.
 */
export const BUKU_MENU = Array.from({ length: 7 }, (_, i) => `/buku-menu/hal-${i + 1}.jpg`);
export const BUKU_W = 1131;
export const BUKU_H = 1600;
