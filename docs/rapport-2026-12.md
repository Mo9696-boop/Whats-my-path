# L'Après-Thèse : rapport de transformation

23 décembre 2026, mis en ligne le 24 décembre 2026. La base était vide de tout résultat et de toute adresse e-mail à ce moment-là.

## 1. Résumé

Le site donnait une liste de métiers bien classés, sans dire lesquels étaient vraiment accessibles. Il répond maintenant à quatre questions : quels métiers, pourquoi, qu'est-ce qui bloque, et quoi faire ensuite.

- L'envie et l'accès sont jugés séparément. Un doctorat ne suffit plus à rendre un poste confirmé « accessible ».
- Sur 30 profils inventés, la première piste convient dans 29 cas, contre 24 avant. Ces profils ont été écrits avec une IA : **aucun recruteur n'a validé ces résultats.**
- On peut comparer, écarter, viser un autre métier, revenir, noter ses candidatures et tout supprimer soi-même.

## 2. Avant et après

| Sujet | Avant | Maintenant |
|---|---|---|
| Résultat | 5 métiers, « Très bon choix » | 3 pistes : envie, accès, effort, raisons, limite, prochaine étape |
| Expérience | déduite du niveau d'études | demandée, et comparée aux annonces |
| Postes confirmés dans les 3 premiers, pour un débutant | 6 (sur 30 profils) | 0 |
| Attente | 5 secondes imposées | aucune |
| Plan | le même quel que soit le métier | vise le métier choisi, ou l'étape avant lui |
| Suppression | lien à garder | bouton, à chaque visite |
| Lien partagé | jeton dans l'adresse envoyée au serveur | jeton après `#`, remplaçable |
| Conservation | résultats sans limite, texte 24 mois | résultats 24 mois, texte et analyse IA 12 mois |
| `index.html` | 251 Ko | 158 Ko, plus 3 fichiers séparés |

## 3. Ce qui a été fait

- **Moteur** : `src/engine/{match,access,fit,fields,score,profile}.ts`, `content/seed/career-{match,access}.json`.
- **Questionnaire v4** : 11 questions, puis 6 facultatives après le résultat (équipe, diplômes, spécialité, temps, français, mobilité).
- **Résultat** : `public/app/{texts,store,fit}.js`. **Suivi** : `/suivi`, gardé dans le navigateur.
- **Serveur** : `/api/owner` (reprendre, préciser, changer de lien, supprimer), `/api/event` (compteurs anonymes).
- **Outils** : `/offre`, `/cv`, `/entretien`. Leurs consignes ont été corrigées après l'évaluation.
- **Pages** : Méthode et Confidentialité mises à jour, en français et en anglais.
- **Écarté** : offres en direct (Adzuna demande une carte bancaire), salaire minimum (données trop rares), compte utilisateur.

## 4. Qualité des recommandations

Chiffres, cas ratés et limites : [evaluation.md](evaluation.md). Points à retenir : il reste un métier absurde en cinquième place dans un cas, et 10 métiers trop exigeants encore présentés comme accessibles, surtout quand les annonces se contredisent.

## 5. Sécurité et vie privée

| Risque | Réponse | Reste |
|---|---|---|
| Lien partagé qui permet de supprimer | la clé personnelle n'apparaît jamais dans la lecture partagée (testé) | qui a le lien personnel peut tout faire |
| Jeton visible dans les journaux | placé après `#`, jamais envoyé avec l'adresse de la page | la lecture passe encore le jeton de lecture dans l'adresse de l'API |
| Données envoyées à l'IA | e-mails, liens et téléphones retirés ; pays et mobilité non envoyés | les noms et les secrets ne sont pas reconnus : la page le dit |
| Ordres cachés dans une annonce | texte traité comme une donnée, réponse contrôlée | un modèle peut changer de comportement |
| Quota IA épuisé | plafonds : 150 analyses et 300 outils par jour, tout le site | un abus peut couper l'IA pour tous jusqu'au lendemain |
| Coupure volontaire | `AI_ENABLED=false` ; le diagnostic marche sans IA | |
| Conservation oubliée | tâche quotidienne, qui échoue visiblement s'il reste des données trop vieilles | à vérifier après la mise en ligne |

Les limites par adresse sont larges, car un laboratoire partage souvent la même. Ce document n'est pas un avis juridique.

**En cas de panne.** Base coupée : le résultat ne s'affiche pas, les réponses restent dans la page et on peut réessayer. IA coupée : résultat complet, sans analyse rédigée ; les outils disent qu'ils sont indisponibles.

## 6. Tests

