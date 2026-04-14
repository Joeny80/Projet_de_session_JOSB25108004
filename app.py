"""
Application Flask principale — INF5190 Projet de session Hiver 2026.

  A2 — Recherche de contraventions (établissement, propriétaire, rue)
  A3 — Synchronisation quotidienne à minuit (BackgroundScheduler)
  A4 — GET /contrevenants?du=&au= (JSON, RAML /doc)
  A5 — Recherche par plage de dates (Ajax)
  A6 — Recherche par restaurant (Ajax)
  B1 — Courriel automatique des nouvelles contraventions (YAML)
  C1 — GET /api/etablissements (JSON)
  C2 — GET /api/etablissements.xml (XML UTF-8)
  C3 — GET /api/etablissements.csv (CSV UTF-8)
  D1 — POST /api/inspection + page /plainte (json-schema)
  D2 — DELETE /api/inspection
  D3 — PUT/DELETE /api/contrevenant/<nom> (Ajax, persistant)
  D4 — Basic Auth sur les routes D3
"""
import csv
import io
import os
import re
from functools import wraps

import yaml
from apscheduler.schedulers.background import BackgroundScheduler
from dicttoxml import dicttoxml
from flask import (
    Flask, jsonify, redirect, render_template,
    request, session, url_for
)
from flask import abort as flask_abort
from jsonschema import ValidationError, validate

import a1
import b1
from database import Database

app = Flask(__name__)
app.config["SECRET_KEY"] = "inf5190-projet-session-2026"


# ---------- Chargement de la configuration D4 / B1 ----------

def charger_config_auth():
    """
    Charge les identifiants Basic Auth depuis config.yaml.
    Retourne un tuple (username, password).
    """
    try:
        with open("config.yaml", "r", encoding="utf-8") as f:
            cfg = yaml.safe_load(f)
        auth = cfg.get("auth", {})
        return auth.get("username", "admin"), auth.get("password", "")
    except Exception:
        return "admin", "secret1234"


AUTH_USER, AUTH_PASS = charger_config_auth()


# ---------- D4 : décorateur Basic Auth ----------

def retourner_401():
    """
    Retourne une réponse 401 avec l'en-tête WWW-Authenticate.
    """
    reponse = jsonify({"erreur": "Authentification requise."})
    reponse.status_code = 401
    reponse.headers["WWW-Authenticate"] = (
        'Basic realm="INF5190 Admin"'
    )
    return reponse


def exiger_basic_auth(f):
    """
    Décorateur D4 : protège une route avec HTTP Basic Authentication.
    Retourne 401 si les identifiants sont absents ou incorrects.
    """
    @wraps(f)
    def verifier_auth(*args, **kwargs):
        """Vérifie les identifiants avant d'exécuter la route."""
        auth = request.authorization
        if not auth:
            return retourner_401()
        if auth.username != AUTH_USER or auth.password != AUTH_PASS:
            return retourner_401()
        return f(*args, **kwargs)
    return verifier_auth


# ---------- Schéma JSON pour D1 ----------

SCHEMA_INSPECTION = {
    "type": "object",
    "properties": {
        "nom_etablissement": {"type": "string", "minLength": 1},
        "adresse":           {"type": "string", "minLength": 1},
        "ville":             {"type": "string", "minLength": 1},
        "date_visite": {
            "type": "string",
            "pattern": r"^\d{4}-\d{2}-\d{2}$",
        },
        "nom_prenom":  {"type": "string", "minLength": 1},
        "description": {"type": "string", "minLength": 1},
    },
    "required": [
        "nom_etablissement", "adresse", "ville",
        "date_visite", "nom_prenom", "description"
    ],
    "additionalProperties": False,
}

SCHEMA_MODIFICATION = {
    "type": "object",
    "properties": {
        "nouveau_nom": {"type": "string", "minLength": 1},
        "nouveau_proprietaire": {"type": "string", "minLength": 1},
    },
    "required": ["nouveau_nom", "nouveau_proprietaire"],
    "additionalProperties": False,
}


# ---------- A3 + B1 : scheduler ----------

def synchroniser_et_notifier():
    """
    Tâche schedulée A3+B1 : importe les données et envoie
    un courriel si de nouveaux établissements sont détectés.
    """
    nouveaux = a1.fetch()
    b1.envoyer_courriel(nouveaux)


def demarrer_scheduler():
    """
    Lance le BackgroundScheduler : synchronise les données
    et notifie par courriel chaque jour à minuit.
    """
    scheduler = BackgroundScheduler()
    scheduler.add_job(
        synchroniser_et_notifier, 'cron', hour=0, minute=0
    )
    scheduler.start()


# ---------- Helpers ----------

def valider_date(date_str):
    """
    Vérifie le format ISO 8601 YYYY-MM-DD.
    Retourne True si valide, False sinon.
    """
    return bool(re.match(r'^\d{4}-\d{2}-\d{2}$', date_str))


def obtenir_db():
    """Retourne une nouvelle instance connectée de Database."""
    return Database()


# ---------- A2 : page d'accueil + recherche (PRG) ----------

