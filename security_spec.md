# Spécification de sécurité Firestore — Mayélio V1

## 1. Invariants de données
1. Toute écriture catalogue (`subjects`, `lessons`, `settings`) exige un administrateur authentifié et vérifié (`email_verified == true`).
2. Un utilisateur non administrateur ne peut jamais lire les brouillons (`isPublished == false`) ni écrire dans `admins`.
3. Les données privées (`users/{userId}/private/{docId}`) sont strictement isolées par `userId == request.auth.uid` (ou admin).
4. Les champs de date serveur (`createdAt`, `updatedAt`) doivent correspondre exactement à `request.time`.
5. Les identifiants de document et champs `*Id` doivent respecter `^[a-zA-Z0-9_\-]+$` et `size() <= 128`.
6. Les champs immuables (`ownerId`, `userId`, `createdAt`) ne peuvent jamais être modifiés lors d'une mise à jour.

## 2. Les 12 charges utiles adverses (« Dirty Dozen »)
1. **Shadow field sur `subjects`** : `{ ownerId, name, slug, shortDesc, sortOrder, updatedAt, isVerified: true }` → `PERMISSION_DENIED`.
2. **Email non vérifié sur admin** : e-mail égal à `elvysmoutou6@gmail.com` mais `email_verified: false` → `PERMISSION_DENIED`.
3. **Auto-élévation dans `admins`** : création par un utilisateur standard dans `/admins/{uid}` → `PERMISSION_DENIED`.
4. **Lecture PII croisée** : utilisateur A tente de lire `/users/userB/private/profile` → `PERMISSION_DENIED`.
5. **Requête `list` large sur `users`** : un utilisateur standard tente de lister `users/*/private` → `PERMISSION_DENIED`.
6. **Falsification `ownerId` sur `lessons`** : création avec `ownerId != request.auth.uid` → `PERMISSION_DENIED`.
7. **Timestamp forgé sur `settings`** : `updatedAt` différent de `request.time` → `PERMISSION_DENIED`.
8. **ID empoisonné (200 caractères)** : document ID contenant espaces ou `size() > 128` → `PERMISSION_DENIED`.
9. **Mutation de champ interdit sur `lessons`** : `update` modifiant `ownerId` → `PERMISSION_DENIED`.
10. **Chaîne surdimensionnée dans `summary`** : `summary` de plus de 400 caractères → `PERMISSION_DENIED`.
11. **Prix négatif dans `settings`** : `monthlyPriceFcfa: -500` → `PERMISSION_DENIED`.
12. **Lecture d'un brouillon public** : visiteur tente `get` sur `/lessons/draft1` où `isPublished == false` → `PERMISSION_DENIED`.
