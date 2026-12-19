# Impulse Finance · Architecture cible

**Note de conception pour l’équipe technique** · 19 décembre 2026 · Dépôt examiné au commit `45db626`

Les décisions confirmées sont un démarrage sur une base vide, l’abandon de Supabase, un hébergement sur VPS, PostgreSQL, Better Auth pour l’identité et Cloudflare R2 pour les images. Les autres composants, les objectifs de reprise et le stockage des actes ci-dessous restent des recommandations. Cette note décrit la cible et les critères pour la valider.

## 1. Ce que l’on garde, ce que l’on remplace

Conserver les écrans Next.js, les moteurs de calcul et de génération d’actes dans `src/lib`, ainsi que les jeux de tests. Faire évoluer l’application vers un monolithe modulaire TypeScript avec trois processus déployables séparément.

| Processus | Responsabilités | Limites |
|---|---|---|
| Web · Next.js | Édition, aperçus, affichage des versions et des conflits | Aucun identifiant PostgreSQL ou R2. Les totaux affichés en brouillon restent indicatifs. |
| API · NestJS | Better Auth, sessions, droits du cabinet, validation, calcul de référence, transactions, historique et accès aux fichiers | Seul point d’entrée des commandes métier. Aucun appel réseau long dans une transaction SQL. |
| Worker · Node.js | Traitement des imports, rapports, signatures, dépôts et rapprochements | Rôle SQL dédié, droits limités par tâche, reprise après incident et file d’échecs visibles. |

Organiser le dépôt en `apps/web`, `apps/api`, `apps/worker`, `packages/domain`, `packages/contracts` et `db/migrations`. Les modules métier partagent les types et les fonctions de calcul pures. Ils communiquent par des services explicites. Une transaction peut ainsi réunir dossier, formalité et audit. Extraire un service seulement si la charge ou le cloisonnement l’exige.

**Inventaire du code actuel.** 25 fichiers de `src` mentionnent Supabase. Les trois migrations existantes s’appuient notamment sur `auth.users`, `auth.uid()` et `storage.buckets`. La connexion par mot de passe ou lien, les invitations, le changement de cabinet et les routes d’administration doivent être repris. Une simple modification de l’URL de connexion laisserait ces fonctionnalités sans équivalent.

## 2. Déploiement et disponibilité

**Pilote sur un VPS.** Isoler le reverse proxy, Next.js, l’API, le worker et PostgreSQL sur des réseaux privés distincts. Exposer le service web en HTTPS. Restreindre l’administration à un accès privé. Ne publier ni le port PostgreSQL, ni les tableaux de supervision. Limiter CPU et mémoire des tâches PDF et Excel. Une panne de cette machine coupe toute l’application.

**Budget de départ pour le pilote.** Réserver à titre d’essai 512 Mio au web, 512 Mio à l’API incluant Better Auth et 768 Mio au worker, avec une seule génération de rapport à la fois. Ce budget de 1,75 Gio exclut PostgreSQL, le système et les autres services. Mesurer les pics de connexion et de génération simultanés avant de fixer les plafonds.

**Production recommandée si la continuité est prioritaire.** Deux nœuds applicatifs derrière un répartiteur avec sondes de santé, deux nœuds PostgreSQL séparés du calcul applicatif et placés sur des hôtes physiques distincts. Prévoir aussi la disponibilité des sessions PostgreSQL, des clés et du répartiteur. Pour une bascule manuelle, isoler l’ancien primaire avant promotion et tester le retour. Une bascule automatique demande un mécanisme de quorum indépendant et une protection contre deux primaires actifs.

| Incident | Objectif proposé | Comportement attendu |
|---|---|---|
| Perte du primaire seul | Aucune écriture confirmée perdue si la réplique synchrone est saine et promue | Les écritures critiques attendent une confirmation durable. En cas de perte de la réplique, suspendre ces écritures plutôt que dégrader silencieusement la garantie. |
| Perte du site ou erreur humaine | Au plus 5 minutes de données perdues et reprise en 60 minutes, à mesurer | Sauvegardes de base et archivage continu des journaux WAL hors site. Restaurer dans un environnement isolé puis réconcilier les fichiers et événements. |
| R2, Pennylane, Yousign ou INPI indisponible | Conserver toute demande acceptée | Afficher l’état en attente ou à vérifier. Continuer les fonctions indépendantes. Aucun faux succès. |

