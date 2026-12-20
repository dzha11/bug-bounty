import type { Metadata } from "next";
import { MeView } from "./me-view";

export const metadata: Metadata = { title: "My account · CyberHunt KZ" };

export default function MePage() {
  return <MeView />;
}
