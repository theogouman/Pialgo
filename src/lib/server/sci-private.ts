import "server-only";
import type { IdentitySection } from "@/lib/sci";
import { env } from "./env";

/**
 * Informations privées de la SCI, hors du dépôt Git (public) : stockées dans les
 * variables d'environnement Vercel, lues côté serveur pour les seules personnes connectées.
 *
 *   SCI_RIB      JSON {titulaire, adresse, banque, domiciliation, bic, iban,
 *                      codeBanque, codeGuichet, compte, cle}
 *   SCI_ASSOCIES JSON [{nom, qualite, naissance, nationalite}]
 */
type Rib = {
  titulaire: string;
  adresse?: string;
  banque: string;
  domiciliation?: string;
  bic: string;
  iban: string;
  codeBanque?: string;
  codeGuichet?: string;
  compte?: string;
  cle?: string;
};
type Associe = { nom: string; qualite: string; naissance?: string; nationalite?: string };

function parse<T>(name: string): T | null {
  const raw = env(name);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    console.error(`[identité] ${name} n'est pas un JSON valide.`);
    return null;
  }
}

const groupIban = (iban: string) => iban.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim();

export function privateSections(): IdentitySection[] {
  const rib = parse<Rib>("SCI_RIB");
  const associes = parse<Associe[]>("SCI_ASSOCIES") ?? [];

  const ribSection: IdentitySection = {
    id: "rib",
    title: "Coordonnées bancaires",
    copyLabel: "Copier le RIB",
    empty: "Le RIB n'est pas encore renseigné.",
    fields: rib
      ? [
          { id: "titulaire", label: "Titulaire du compte", value: rib.titulaire, copy: rib.titulaire, hint: rib.adresse },
          { id: "iban", label: "IBAN", value: groupIban(rib.iban), copy: rib.iban.replace(/\s+/g, "") },
          { id: "bic", label: "BIC", value: rib.bic, copy: rib.bic },
          { id: "banque", label: "Banque", value: rib.banque, copy: rib.banque, hint: rib.domiciliation },
          ...(rib.codeBanque && rib.codeGuichet && rib.compte && rib.cle
            ? [
                {
                  id: "rib-detail",
                  label: "RIB (banque · guichet · compte · clé)",
                  value: `${rib.codeBanque} ${rib.codeGuichet} ${rib.compte} ${rib.cle}`,
                  copy: `${rib.codeBanque} ${rib.codeGuichet} ${rib.compte} ${rib.cle}`,
                },
              ]
            : []),
        ]
      : [],
  };

  const associesSection: IdentitySection = {
    id: "associes",
    title: "Gérance et associés",
    copyLabel: "Copier",
    empty: "Les associés ne sont pas encore renseignés.",
    fields: associes.map((a, i) => ({
      id: `associe-${i}`,
      label: a.qualite,
      value: a.nom,
      copy: a.nom,
      hint: [a.naissance && `Naissance : ${a.naissance}`, a.nationalite && `Nationalité ${a.nationalite.toLowerCase()}`]
        .filter(Boolean)
        .join(" · "),
    })),
  };

  return [ribSection, associesSection];
}