Ces objectifs ne sont acquis qu’après un exercice chronométré sur un volume représentatif. Conserver une copie indépendante des objets critiques avec des accès distincts, les configurations et la procédure de récupération des clés. Contrôler les sauvegardes chaque jour et répéter la restauration complète chaque mois. Une réplique peut reproduire une erreur de suppression.

## 3. Nouvelle suite de migrations PostgreSQL

Créer un historique neuf, applicable automatiquement à une base vide. Conserver les anciennes migrations dans l’historique Git et les exclure de l’exécution. Utiliser du SQL versionné, un compte de migration distinct et un verrou d’exécution. Tester chaque migration sur une base vierge en intégration continue.

| Migration proposée | Contenu et règle à vérifier |
|---|---|
| `001_identity` | Générer et relire le SQL Better Auth selon la version et les extensions retenues. Créer les tables d’identité et de session avant celles des invitations, cabinets et adhésions. Référencer l’identifiant utilisateur stable de Better Auth dans les adhésions. L’administrateur plateforme ne reçoit aucun accès implicite aux dossiers clients. |
| `002_tenancy` | Dossiers, clés uniques sur `(org_id, id)`, contrôles RLS, permissions minimales. Chaque enfant référence le couple cabinet et dossier. |
| `003_finance` | Projets, révisions, hypothèses, valeurs publiées, imports et lignes agrégées. Relier budgets et valorisations à une révision précise du prévisionnel du même dossier. |
| `004_legal` | Versions de la société, formalités, transitions autorisées, décisions et signatures. Une clôture par formalité. Prévoir le parcours distinct de reprise d’une opération déjà réalisée. |
| `005_files` | Fichiers et rattachements, cabinet, clé R2 unique, empreinte, taille, type reconnu, état et date de validation. Références aux logos, couvertures et actes. |
| `006_reliability` | Journal d’audit, clés d’idempotence, événements reçus et tâches à émettre. Ajouter les politiques et tests de cloisonnement à chaque table dès sa création. |

### Identité et séparation des cabinets

Intégrer **Better Auth dans le processus NestJS**. Better Auth gère les comptes, les mots de passe, la double authentification et les sessions PostgreSQL. NestJS gère les invitations, adhésions et droits par cabinet. PostgreSQL applique les politiques de sécurité par ligne sur les données métier. L’intégration NestJS référencée par Better Auth est maintenue par la communauté. Épingler les versions et tester la gestion des cookies ainsi que la conservation du corps brut des webhooks Yousign à chaque mise à niveau.

**Parcours proposé pour la première version**

1. Fermer l’inscription publique. L’invitation est liée à une adresse vérifiée, un cabinet et un rôle validé côté serveur. Consommer le jeton une seule fois avant d’accorder l’adhésion. Un utilisateur déjà inscrit conserve son identité unique.
2. Utiliser la connexion par mot de passe et exiger une deuxième étape TOTP pour les administrateurs. Restreindre les droits d’administration jusqu’à validation de cette étape. Prévoir des codes de récupération et tester la révocation des sessions après récupération.
3. Proposer de désactiver initialement la connexion directe par lien e-mail. Par défaut, le module 2FA ne déclenche pas le défi sur ce parcours. Avant de le réactiver, exclure toute inscription automatique et prouver que les comptes privilégiés restent protégés.
4. Utiliser un cookie de session HttpOnly et Secure, avec contrôle d’origine. Vérifier les sessions en base sans cache de session dans le cookie pour que les révocations prennent effet dès la requête suivante. Tester qu’un retrait d’adhésion à un cabinet préserve les accès légitimes aux autres cabinets.

