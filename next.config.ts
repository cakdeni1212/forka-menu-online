import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Supaya bisa dites dari HP di WiFi yang sama (buka http://IP-MAC:PORT)
  allowedDevOrigins: ["192.168.1.41", "192.168.1.83"],
  images: {
    // Foto produk yang nanti di-upload lewat Admin disimpan di Supabase Storage
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
};

export default nextConfig;
