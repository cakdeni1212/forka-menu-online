import { Suspense } from "react";
import MenuClient from "./MenuClient";

export default async function MenuPage({ params }: { params: Promise<{ outlet: string }> }) {
  const { outlet } = await params;
  return (
    <Suspense fallback={null}>
      <MenuClient outletSlug={outlet} />
    </Suspense>
  );
}