L’API valide la session, confirme l’adhésion et le rôle pour chaque commande, puis fixe l’identité et le cabinet **dans la transaction**. Le navigateur peut demander un changement de cabinet. Seule une adhésion valide l’autorise. Aucune valeur de contexte ne doit survivre à la réutilisation d’une connexion du pool. Sans contexte valide, refuser l’accès.

Le rôle applicatif ne possède pas les tables et n’a ni privilège superutilisateur ni `BYPASSRLS`. Activer la sécurité par ligne et forcer son application sur les tables concernées. Tester les politiques avec le rôle applicatif réel, y compris pour les traitements différés. Séparer les secrets des données métier. Utiliser des références vers un gestionnaire de secrets ou des valeurs chiffrées dont les clés restent hors de la base. Séparer les identifiants Pennylane par dossier et les accès Yousign et INPI par cabinet.

### Exactitude financière

Les moteurs actuels utilisent des nombres JavaScript. Définir avec le cabinet la précision des taux, le moment des arrondis et le traitement des écarts résiduels. Utiliser `numeric` en base et une bibliothèque décimale côté serveur avec transmission des décimaux sous forme de chaînes. Conserver les entrées flexibles en JSONB validé et versionné. Structurer les montants de référence, les liens et les statuts dans des colonnes contrôlées.

Pour publier un rapport, le serveur recalcule les résultats sur une révision figée. Il conserve entrées, scénario, règles d’arrondi, version du moteur, résultat et empreinte du document. Bloquer la publication si le bilan ou la variation de trésorerie ne se réconcilient pas selon les tolérances documentées. Comparer les calculs à des dossiers de référence validés par le cabinet avant toute bascule.

## 4. Quatre flux critiques

### Deux collaborateurs enregistrent le même projet

Aujourd’hui, `saveProject` remplace l’objet JSON entier. Le client devra fournir sa révision de départ. L’API effectue une écriture conditionnelle et incrémente la révision dans la même transaction. Si la révision a changé, elle renvoie un conflit HTTP 409 au client autorisé. L’interface conserve le brouillon et permet de comparer les différences. Ne jamais afficher « enregistré » après une mise à jour qui n’a affecté aucune ligne.

### Une formalité modifie la société

Aujourd’hui, `applyFormality` réalise deux écritures séparées. Dans la cible, verrouiller le dossier et la formalité dans un ordre constant, vérifier le rôle, la version de la société et les justificatifs requis selon l’opération. Enregistrer la nouvelle version, la clôture, l’audit et les tâches à exécuter dans une transaction unique. Un échec annule tout. Une nouvelle tentative portant la même clé et le même contenu doit retrouver le premier résultat. Rejeter la réutilisation de cette clé avec un contenu différent.

### Une signature est envoyée, mais la réponse réseau se perd

Écrire l’intention d’envoi en base dans la transaction métier. Un worker réclame ensuite la tâche avec un délai de prise en charge limité. Utiliser une clé stable côté prestataire si son API le permet. Si le résultat est inconnu, rechercher la demande existante avant toute répétition. Faute de preuve, demander une vérification humaine. Une file de tâches interne ne garantit jamais à elle seule un unique envoi chez un tiers.

Exposer le webhook Yousign hors de la redirection de connexion du navigateur. Vérifier la signature sur le corps brut avec le secret du bon cabinet, rattacher la demande au dossier et enregistrer durablement l’événement avant de répondre. Dédupliquer, contrôler les transitions tardives et rapprocher périodiquement l’état local de celui du fournisseur. Distinguer « signé » de « signé et archivé ». Un brouillon INPI ne vaut jamais confirmation de dépôt définitif.

### Les images et les actes sont conservés sur R2

Les composants actuels placent le logo du cabinet, le logo client et la couverture dans le JSON via des URL de données. Remplacer ces valeurs par des identifiants de fichiers. Utiliser deux espaces privés séparés, l’un pour les images et l’autre, si retenu, pour les actes signés. Utiliser la juridiction UE si c’est le périmètre d’hébergement choisi par le cabinet. Un simple indice de localisation ne suffit pas pour imposer cette restriction.