@app.route("/", methods=["GET"])
def afficher_accueil():
    """Affiche la page d'accueil avec les formulaires A2, A5, A6."""
    resultats = session.pop("resultats_recherche", None)
    return render_template("a2.html", resultats=resultats), 200


@app.route("/recherche", methods=["POST"])
def traiter_recherche():
    """
    POST A2 : valide le terme, stocke les résultats en session
    et redirige vers GET / (patron POST-REDIRECT-GET).
    """
    terme = request.form.get("search", "").strip()
    if not terme:
        flask_abort(400)
    db = obtenir_db()
    contraventions = db.rechercher(terme)
    db.fermer_connexion()
    session["resultats_recherche"] = contraventions
    return redirect(url_for("afficher_accueil"))


@app.route("/resultats", methods=["GET"])
def afficher_resultats():
    """
    GET A2 — Affiche les résultats de recherche stockés en session.
    """
    contraventions = session.pop("resultats_recherche", [])
    return render_template(
        "resultats.html", contraventions=contraventions
    ), 200


# ---------- A4 : service REST par dates ----------

def valider_params_dates(du, au):
    """
    Valide les paramètres de dates pour A4.
    Retourne None si OK, ou (dict_erreur, code) si invalide.
    """
    if not du or not au:
        return {"erreur": "Paramètres 'du' et 'au' requis."}, 400
    if not valider_date(du) or not valider_date(au):
        return {"erreur": "Format invalide. Utilisez YYYY-MM-DD."}, 400
    if du > au:
        return {
            "erreur": "'du' doit être antérieure ou égale à 'au'."
        }, 400
    return None


@app.route("/contrevenants", methods=["GET"])
def lister_contrevenants_par_dates():
    """
    A4 — Retourne les contraventions entre deux dates en JSON.
    Paramètres query : du et au (YYYY-MM-DD).
    """
    du = request.args.get("du", "").strip()
    au = request.args.get("au", "").strip()
    err = valider_params_dates(du, au)
    if err:
        return jsonify(err[0]), err[1]
    db = obtenir_db()
    contraventions = db.filtrer_par_dates(du, au)
    db.fermer_connexion()
    return jsonify([c.as_dict() for c in contraventions]), 200


# ---------- A6 : liste et détail des restaurants ----------

@app.route("/api/restaurants", methods=["GET"])
def lister_restaurants():
    """
    Retourne la liste distincte de tous les établissements (JSON).
    Utilisé par le select déroulant A6 via Ajax.
    """
    db = obtenir_db()
    etablissements = db.lister_etablissements_distincts()
    db.fermer_connexion()
    return jsonify(etablissements), 200


@app.route("/api/contraventions", methods=["GET"])
def lister_contraventions_par_restaurant():
    """
    A6 — Retourne toutes les infractions d'un restaurant.
    Paramètre query : restaurant (nom ou partie du nom).
    """
    nom = request.args.get("restaurant", "").strip()
    if not nom:
        return jsonify(
            {"erreur": "Paramètre 'restaurant' requis."}
        ), 400
    db = obtenir_db()
    contraventions = db.filtrer_par_nom(nom)
    db.fermer_connexion()
    return jsonify([c.as_dict() for c in contraventions]), 200


# ---------- C1 / C2 / C3 ----------

@app.route("/api/etablissements", methods=["GET"])
def lister_etablissements_json():
    """C1 — Liste triée par infractions décroissantes, JSON."""
    db = obtenir_db()
    liste = db.lister_par_infractions()
    db.fermer_connexion()
    return jsonify(liste), 200


@app.route("/api/etablissements.xml", methods=["GET"])
def lister_etablissements_xml():
    """C2 — Mêmes données que C1, format XML UTF-8."""
    db = obtenir_db()
    liste = db.lister_par_infractions()
    db.fermer_connexion()
    xml_bytes = dicttoxml(
        liste, custom_root='etablissements', attr_type=False
    )
    return app.response_class(
        xml_bytes, status=200,
        mimetype='application/xml; charset=utf-8'
    )


@app.route("/api/etablissements.csv", methods=["GET"])
def lister_etablissements_csv():
    """C3 — Mêmes données que C1, format CSV UTF-8."""
    db = obtenir_db()
    liste = db.lister_par_infractions()
    db.fermer_connexion()
    output = io.StringIO()
    writer = csv.DictWriter(
        output,
        fieldnames=["con_etablissement", "nombre_infraction"]
    )
    writer.writeheader()
    writer.writerows(liste)
    return app.response_class(
        output.getvalue(), status=200,
        mimetype='text/csv; charset=utf-8'
    )


# ---------- D1 / D2 : inspections ----------

@app.route("/plainte", methods=["GET"])
def afficher_plainte():
    """Affiche le formulaire de plainte D1."""
    return render_template("d1.html"), 200


def extraire_donnees_inspection():
    """
    Extrait les données depuis JSON ou formulaire HTML.
    Retourne un dict ou None si JSON malformé.
    """
    if request.is_json:
        return request.get_json(silent=True)
    return {
        "nom_etablissement": request.form.get(
            "in_nom_etablissement", ""
        ),
        "adresse":     request.form.get("in_adresse", ""),
        "ville":       request.form.get("in_ville", ""),
        "date_visite": request.form.get("in_date_visite", ""),
        "nom_prenom":  request.form.get("in_nom_prenom", ""),
        "description": request.form.get("in_description", ""),
    }


