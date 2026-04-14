# Correction — INF5190 Projet de session — Hiver 2026

**Étudiant :** Berny Joseph
**Code permanent :** JSC435667
**Professeur :** Jacques Berger
**Total XP implémentés :** 145 XP (minimum requis : 100 XP)

---

## Fonctionnalités développées

### A1 — Importation CSV (10 XP)

**Script :** `a1.py`

**Comment tester :**

```bash
python a1.py
```

Télécharge le CSV de Montréal et insère les nouvelles contraventions
dans `db/database.db` (INSERT OR IGNORE, l'en-tête est ignoré).

---

### A2 — Application Flask + recherche (10 XP)

**Routes :** `GET /` et `POST /recherche`

**Comment tester :**

1. `python app.py`
2. Ouvrir <http://127.0.0.1:5000>
3. Saisir un établissement, propriétaire ou rue → cliquer CHERCHER

---

### A3 — Synchronisation automatique à minuit (5 XP)

**Comment tester :**

Le scheduler APScheduler démarre automatiquement avec `python app.py`
et appelle `a1.fetch()` + `b1.envoyer_courriel()` chaque jour à minuit.

---

### A4 — Service REST par dates (10 XP)

**Route :** `GET /contrevenants?du=YYYY-MM-DD&au=YYYY-MM-DD`
**Documentation :** `GET /doc`

**Comment tester :**

```
GET http://127.0.0.1:5000/contrevenants?du=2022-05-08&au=2024-05-15
```

---

### A5 — Recherche Ajax par dates (10 XP)

**Comment tester :**

Page d'accueil → section "Contraventions par période" → saisir deux dates
→ CHERCHER. Le tableau s'affiche sans rechargement.

---

### A6 — Recherche Ajax par restaurant (10 XP)

**Routes :** `GET /api/restaurants` et `GET /api/contraventions?restaurant=NOM`

**Comment tester :**

Page d'accueil → section "A6" → sélectionner un restaurant dans la liste.

---

### B1 — Courriel automatique des nouvelles contraventions (5 XP)

**Fichiers :** `b1.py`, `config.yaml`

**Comment tester :**

1. Éditer `config.yaml` → champ `email.destinataire`
2. Lancer un serveur SMTP de test (ex: `python -m smtpd -n -c
   DebuggingServer localhost:1025`)
3. Appeler `a1.fetch()` manuellement — un courriel est envoyé si de
   nouveaux établissements sont détectés.

Configuration (`config.yaml`) :

```yaml
email:
  destinataire: admin@example.com
  smtp_host: localhost
  smtp_port: 1025
```

---

### C1 — Établissements JSON (10 XP)

**Route :** `GET /api/etablissements`

```
GET http://127.0.0.1:5000/api/etablissements
```

---

### C2 — Établissements XML (5 XP)

**Route :** `GET /api/etablissements.xml`

```
GET http://127.0.0.1:5000/api/etablissements.xml
```

---

### C3 — Établissements CSV (5 XP)

**Route :** `GET /api/etablissements.csv`

```
GET http://127.0.0.1:5000/api/etablissements.csv
```

---

### D1 — Demande d'inspection (15 XP)

**Route REST :** `POST /api/inspection`
**Page web :** `GET /plainte`

**Comment tester (API) :**

```bash
curl -X POST http://127.0.0.1:5000/api/inspection \
  -H "Content-Type: application/json" \
  -d '{
    "nom_etablissement": "Restaurant ABC",
    "adresse": "123 rue Principale",
    "ville": "Montréal",
    "date_visite": "2024-06-15",
    "nom_prenom": "Jean Dupont",
    "description": "Présence de moisissures."
  }'
```

Retourne 201. Retourne 400 si le JSON ne respecte pas le schéma.

**Comment tester (formulaire) :** <http://127.0.0.1:5000/plainte>

---

### D2 — Suppression d'inspection (5 XP)

**Route REST :** `DELETE /api/inspection?nom=NOM&date=YYYY-MM-DD`

```bash
curl -X DELETE \
  "http://127.0.0.1:5000/api/inspection?nom=Restaurant%20ABC&date=2024-06-15"
```

---

### D3 — Modifier / supprimer contrevenants (15 XP)

**Routes REST :**
- `PUT /api/contrevenant/<nom>` — modifie nom et propriétaire
- `DELETE /api/contrevenant/<nom>` — suppression logique

**Interface :** Section A5 sur la page d'accueil — boutons Modifier
et Supprimer sur chaque ligne du tableau.

Les modifications et suppressions **survivent aux synchronisations**
quotidiennes (colonnes `est_modifie`, `est_supprime`, `etablissement_modif`).

**Comment tester (API) :**

```bash
# Modifier (D4 requis)
curl -X PUT http://127.0.0.1:5000/api/contrevenant/NOM_ORIGINAL \
  -u admin:secret1234 \
  -H "Content-Type: application/json" \
  -d '{"nouveau_nom":"Nouveau Nom","nouveau_proprietaire":"Prop"}'

# Supprimer (D4 requis)
curl -X DELETE http://127.0.0.1:5000/api/contrevenant/NOM_ORIGINAL \
  -u admin:secret1234
```

**Comment tester (interface) :**

1. Faire une recherche A5 → des boutons Modifier/Supprimer apparaissent
2. Cliquer Modifier → modale → saisir identifiants (admin / secret1234)
3. Cliquer Supprimer → confirmation → saisir identifiants

---

### D4 — Basic Auth pour D3 (15 XP)

**Identifiants :** définis dans `config.yaml`

```
Username : admin
Password : secret1234
```

**Comment tester :**

```bash
# Avec bons identifiants → 200
curl -X DELETE http://127.0.0.1:5000/api/contrevenant/TEST \
  -u admin:secret1234

# Sans identifiants → 401 + WWW-Authenticate
curl -X DELETE http://127.0.0.1:5000/api/contrevenant/TEST
```

---

---

### F1 — Déploiement infonuagique (15 XP)

**Plateforme :** Render.com (https://render.com) — Free tier

**URL de l'application déployée :**
```
https://inf5190-contraventions.onrender.com
```

**Comment déployer (instructions complètes) :**

1. Créer un compte sur https://render.com
2. Créer un nouveau dépôt Git privé (GitHub ou GitLab)
3. Pousser le code source (sans le dossier `venv/` ni `db/database.db`)
4. Sur Render, cliquer "New Web Service" → connecter le dépôt Git
5. Configurer le service :
   - **Build Command :** `pip install -r requirements.txt`
   - **Start Command :** `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --timeout 120`
   - **Plan :** Free
6. Ajouter les variables d'environnement optionnelles :
   - `FLASK_ENV` = `production`
   - `DB_PATH` = `db/database.db` (chemin relatif dans le conteneur)
7. Render détecte automatiquement `render.yaml` si présent
8. Cliquer "Deploy" — le déploiement prend ~2 minutes

**Fichiers ajoutés pour le déploiement F1 :**

| Fichier | Rôle |
|---|---|
| `Procfile` | Commande de démarrage Gunicorn |
| `render.yaml` | Configuration automatique Render |
| `runtime.txt` | Version Python (3.11.0) |
| `.gitignore` | Exclut venv/ et la DB peuplée |

**Notes techniques :**
- Le serveur de développement Flask est remplacé par **Gunicorn** (WSGI production)
- Le port est lu depuis la variable d'environnement `$PORT` (fournie par Render)
- `debug=True` est désactivé automatiquement en production (`FLASK_ENV=production`)
- Le chemin de la base de données est configurable via `DB_PATH`
- La base de données SQLite est **persistante sur le disque Render** (le plan Free inclut un disque éphémère — pour une vraie persistance, utiliser le disque payant ou migrer vers PostgreSQL)

---


## Installation et lancement

```bash
python -m venv venv
venv\Scripts\activate        # Windows
source venv/bin/activate     # Mac/Linux

pip install -r requirements.txt
python app.py
```

Ouvrir : <http://127.0.0.1:5000>

---

## Résumé des points XP

| Fonctionnalité | XP |
|---|---|
| A1 | 10 |
| A2 | 10 |
| A3 | 5  |
| A4 | 10 |
| A5 | 10 |
| A6 | 10 |
| B1 | 5  |
| C1 | 10 |
| C2 | 5  |
| C3 | 5  |
| D1 | 15 |
| D2 | 5  |
| D3 | 15 |
| D4 | 15 |
| F1 | 15 |
| **Total** | **145 XP** |
