# Conventions du dépôt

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