def persister_inspection(data):
    """
    Crée et sauvegarde un objet Inspection depuis un dict validé.
    Retourne l'Inspection créée.
    """
    from inspection import Inspection
    inspection = Inspection(
        data["nom_etablissement"], data["adresse"],
        data["ville"], data["date_visite"],
        data["nom_prenom"], data["description"]
    )
    db = obtenir_db()
    db.sauvegarder_inspection(inspection)
    db.fermer_connexion()
    return inspection


@app.route("/api/inspection", methods=["POST"])
def creer_inspection():
    """
    D1 — Crée une demande d'inspection.
    Accepte JSON ou formulaire. Valide avec json-schema.
    Retourne 201 + objet créé (JSON) ou redirige (formulaire).
    """
    data = extraire_donnees_inspection()
    if data is None:
        return jsonify({"erreur": "Corps JSON invalide."}), 400
    try:
        validate(instance=data, schema=SCHEMA_INSPECTION)
    except ValidationError as e:
        return jsonify({"erreur": e.message}), 400
    inspection = persister_inspection(data)
    if request.is_json:
        return jsonify(inspection.as_dict()), 201
    return redirect(url_for("afficher_accueil"))


@app.route("/api/inspection", methods=["DELETE"])
def supprimer_inspection():
    """
    D2 — Supprime une inspection par nom et date.
    Paramètres query : nom et date (YYYY-MM-DD).
    """
    nom = request.args.get("nom", "").strip()
    date = request.args.get("date", "").strip()
    if not nom or not date:
        return jsonify(
            {"erreur": "Paramètres 'nom' et 'date' requis."}
        ), 400
    if not valider_date(date):
        return jsonify(
            {"erreur": "Format de date invalide. YYYY-MM-DD."}
        ), 400
    db = obtenir_db()
    db.effacer_inspection(nom, date)
    db.fermer_connexion()
    return jsonify({"message": "Inspection supprimée."}), 200


# ---------- D3 : modifier / supprimer contrevenants ----------

@app.route("/api/contrevenant/<string:nom>", methods=["PUT"])
@exiger_basic_auth
def modifier_contrevenant(nom):
    """
    D3 — Modifie nom et propriétaire d'un contrevenant (Basic Auth).
    Modifications persistantes même lors des synchros quotidiennes.
    """
    data = request.get_json(silent=True)
    if data is None:
        return jsonify({"erreur": "Corps JSON invalide."}), 400
    try:
        validate(instance=data, schema=SCHEMA_MODIFICATION)
    except ValidationError as e:
        return jsonify({"erreur": e.message}), 400
    db = obtenir_db()
    db.modifier_contrevenant(
        nom,
        data["nouveau_nom"],
        data["nouveau_proprietaire"]
    )
    db.fermer_connexion()
    return jsonify({
        "nom_original": nom,
        "nouveau_nom": data["nouveau_nom"],
        "nouveau_proprietaire": data["nouveau_proprietaire"],
        "message": "Contrevenant modifié."
    }), 200


@app.route("/api/contrevenant/<string:nom>", methods=["DELETE"])
@exiger_basic_auth
def supprimer_contrevenant(nom):
    """
    D3 — Suppression logique de toutes les contraventions d'un
    contrevenant (Basic Auth). Persistante lors des synchros.
    """
    db = obtenir_db()
    db.supprimer_contrevenant(nom)
    db.fermer_connexion()
    return jsonify({"message": "Contrevenant supprimé."}), 200


# ---------- Documentation RAML ----------

@app.route("/doc", methods=["GET"])
def afficher_documentation():
    """Affiche la documentation HTML générée depuis le RAML."""
    return render_template("doc.html"), 200


# ---------- Gestionnaires d'erreurs ----------

@app.errorhandler(400)
def gerer_400(err):
    """Gestionnaire 400 — Requête invalide."""
    return jsonify({"erreur": "Requête invalide.", "code": 400}), 400


@app.errorhandler(401)
def gerer_401(err):
    """Gestionnaire 401 — Non autorisé."""
    return jsonify(
        {"erreur": "Authentification requise.", "code": 401}
    ), 401


@app.errorhandler(404)
def gerer_404(err):
    """Gestionnaire 404 — Ressource introuvable."""
    return jsonify({"erreur": "Introuvable.", "code": 404}), 404


@app.errorhandler(405)
def gerer_405(err):
    """Gestionnaire 405 — Méthode non autorisée."""
    return jsonify(
        {"erreur": "Méthode non autorisée.", "code": 405}
    ), 405


@app.errorhandler(500)
def gerer_500(err):
    """Gestionnaire 500 — Erreur interne du serveur."""
    return jsonify(
        {"erreur": "Erreur interne.", "code": 500}
    ), 500


if __name__ == "__main__":
    demarrer_scheduler()
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_ENV") != "production"
    app.run(host="0.0.0.0", port=port, debug=debug)
