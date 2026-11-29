# Conventions du dépôt

## Commits et pull requests

Les PR sont fusionnées avec un **commit de fusion** qui prend le **titre de la PR** (seule méthode activée sur le dépôt). L'historique de `main` se lit donc ainsi : un commit de fusion qui nomme la PR, suivi de ses commits de développement.

```
fix(rack): place the tile where it is dropped        ← commit de fusion = titre de la PR
fix(rack): return board tiles to the slot they are dropped on
fix(rack): snap drops between two slots to the nearest slot
```

### Format commun

Titres de PR et messages de commit suivent le même format, en anglais :

```
type(scope): description
```

- `type` : `feature`, `fix`, `refactoring` ou `chore` (pas `feat`, `bugfix`, `ci`…).
- `scope` : la partie de l'application concernée, en minuscules avec tirets. Réutiliser un scope existant quand il convient : `game`, `board`, `rack`, `tiles`, `games-list`, `stats`, `auth`, `notifications`, `pwa`, `demo`, `backend`, `ci`. Omettre le scope seulement pour un changement vraiment transversal.
- `description` : à l'impératif, sans majuscule initiale ni point final, 72 caractères maximum pour la ligne entière.

### Titre de la PR

Il décrit le **résultat d'ensemble**, du point de vue de la personne qui utilise l'application : ce que la PR apporte ou corrige, pas comment.

### Commits de développement

Chacun décrit **son étape précise**, plus concrète que le titre de la PR. Un commit ne porte jamais le même titre que sa PR, pour ne pas créer de doublon avec le commit de fusion.

- PR à plusieurs commits : un commit par étape cohérente, chacun avec son propre titre.
- PR à un seul commit : le commit décrit le changement technique, la PR décrit l'effet visible.

  ```
  PR     : fix(pwa): red navigation bar instead of green
  commit : fix(pwa): use the status bar red as manifest theme_color
  ```

- Pas de commits fourre-tout (`wip`, `fix typo`, `address review`). Avant le premier push, intégrer les retouches au commit concerné. Après le push, ne pas réécrire l'historique : ajouter un commit au titre descriptif.

### Contenu d'une PR

- Une PR = un sujet. Un changement sans rapport va dans une autre PR.
- Description en anglais, courte : le problème ou le besoin, ce qui change, comment ça a été vérifié.
- Chaque nouvelle PR part d'une branche à jour avec `main`. Ne pas réutiliser une branche déjà fusionnée sans la repartir de `main`.