- 1 809 tests réussis, 20 ignorés (ils demandent une vraie base Supabase). Vérification des types : aucune erreur.
- IA réelle : 14 cas sur 14 au troisième passage, 12 sur 14 aux deux premiers.
- À l'écran, sur serveur local : questionnaire, trois pistes, comparaison, avis, précision, plan, reprise, lien de lecture, suppression, suivi, français et anglais, largeur mobile, export PDF (7 pages, contenu non relu cette fois). Contraste et noms des boutons contrôlés par script.
- **Pas testé** : un parcours complet au clavier (seul le début de la page Offre l'a été), un lecteur d'écran, Safari et Firefox, un vrai téléphone, l'analyse écrite par Gemini, la tâche quotidienne avec les nouvelles durées.
- **Vérifié en ligne le 24 décembre** : contenu identique aux fichiers dans les deux langues, un diagnostic complet par clics puis sa suppression, les trois outils IA (2 à 3 secondes), les compteurs. Défaut trouvé et corrigé : « un stagiaire » devenait « une petite équipe » dans l'outil CV. Second défaut corrigé : la base refusait les compteurs de fin de diagnostic.

## 7. Mise en ligne

Fait le 24 décembre 2026. À refaire dans cet ordre pour une prochaine version, sans l'étape 3 :

1. Sauvegarder la base (tables `submissions`, `email_signups`, `quizzes`, `options`, `careers`).
2. Enregistrer et envoyer le code, sans `.claude/` ni `li.html`.
3. Appliquer `supabase/migrations/0006_metrics_retention.sql`. Elle ajoute seulement, sans modifier de ligne.
4. Charger le contenu (`scripts/seed.ts`). Le questionnaire v4 accepte aussi les réponses de l'ancienne page.
5. Publier : `npx wrangler pages deploy public --project-name apres-these --branch main`.
6. Publier `workers/keepalive`, qui applique les nouvelles durées.
7. Vérifier : un diagnostic, un outil IA en français et en anglais, puis la suppression.

**Variables** : aucune nouvelle obligatoire. Facultatives : `AI_DAILY_LIMIT`, `TOOLS_DAILY_LIMIT` (0 coupe).

**Retour arrière** : remettre la version précédente dans Cloudflare Pages (Deployments), puis recharger le contenu de l'ancien commit `bdddb98`. La migration peut rester. Les données effacées par la tâche quotidienne ne reviennent pas ; le site date de décembre 2026, donc rien n'est encore concerné.

## 8. Ce qui reste incertain

**Vérifié** : le calcul, les liens, la suppression, les textes dans les deux langues, les phrases d'annonces citées.

**Supposé** : que les pistes sont bonnes pour de vraies personnes ; que l'effort annoncé est juste ; que trois pistes valent mieux que cinq ; que les gens reviennent.

**Fragile** : les annonces expirent, certaines dès fin décembre 2026. 22 fiches citent des annonces sans date.

## 9. Suite, par ordre d'importance

1. Vérifier que la tâche quotidienne passe bien.
2. Faire tester par 15 à 20 docteurs, avec leur vrai parcours. C'est la seule preuve qui manque vraiment.
3. Montrer dix résultats à deux ou trois recruteurs.
4. Écrire de nouveaux profils de contrôle, jamais vus, avant tout nouveau réglage.
5. Remplacer les annonces expirées.
6. Demander l'accès à l'API France Travail, si une structure peut la porter.

## Correction du 24 décembre : le site parlait surtout aux docteurs

Constat : 161 métiers sur 208 ont au moins une annonce ouverte à un master, mais les fiches, le plan et les questions d'entretien s'adressaient à des docteurs.

- Chaque fiche dit le diplôme et l'expérience demandés, d'après `career-access.json`. Sept métiers demandent plus d'expérience à un master qu'à un docteur (`masterYears`), neuf ont des annonces qui exigent un doctorat (`phdSome`).
- La liste des métiers a un filtre « Mon niveau » : 192 métiers avec un master, dont 44 sans expérience.
- Moteur : un étudiant en master n'est plus dit sans diplôme pour un métier ouvert dès la licence ; un métier qui exige un doctorat n'est plus dans les trois premiers d'un master.
- Plan : contacts, sites d'offres et services adaptés au master.

Limites : 80 fiches n'ont pas de paragraphe rédigé sur l'entrée par le master (le diplôme et l'expérience y sont). 5 des 30 cas d'évaluation seulement sont des masters.

## Le plan de 90 jours était presque le même pour tous

Constat, mesuré sur les 30 cas : pour deux personnes au même rythme, 87 à 92 % des actions de la semaine étaient identiques.

- Chaque semaine prend maintenant ses actions dans les fiches des trois premiers métiers : autres noms du poste, employeurs cités, missions, exercice, erreur fréquente, années et diplômes demandés (`content/seed/career-plan.json`, produit par `scripts/build-plan-data.mjs`, à relancer après toute modification d'une fiche ; un test le vérifie).
- Part identique après correction : 45 % en recherche active, 52 % en préparation, 62 % en exploration. Le reste est la méthode (relancer, faire le bilan, négocier).
- Limites : les 30 cas sont écrits par une IA ; des exercices partent d'une offre datée, qui peut être fermée (le plan le dit) ; le plan a moins d'actions, mais elles sont plus longues : environ 10 % de mots en plus en recherche active, 30 % dans les deux autres rythmes.
