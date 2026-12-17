/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverComponentsExternalPackages: ["exceljs", "pdfkit", "docx", "jszip"] },
};
export default nextConfig;
