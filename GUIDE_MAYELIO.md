# Guide simple — Mayélio V1 (100 % client, gratuit, sans carte bancaire)

Mayélio fonctionne désormais **sans serveur Node** et **sans facturation Google Cloud**. Vous pouvez le tester immédiatement dans l’aperçu gratuit et l’héberger gratuitement à vie sur **Cloudflare Pages** ou **GitHub Pages**.

---

## 1. Tester tout de suite dans l’aperçu gratuit

- **Côté élève** : ouvrez l’application → *Connexion* → *Nouveau compte* (nom, classe `3e`, numéro, code secret à 6 chiffres, consentements Loi n° 29-2019).
  - Chaque matière dispose déjà de **2 leçons gratuites** et de leçons **PRO PREMIUM** d’exemple (modifiables ou supprimables).
  - Touchez une leçon verrouillée : la fissure dorée s’anime (< 1 s) puis ouvre l’écran **Abonnement**.
  - Dans une leçon, utilisez **Télécharger** pour choisir le **Pack léger** (sans vidéo) ou le **Pack complet** (avec vidéo).
- **Côté propriétaire (Admin)** : allez dans **Paramètres → Administration**.
  - Connectez-vous avec **Google (Firebase Auth)** via votre compte propriétaire (`elvysmoutou6@gmail.com` ou `moutouelvys7@gmail.com`), **ou** définissez un mot de passe local (haché PBKDF2, jamais écrit dans le code) pour tester hors ligne.
  - Vous pouvez ajouter/modifier/supprimer matières, chapitres, leçons, fichiers MP4/PDF/PNG/JPG (≤ 25 Mo stockés localement) **ou** coller un lien externe `https://`, importer vos CSV de cartes et quiz, valider les paiements Mobile Money (`069806121`), réinitialiser le code d’un élève et modifier vos prix.

> **Important (mode 100 % client sans serveur payant)** :
> - Le catalogue public (matières, chapitres, leçons publiées, tarifs et numéros) se synchronise via **Cloud Firestore (forfait Spark gratuit, sans carte bancaire)** dès que vous cliquez sur **Synchroniser vers Cloud Firestore** dans *Admin → Prix & Export*.
> - Les comptes élèves créés localement, leurs progrès et les paiements soumis sans serveur central restent sur le navigateur/téléphone utilisé pour le test. Pour une synchronisation centrale des comptes élèves multi-téléphones plus tard, le fichier `mayelio-supabase-schema.sql` est prêt à être importé dans Supabase (onglet *Admin → Prix & Export → Télécharger schema.sql*).

---

## 2. Héberger gratuitement sur Cloudflare Pages (recommandé pour le Congo)

Cloudflare Pages ne demande **pas de carte bancaire** et dispose d’un réseau très rapide en Afrique centrale.

1. Envoyez le code sur un dépôt **GitHub** (bouton *GitHub* disponible dans l’interface).
2. Créez un compte gratuit sur [dash.cloudflare.com](https://dash.cloudflare.com).
3. Allez dans **Workers & Pages → Create → Pages → Connect to Git**.
4. Sélectionnez votre dépôt Mayélio et remplissez exactement :
   - **Framework preset** : `Vite`
   - **Build command** : `npm run build`
   - **Build output directory** : `dist`
5. Cliquez **Save and Deploy**. Les fichiers `public/_redirects` et `public/_headers` sont déjà inclus pour les routes PWA et la sécurité.
6. Ajoutez ensuite le domaine `*.pages.dev` obtenu dans **Firebase Console → Authentication → Settings → Authorized domains** pour que le bouton *Continuer avec Google* fonctionne en ligne.

---

## 3. Alternative : Héberger gratuitement sur GitHub Pages

1. Poussez votre code sur la branche `main` de votre dépôt GitHub.
2. Sur GitHub, ouvrez **Settings → Pages → Build and deployment → Source** et choisissez **GitHub Actions**.
3. Le workflow déjà inclus (`.github/workflows/deploy-pages.yml`) compile automatiquement l’app avec des chemins relatifs (`base: './'`) et publie le site.
4. Les fichiers `public/.nojekyll` et `public/404.html` assurent le bon chargement de l’application installable (PWA).
5. Ajoutez `<votre-nom>.github.io` dans **Firebase Console → Authentication → Settings → Authorized domains**.

---

## 4. Quotas gratuits Firebase Spark & sécurité

- **Aucun frais / aucune carte bancaire** : Cloud Firestore et Google Sign-In restent dans le forfait gratuit Spark.
- L’application effectue uniquement des lectures bornées au démarrage (aucun écouteur permanent gourmand en quota).
- Pensez à vérifier vos règles dans `firestore.rules` (déjà auditées et déployées : lecture publique du catalogue publié uniquement, écriture réservée au propriétaire vérifié).

---

## 5. Conformité Loi n° 29-2019 & évolution future

- Collecte minimale (nom, classe, téléphone, consentement et accord parental pour les mineurs).
- Codes secrets hachés côté navigateur avec sel aléatoire (`PBKDF2-SHA-256`, 100 000 itérations), blocage après 5 essais (15 min), 1 seul appareil actif par session.
- Pages légales accessibles depuis le pied de page et **Paramètres** (*Conditions*, *Confidentialité*, *Remboursement*, *Contact*).
- Les filières **Terminale A, C et D** sont déjà prévues dans le modèle de données (`isVisibleInApp: false`) et restent invisibles tant que vous ne les activez pas.
