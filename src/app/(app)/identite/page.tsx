import { redirect } from "next/navigation";
import { IdentityView } from "@/components/identity/identity-view";
import { PUBLIC_SECTIONS } from "@/lib/sci";
import { getSession } from "@/lib/server/session";
import { privateSections } from "@/lib/server/sci-private";

export const metadata = { title: "Identité · SCI Pialgo" };

export default async function IdentityPage() {
  // Le RIB n'est rendu que pour une session valide (le layout vérifie aussi).
  if (!(await getSession())) redirect("/login");
  const [rib, associes] = privateSections();
  const [identification, activite, fiscalite, formalites] = PUBLIC_SECTIONS;
  return <IdentityView sections={[identification, rib, activite, fiscalite, associes, formalites]} />;
}