1. L’API contrôle le cabinet et le dossier puis crée une ligne en attente avec une clé aléatoire sans données personnelles.
2. L’image passe dans une zone temporaire. Contrôler taille, format réel et dimensions, puis décoder et réencoder les formats autorisés. Pour un acte signé, préserver les octets originaux.
3. Produire un objet final sous une nouvelle clé accessible en écriture uniquement au serveur. Vérifier son empreinte et sa taille avant de publier la référence en base. Traiter périodiquement les objets orphelins et les transferts incomplets.
4. Vérifier les droits à chaque demande de lecture. Pour les images, délivrer une URL de lecture courte. Pour les actes nécessitant révocation immédiate et traçabilité, faire transiter la lecture par l’API. Ne conserver aucun lien signé dans les journaux.
5. Pour les originaux, définir les durées de conservation avec le cabinet avant d’activer un éventuel verrouillage R2. Conserver une copie indépendante et vérifier son intégrité lors des restaurations.

## 5. Ordre de réalisation et conditions de lancement

| Lot | Livraison | Test qui autorise la suite |
|---|---|---|
| 1 | PostgreSQL vierge, identité, invitations, séparation des cabinets | Deux cabinets fictifs, trois rôles, invitation rejouée, MFA administrateur, changement de cabinet, session révoquée et réutilisation des connexions. Aucune donnée retournée hors périmètre. |
| 2 | Parcours complet dossier → prévisionnel → sauvegarde → rapport avec logo R2 | Deux navigateurs modifient la même révision. Aucun écrasement silencieux. Publication reproductible et fichier privé. |
| 3 | Valorisation, reporting, FEC et Pennylane | Import rejoué sans doublon. Montants rapprochés avec les exemples métier. |
| 4 | Formalités, Yousign, INPI et archivage | Simuler panne après première écriture, webhook double ou tardif, délai réseau et indisponibilité R2. Aucun envoi ambigu relancé automatiquement. |
| 5 | Préproduction et exploitation | Restaurer base et fichiers sur une machine vide. Vérifier les délais mesurés, la bascule, les alertes et le retour à une version applicative compatible. |

Surveiller le retard des sauvegardes et de réplication, l’espace disque, l’ancienneté des tâches, les événements non rapprochés et les échecs d’archivage. Journaliser acteur, cabinet, action, objet, révision, date et identifiant de corrélation. Interdire au rôle courant de modifier ou supprimer l’historique et en exporter une copie protégée hors machine. Exclure les secrets, documents et données comptables brutes des logs techniques.

**Vérifications à intégrer à la CI.** Tester le refus d’un rattachement entre deux cabinets, la détection des révisions obsolètes, l’annulation complète d’une clôture en cas d’échec et la déduplication des événements. Utiliser deux connexions PostgreSQL indépendantes pour les tests de concurrence et le rôle applicatif réel pour les tests RLS.

## Références techniques

- [Better Auth · Intégration NestJS](https://better-auth.com/docs/integrations/nestjs)
- [Better Auth · PostgreSQL](https://better-auth.com/docs/adapters/postgresql)
- [Better Auth · Double authentification](https://better-auth.com/docs/plugins/2fa)
- [Better Auth · Gestion des sessions](https://better-auth.com/docs/concepts/session-management)
- [Better Auth · Connexion par lien](https://better-auth.com/docs/plugins/magic-link)
- [PostgreSQL · Politiques de sécurité par ligne](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [PostgreSQL · Réplication synchrone et serveurs de secours](https://www.postgresql.org/docs/current/warm-standby.html)
- [PostgreSQL · Archivage continu et restauration à un instant donné](https://www.postgresql.org/docs/current/continuous-archiving.html)
- [Cloudflare R2 · Localisation des objets](https://developers.cloudflare.com/r2/reference/data-location/)
- [Cloudflare R2 · URL présignées](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- [Cloudflare R2 · Verrouillage de conservation](https://developers.cloudflare.com/r2/buckets/bucket-locks/)
