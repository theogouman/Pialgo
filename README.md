# SCI Pialgo

Espace privé de la SCI familiale : connexion par code à usage unique envoyé par e-mail, puis accès aux documents stockés dans la base Notion « Documents ».

Stack : Next.js 16 (App Router), Tailwind CSS 4, Motion, pdf.js.

## Démarrer

```bash
npm install
cp .env.example .env.local   # puis compléter
npm run dev
```

Sans Gmail configuré, en développement, le code OTP est affiché dans la console du serveur.

## Configuration

| Variable | Rôle |
| --- | --- |
| `AUTH_SECRET` | Signe les sessions (30 jours) et les défis OTP. Obligatoire en production. |
| `NOTION_TOKEN` | Jeton d'une intégration Notion **connectée à la base Documents** (menu ••• de la base → Connexions). |
| `GMAIL_*` | Envoi des codes depuis le compte Gmail `GMAIL_USER`, en OAuth2 (Gmail API) ou mot de passe d'application. |
| `AUTH_EMAILS` | Liste blanche des adresses autorisées (JSON `{"theo":["…"],"corine":["…"],…}`), hors du dépôt. |
| `SCI_RIB`, `SCI_ASSOCIES` | RIB et associés affichés dans l'onglet Identité (JSON), hors du dépôt. |
| `UPSTASH_REDIS_REST_*` | Compteur de tentatives et anti-renvoi des codes. Sans lui, stockage mémoire : pas fiable en serverless. |

## Authentification

- Liste blanche côté serveur, dans la variable `AUTH_EMAILS` (jamais dans le code) : Théo, Corine, Mélanie, Laura ; une personne peut avoir plusieurs adresses.
- Code à 4 chiffres, valable 10 min, 5 essais max (compteur incrémenté avant comparaison), renvoi possible toutes les 30 s.
- Session : JWT HS256 en cookie `httpOnly`, vérifié par `src/proxy.ts` sur toutes les pages et API.
- Les fichiers Notion passent par `/api/files/[pageId]/[index]` (session requise, page vérifiée comme appartenant à la base) : les URL Notion signées ne sont jamais exposées.

## Base Notion

Propriétés lues : `Nom` (titre), `Descriptions` (texte), `Fichiers` (fichiers), `Date d'ajout` (date, tri décroissant). Miniatures : image → l'image ; PDF → 1re page rendue avec pdf.js dans le navigateur ; autre → couverture générée.

Cache local (`src/components/documents/file-cache.ts`) : fichiers, miniatures et pages rendues sont gardés dans le Cache Storage du navigateur, versionnés par la date de modification Notion (un document modifié est rechargé, l'ancienne version purgée). Un document déjà ouvert ne relance aucune requête. Le cache est vidé à la déconnexion.

## Transition « zoom » réutilisable

`src/components/zoom/` — moteur (`engine.ts`) + composants React (`zoom.tsx`) :

```tsx
<ZoomProvider>
  <button onClick={() => open(id)}>
    <ZoomSource id={id} className="rounded-[18px]">…miniature…</ZoomSource>
  </button>

  <ZoomPresentation
    getMeta={(id) => ({ aspect: 16 / 9, align: [0.5, 0.5] })}   // ratio naturel du contenu de l'objet
    renderObject={(id) => <img … className="size-full object-cover" />}
  >
    {(id) => (
      <>
        <ZoomSecondary>…barre, bouton fermer…</ZoomSecondary>
        <ZoomTarget className="aspect-[4/3] rounded-[24px]" />   {/* où l'objet se pose */}
        <ZoomSecondary>…titre, texte, actions…</ZoomSecondary>
      </>
    )}
  </ZoomPresentation>
</ZoomProvider>
```

Principe : un seul objet (jamais de doublon), interpolé chaque frame entre la position **mesurée en direct** de la source et celle de la destination, avec un ressort interruptible. Le contenu est mis à l'échelle uniformément (recadrage, jamais d'étirement) ; coins et ombre sont recalculés, donc jamais déformés. Fermeture par bouton, Échap, clic sur le fond, glisser vers le bas (souris ou doigt, seulement en haut du contenu) ou pincement ; la vitesse du doigt est transmise au ressort. Source invisible → retour au centre en fondu. « Réduire les animations » → simple fondu.

## Mode démo (développement)

`DEMO_DOCUMENTS=1 npm run dev` affiche des documents fictifs ; déposer `statuts.pdf` et `facade.png` dans `public/demo/` (non versionné).

## Historique (frise)

Page `/historique` : lecture de la base Notion « Historique » (Nom, Date, Thème, État, Résumé + contenu de la page).
L'intégration Notion doit avoir accès à cette base (connectée à la page « SCI Pialgo » ou à la base elle-même).

- Frise verticale à défilement verrouillé par paires (`use-pager.ts`) : le doigt fait glisser la page, puis un ressort doux (120/24) amène à la paire suivante en reprenant la vitesse du doigt ; molette/trackpad : un geste = une paire ; sauts lointains (retour au début, choix d'une période) en fondu flouté.
- Une boule par événement, une boule cerclée au début de chaque mois, l'écart entre deux événements (« 6 jours plus tôt »), le trait qui se remplit en remontant le temps, la capsule du mois en cours (Text states swap de transitions.dev).
- Toucher une carte : elle devient une feuille du bas (fond flouté, poignée, fermeture en glissant vers le bas) ; un document ouvert depuis une décision propose « ‹ Décision » et ✕ (tout fermer). Capsule du mois cliquable : menu des périodes en verre dépoli. Bouton « Revenir au début » (cercle sur mobile, bouton à droite de la frise sur ordinateur). Fiche (même moteur zoom que les documents ; l'objet passe derrière le contenu et sert de surface). Contenu Notion rendu par `src/components/history/rich-content.tsx`, révélé ligne à ligne (Texts reveal).
- Mentions : un document de la base Documents devient une pastille qui s'agrandit en fiche document puis en visionneuse ; un autre événement ramène à sa carte et l'ouvre ; toute autre page reste du texte.
- Contenu mis en cache (serveur 5 min, appareil versionné par la date de modification Notion).
