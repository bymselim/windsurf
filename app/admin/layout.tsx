import { AdminVersionBar } from "@/components/admin/AdminVersionBar";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <AdminVersionBar />
      {children}
    </>
  );
}
