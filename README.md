# Impulse Finance — Outils financiers et juridiques

Application web interne du cabinet, en deux briques : **Outils financiers** (prévisionnel, valorisation, reporting)
et **Outils juridiques** (dossier permanent, formalités, actes, signature Yousign, dépôt INPI).
Accès sur invitation uniquement, pour les collaborateurs et, dans des espaces étanches, pour les cabinets confrères.

> [Architecture cible](./ARCHITECTURE.md) — Le passage à PostgreSQL sur VPS, Better Auth et Cloudflare R2 est prévu. Les instructions ci-dessous décrivent encore la version Supabase.

## Fonctionnalités (v0.1)

- **Prévisionnel mensuel sur 1 à 10 ans** : chiffre d'affaires par activité (croissance, saisonnalité, TVA, coût d'achat),
  charges externes fixes ou en % du CA, personnel (entrées/sorties, charges patronales, augmentations), impôts et taxes,
  investissements et amortissements, emprunts (annuités constantes, différé, emprunts existants), apports en capital et
  en compte courant, BFR (délais clients/fournisseurs, stock), TVA au réel mensuel, IS (taux réduit PME, report des
  déficits), dividendes.
- **États générés** : synthèse et courbe de trésorerie, compte de résultat et SIG (annuel et mensuel), plan de trésorerie
  mensuel, bilan, plan de financement, indicateurs (marge d'EBE, CAF, seuil de rentabilité, BFR).
  Le moteur vérifie à chaque mois que **actif = passif** et que le plan de financement explique la variation de trésorerie.
- **Import Pennylane** : la balance de l'exercice clos (API v2, `trial_balance`) alimente le bilan d'ouverture.
- **Scénarios** pessimiste / central / optimiste : écarts paramétrables (CA, taux de coût variable, charges fixes,
  masse salariale, délai clients) ; sélecteur du scénario présenté ; comparatif chiffré et graphique de trésorerie ;
  section dédiée dans le rapport et onglet dans l'export Excel.
- **Acomptes d'IS** : quatre acomptes de 25 % de l'IS de l'exercice précédent (réel N-1 pour le premier exercice),
  dispense sous 3 000 €, solde ou remboursement après la clôture ; créance d'IS au bilan si les acomptes excèdent l'IS.
- **Contribution sociale sur l'IS** (CGI art. 235 ter ZC) : 3,3 % de l'IS après abattement de 763 000 €, exonération
  des PME (CA ≤ 7 630 000 € et capital détenu à 75 % par des personnes physiques), payée avec les acomptes et le solde.
  Le taux réduit de 15 % est appliqué seulement si CA < 10 M€ et même condition de détention.
- **Export Excel** des états.

### Valorisation
- **Diagnostic** en 8 rubriques (présentation, marché, concurrence, clients, moyens, équipe, juridique, SWOT et incidence
  sur la valeur), avec suivi de complétude.
- **Comptes historiques** sur 1 à 5 exercices (compte de résultat et bilan), importés de Pennylane exercice par exercice.
- **Retraitements** (rémunération normative du dirigeant, loyers, non-récurrent…) avec effet d'impôt, et **normatif**
  pondéré par exercice (IS recalculé, exceptionnel exclu au choix).
- **Méthodes** : patrimoniale (ANC, ANCC, goodwill par la rente abrégée), multiples (CA, EBE, REX, PER),
  capitalisation de la rentabilité, reprenabilité (capacité d'endettement d'un repreneur), DCF à partir du normatif ou
  **du prévisionnel du dossier** (Gordon-Shapiro). Passage valeur d'entreprise → titres : dette nette, comptes
  courants, ajustements.
- **Synthèse** : méthodes retenues, pondérations, fourchette, valeur arrêtée, graphique comparatif.
- **Rapport d'évaluation** PDF : lettre de l'évaluateur modifiable, synthèse, diagnostic, SWOT, comptes historiques,
  retraitements et normatif, une page par méthode, conclusion — même charte que le prévisionnel.
- **Multi-cabinets** : chaque cabinet est une organisation isolée par la sécurité de la base (RLS Postgres).
  Rôles : administrateur, collaborateur, lecture seule.

### Reporting
- **Réel mensuel** importé de Pennylane (mois par mois) ou d'un **FEC** de n'importe quel logiciel (lu dans le
  navigateur ; seuls les totaux mensuels par compte sont enregistrés).
- **Mapping** automatique sur le plan comptable général, reclassements par racine de comptes.
- **Budget** relié à un prévisionnel du dossier (scénario sélectionné).
- **Compte de résultat** : réel (mois, trimestre, exercice), réel/budget du mois et cumulé, comparatif N-1,
  atterrissage (réel à date + budget restant), SIG.
- **Bilan** mensuel, **trésorerie** et BFR, **indicateurs** (marges, délais clients/fournisseurs/stocks, BFR en jours,
  endettement, liquidité), **top 10 clients et fournisseurs** (comptes auxiliaires).
- **Synthèse** visuelle, commentaire du mois et **rapport mensuel PDF**.
- **Trois formats** au choix : *Diagnostic financier* (analyse multi-exercices, SIG, bilan, tableau de financement,
  structure financière, ratios), *Présentation bilan* (diapositives par thème avec points clés et mode plein écran pour
  le rendez-vous de fin d'exercice), *Reporting mensuel* (indicateurs du mois, budget, N-1, atterrissage).
- **Modèles sectoriels** : CHR, hôtellerie, BTP, commerce, services et conseil, SaaS — découpage du CA par nature,
  indicateurs de gestion (ticket moyen, ratio matières, RevPAR, sous-traitance, taux de marque, TJM, ARR, attrition…)
  et saisie mensuelle des données hors comptabilité.

## Outils juridiques (v0.7)

- **Dossier permanent** par société : identité, personnes (physiques et morales, filiation pour la non-condamnation),
  répartition du capital (pleine propriété, nue-propriété, usufruit), dirigeants, commissaires aux comptes,
  bénéficiaires effectifs, clauses statutaires, historique. **Import depuis le RNE de l'INPI** à partir du SIREN.
- **Formalités** en 7 étapes : société → opérations → décision → actes → signature → dépôt INPI → clôture.
  Familles : opérations courantes et exceptionnelles (AGOA, conventions, rémunération, mandats, CAC, capitaux propres,
  dénomination, objet, siège, exercice, prorogation, clauses, capital, cessions, dissolution, liquidation, sommeil, TUP,
  décisions libres, bénéficiaires effectifs), constitution (SAS, SASU, SARL, EURL, SCI, SC), transformation, actes
  juridiques et administratifs, refonte des statuts. Mode « saisie d'opérations déjà réalisées » pour tenir l'historique.
- **Actes rédigés par le cabinet** (aucun texte repris d'un éditeur) : procès-verbaux, décisions de l'associé unique ou
  unanimes, décisions du dirigeant, convocation, feuille de présence, rapport de gestion, rapport sur les conventions,
  statuts à jour ou constitutifs, annonce légale, déclaration de non-condamnation, attestation de domiciliation,
  DBE, ordre de mouvement, acte de cession, pouvoir, extrait du registre. Aperçu, informations manquantes surlignées,
  texte des résolutions modifiable, export **Word et PDF** et archive ZIP.
  **Chaque modèle doit être relu et validé par un juriste du cabinet avant usage sur un dossier client.**
- **Pennylane** : reprise du résultat, du chiffre d'affaires, des capitaux propres, du report à nouveau et de la
  réserve légale pour l'approbation des comptes.
- **Yousign** (API v3) : envoi des actes à signer avec placement automatique des cadres de signature, suivi par webhook,
  actes signés archivés dans le stockage privé `actes`.
- **Guichet unique INPI** (API mandataire) : création du brouillon de formalité ; pièces, paiement et validation se
  terminent sur le guichet unique. La structure envoyée est à valider sur l'environnement de démonstration de l'INPI.
- **Chaînage** : la clôture reporte les effets des opérations dans le dossier permanent (capital, siège, dirigeants…)
  et ajoute l'opération à l'historique.

### Mise en route des outils juridiques
1. SQL Editor → exécuter `supabase/migrations/0003_juridique.sql` (après 0001 et 0002).
2. Paramètres → Intégrations (administrateur du cabinet) :
   - **Yousign** : clé API (commencer en bac à sable), puis dans Yousign déclarer le webhook
     `https://app.impulse-finance.fr/api/yousign/webhook` et coller son secret.
   - **INPI** : identifiant et mot de passe du compte e-procédures habilité à l'API (RNE et guichet unique mandataire),
     environnement « Démonstration » pour les essais.
3. Les clés sont stockées dans `org_secrets`, sans aucune lecture possible depuis le navigateur.

## Architecture

| Élément | Choix |
|---|---|
| Interface et serveur | Next.js 14 (App Router), TypeScript, Tailwind |
| Comptes et base | Supabase (Auth + Postgres avec Row Level Security), région UE |
| Calculs | `src/lib/forecast`, `valuation`, `reporting` — TypeScript pur, testé (`npm test`) |
| Actes juridiques | `src/lib/legal` — catalogue des opérations, rédaction, statuts, rendu Word (docx) et PDF (pdfkit) |
| Hébergement conseillé | Vercel, sur un sous-domaine du site du cabinet (ex. `app.impulse-finance.fr`) |

## Mise en route

### 1. Supabase
1. Créer un projet sur supabase.com (région **Europe — Paris ou Francfort**).
2. SQL Editor → exécuter `supabase/migrations/0001_init.sql`.
3. Authentication → Providers → Email : **désactiver « Allow new users to sign up »** (accès sur invitation seulement).
4. Authentication → URL Configuration : Site URL = `https://app.impulse-finance.fr`, ajouter `https://app.impulse-finance.fr/**` aux Redirect URLs.
5. Authentication → Email Templates → *Invite user* : remplacer le lien par
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/compte`
   (même principe pour *Reset password* avec `type=recovery`).
6. Pour des e-mails envoyés depuis le domaine du cabinet : Project Settings → Auth → SMTP (Brevo, Mailjet, Office 365…).

### 2. Premier compte administrateur
Authentication → Users → *Invite user* avec votre e-mail, puis exécuter le bloc « Amorçage » en bas du fichier SQL
(il crée l'organisation IMPULSE FINANCE et vous en rend administrateur et administrateur de la plateforme).

### 3. Déploiement Vercel
1. vercel.com → *Add New Project* → importer ce dépôt GitHub.
2. Variables d'environnement (voir `.env.example`) : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`.
3. Settings → Domains → ajouter `app.impulse-finance.fr`, puis créer chez votre registraire DNS l'enregistrement
   `CNAME app → cname.vercel-dns.com`.
4. Sur le site du cabinet, ajouter un lien « Espace outils » vers `https://app.impulse-finance.fr`.

### 4. Inviter des utilisateurs
- **Collaborateurs** : Paramètres → Inviter un utilisateur.
- **Confrères** : Paramètres → Cabinets confrères → « Ouvrir un accès confrère ». Le confrère obtient son propre espace ;
  ses dossiers ne sont visibles que par les membres de son cabinet.

### 5. Pennylane par dossier
Dans Pennylane (société cliente) : Paramètres → Connectivité → Développeurs → générer un jeton API v2 avec le droit
`trial_balance:readonly`, puis le coller sur la page du dossier. Le jeton n'est lu que côté serveur.

## Développement

```bash
cp .env.example .env.local   # renseigner les clés Supabase
npm install
npm run dev                  # http://localhost:3000
npm test                     # tests du moteur et du mapping Pennylane
```

## Hypothèses de calcul à connaître
- Mois de 30 jours pour les délais de paiement ; créances et dettes d'ouverture réglées le premier mois.
- Charges sociales et TVA payées M+1 ; salaires bruts décaissés le mois même.
- IS calculé à la clôture ; acomptes aux 3e, 6e, 9e et 12e mois de l'exercice ; solde 5 mois après une clôture au
  31/12 (paramétrable). La contribution exceptionnelle des entreprises de plus de 1 Md€ de CA n'est pas modélisée.
- Dividendes prélevés sur le résultat positif, versés 6 mois après la clôture.

## Feuille de route
3. Export PDF du dossier prévisionnel aux couleurs du cabinet, scénarios (pessimiste / central / optimiste), acomptes d'IS.
