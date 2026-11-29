# Guide du dépôt

Ce fichier donne à un agent ce qu'il doit savoir avant de modifier le dépôt. Le `README.md` détaille l'installation, le déploiement et les fonctionnalités : le lire pour tout ce qui n'est que résumé ici.

## Le projet

Scrabble francophone en temps réel pour 2 ou 3 joueurs, à usage privé (comptes connus, nouveaux joueurs sur invitation). L'application est **en production** : chaque PR fusionnée sur `main` est déployée aussitôt.

Monorepo npm workspaces, Node 22 :

- `packages/shared` : types et **moteur de jeu** (`src/game` : plateau, tuiles, règles de pose, score, déroulement d'une partie), en TypeScript pur, sans dépendance serveur. Il sert à la fois au backend et à la démo dans le navigateur : toute règle du jeu se code ici, avec ses tests.
- `packages/backend` : Fastify, Socket.io, PostgreSQL, Web Push. Le schéma (`src/db/schema.sql`) est appliqué à **chaque démarrage** et à chaque déploiement, sans système de migrations : il doit rester idempotent (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE … ADD COLUMN IF NOT EXISTS`, jamais de suppression ni de renommage implicite).
- `packages/frontend` : PWA React 19 (Vite, `vite-plugin-pwa`, service worker `src/sw.ts`). Le mode démo (`#/demo`) tourne sans backend : `pages/Demo.tsx` et `demo/` ne doivent importer ni `api/auth`, `api/games`, `api/socket`, ni `push` (voir README, « Mode démo public »).

Autres points à connaître :

- Langues : README et `CLAUDE.md` en français ; code, commentaires, commits, titres et descriptions de PR en anglais.

## Liste rouge

Ce qui ne doit jamais arriver, quel que soit le changement. Une PR qui enfreint une de ces règles ne se fusionne pas ; l'audit de sécurité hebdomadaire les repasse une par une. Si une règle gêne, on en discute et on modifie cette liste, on ne la contourne pas dans le code.

**Secrets et données sous licence**

- Aucun secret dans le dépôt, ni dans son historique, ni dans les logs, ni dans le bundle du frontend. Seul `.env.example` est versionné, avec des valeurs vides ou factices ; les vrais secrets sont dans le `.env` du VPS et dans les secrets GitHub. Une variable `VITE_*` est publique : n'y mettre que ce que tout visiteur peut lire.
- `packages/backend/data/dictionary/fr.txt` est un placeholder. Ne jamais versionner de liste de mots sous licence (ODS).
- Ne jamais stocker ni journaliser un mot de passe ou un jeton d'invitation en clair : bcrypt pour les mots de passe, hash SHA-256 pour les jetons. Un hash de mot de passe ne sort jamais du backend.

**Accès**

- Pas d'inscription publique : un compte ne se crée qu'avec un lien d'invitation généré par un joueur connecté, valable 7 jours et utilisable une seule fois.
- Toute route `/api` et tout événement Socket.io exigent une session valide, sauf `/api/health`, `/api/auth/login`, `/api/auth/logout`, `/api/push/vapid-public-key` et l'ouverture d'un lien d'invitation (`/api/invitations/:token`). Ajouter une exception se décide ici, pas dans le code.
- L'identité vient uniquement du cookie de session signé (`httpOnly`, `sameSite`, `secure` en production), jamais d'un nom d'utilisateur envoyé par le client.
- Une partie n'est lisible et modifiable que par ses joueurs : état, coups, discussion, relance, suppression. Connaître l'identifiant d'une partie ne donne aucun droit.
- Un joueur ne reçoit jamais le chevalet d'un adversaire ni le contenu du sac, seulement leur taille.
- Le serveur fait autorité : tour de jeu, tuiles posées, mots et score se valident côté backend avec le moteur de `shared`. Rien de ce que calcule le client n'est cru sur parole.

**Abus**

- Tout ce qu'un client peut déclencher en boucle a une limite : tentatives de connexion, création de liens d'invitation, création de parties, notifications push, messages de discussion, taille des corps de requête et des messages.
- Un message d'erreur renvoyé au client ne contient ni trace d'exécution, ni requête SQL, ni indice sur l'existence d'un compte ou d'une partie.
- SQL toujours paramétré (`$1`, `$2`…), jamais de valeur concaténée dans une requête.

**Cloisonnement**

- La démo (`pages/Demo.tsx`, `demo/`) n'importe ni `api/auth`, `api/games`, `api/socket`, ni `push`, et n'appelle jamais le backend.
- Rien n'attaque ni ne teste la production : les essais se font en local ou dans la CI, avec des comptes et des secrets factices.
- Un workflow GitHub ne demande que les permissions dont il a besoin, n'expose aucun secret à du code venu d'une PR externe ou de Dependabot, et seul `deploy.yml` touche au VPS.
- Le schéma ne supprime ni ne renomme rien (voir « Le projet ») : une donnée de joueur ne se perd pas à un déploiement.

## Commandes

| Commande                                       | Rôle                                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm ci`                                       | Installer exactement ce que fixe `package-lock.json` (compile aussi `shared`)    |
| `npm run build`                                | Typecheck et build de `shared`, `backend` et `frontend`                          |
| `npm test`                                     | Tests unitaires (Vitest), aujourd'hui ceux du moteur de jeu                      |
| `npm run lint` / `npm run format`              | ESLint / Prettier (`format:check` vérifie sans modifier)                         |
| `npm run dev:backend` / `npm run dev:frontend` | Lancer l'application en local (Postgres via `docker compose up -d`, voir README) |

## Vérifier un changement

- Avant d'ouvrir une PR : `npm run format`, `npm run lint`, `npm run build`, `npm test`.
- Checks d'une PR : `PR title`, `Build and test` (lint, formatage, build, tests) et `Docker image` (construit l'image du backend, la démarre avec Postgres et attend `/api/health`) sont **obligatoires** pour fusionner. `Frontend preview` publie le frontend sur Cloudflare Pages et poste le lien de la démo en commentaire ; il n'est pas obligatoire et ne fait rien sans les secrets Cloudflare (PR de Dependabot).
- Les tests ne couvrent que le moteur de jeu. Des checks verts ne prouvent donc pas que l'interface ou le backend fonctionnent :
  - changement d'interface : vérifier dans un navigateur, au minimum la démo (`#/demo`), qui marche sans backend ;
  - changement du backend : le lancer (image Docker et Postgres, comme le job `Docker image`) et appeler les routes concernées ;
  - correction d'un bug du moteur : ajouter le test qui le reproduit (`packages/shared/src/game/*.test.ts`).
- Dire dans la description de la PR ce qui a été vérifié et ce qui ne l'a pas été.

## Déploiement

- `.github/workflows/deploy.yml` : à chaque push sur `main`, relance les checks, se connecte en SSH au VPS (clé limitée à une seule commande), puis vérifie que `https://scrabble.jennblngr.com/api/health` répond et que la page d'accueil se charge.
- Sur le VPS, les scripts exécutés sont installés dans `/usr/local/bin` et ne sont **pas** lancés depuis le dépôt. `deploy/vps/` n'en garde qu'une copie de référence : modifier un fichier de ce dossier ne change rien sur le serveur. Une PR qui le modifie doit rappeler dans sa description la commande `sudo install …` à lancer sur le VPS après la fusion (voir README, « Chaîne de déploiement »).
- Un agent n'a pas accès au VPS : demander à la personne de lancer les commandes nécessaires, en lecture seule tant que rien n'est décidé, et ne jamais lui faire coller de secret dans la conversation.

## Dépendances

- Dependabot (`.github/dependabot.yml`) ouvre des PR chaque lundi : une PR groupée pour les mises à jour mineures et correctives (npm, GitHub Actions), une PR par mise à jour majeure. Titres préfixés `chore(deps):`.
- Ne jamais pousser sur une branche de Dependabot : il cesserait de la gérer. Si elle est en retard sur `main` ou en conflit, la personne commente `@dependabot rebase` sur la PR. Si la mise à jour est mal faite, fermer la PR avec un commentaire et ouvrir sa propre PR depuis `main`.
- Mise à jour majeure : lire le changelog, mettre à jour ensemble les paquets qui vont de pair (`react` et `react-dom`, un paquet et ses `@types/…`), vérifier avec `npm ls <paquet>` qu'une seule version est installée, puis vérifier le fonctionnement réel comme décrit plus haut. Exemple : une PR qui ne passait que `react-dom` en 19 était verte, alors qu'elle chargeait deux React dans la page.
- `package-lock.json` ne se modifie jamais à la main. Après un conflit ou une fusion, le régénérer avec `npm install`, puis vérifier qu'un second `npm install --package-lock-only` ne le modifie plus.
- TypeScript : la racine reste en 5.x (version prise en charge par typescript-eslint), les trois paquets utilisent la 7.

## Commits et pull requests

Les PR sont fusionnées avec un **commit de fusion** qui prend le **titre de la PR** (seule méthode activée sur le dépôt). L'historique de `main` se lit donc ainsi : un commit de fusion qui nomme la PR, suivi de ses commits de développement.

```
bugfix(rack): place the tile where it is dropped     ← commit de fusion = titre de la PR
bugfix(rack): return board tiles to the slot they are dropped on
bugfix(rack): snap drops between two slots to the nearest slot
```

### Format commun

Titres de PR et messages de commit suivent le même format, en anglais :

```
type(scope): description
```

- `type` : l'un des six suivants, écrit tel quel (pas `feat`, `fix`, `ci`…).
  - `feature` : nouvelle fonctionnalité ou évolution visible d'une fonctionnalité.
  - `bugfix` : correction d'un comportement incorrect.
  - `refactoring` : réorganisation du code sans changement de comportement.
  - `test` : ajout ou modification de tests uniquement.
  - `docs` : documentation uniquement (README, `CLAUDE.md`, commentaires).
  - `chore` : tout le reste (CI, dépendances, configuration, outillage).
- `scope` : la partie de l'application concernée, en minuscules avec tirets. Regarder d'abord si un scope déjà présent dans l'historique convient (`git log --format=%s`), par exemple `game`, `board`, `rack`, `games-list`, `stats`, `auth`, `pwa`, `ci`. Sinon, en créer un nouveau : la liste n'est pas fermée. Omettre le scope seulement pour un changement vraiment transversal.
- `description` : à l'impératif, sans majuscule initiale ni point final, 72 caractères maximum pour la ligne entière.

### Titre de la PR

Il décrit le **résultat d'ensemble**, du point de vue de la personne qui utilise l'application : ce que la PR apporte ou corrige, pas comment.

Son format est vérifié automatiquement par le check `PR title` (`.github/workflows/pr-title.yml`) : une PR dont le titre ne respecte pas le format commun est bloquée jusqu'à ce qu'il soit corrigé.

### Commits de développement

Chacun décrit **son étape précise**, plus concrète que le titre de la PR. Un commit ne porte jamais le même titre que sa PR, pour ne pas créer de doublon avec le commit de fusion.

- PR à plusieurs commits : un commit par étape cohérente, chacun avec son propre titre.
- PR à un seul commit : le commit décrit le changement technique, la PR décrit l'effet visible.

  ```
  PR     : bugfix(pwa): red navigation bar instead of green
  commit : bugfix(pwa): use the status bar red as manifest theme_color
  ```

- Pas de commits fourre-tout (`wip`, `fix typo`, `address review`). Avant le premier push, intégrer les retouches au commit concerné. Après le push, ne pas réécrire l'historique : ajouter un commit au titre descriptif.

### Contenu d'une PR

- Une PR = un sujet. Un changement sans rapport va dans une autre PR.
- Description en anglais, courte : le problème ou le besoin, ce qui change, comment ça a été vérifié.
- Chaque nouvelle PR part d'une branche à jour avec `main`. Ne pas réutiliser une branche déjà fusionnée sans la repartir de `main`.

## Lint et formatage

- Avant chaque commit, lancer `npm run format` puis `npm run lint`, et corriger les erreurs signalées. La CI (job `Build and test`) refuse une PR qui a une erreur ESLint ou un fichier que Prettier modifierait.
- Ne jamais mélanger un reformatage massif avec un changement de code : le reformatage va dans un commit à part, qui ne contient rien d'autre, et son hash est ajouté à `.git-blame-ignore-revs` dans le commit suivant.
