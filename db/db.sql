-- Script de création des tables — INF5190 Projet de session Hiver 2026

CREATE TABLE IF NOT EXISTS Contravention (
    con_id_poursuite    TEXT,
    con_business_id     TEXT,
    con_date            TEXT,
    con_description     TEXT,
    con_adresse         TEXT,
    con_date_jugement   TEXT,
    con_etablissement   TEXT,
    con_montant         TEXT,
    con_proprietaire    TEXT,
    con_ville           TEXT,
    con_statut          TEXT,
    con_date_statut     TEXT,
    con_categorie       TEXT,
    est_supprime        INTEGER NOT NULL DEFAULT 0,
    est_modifie         INTEGER NOT NULL DEFAULT 0,
    etablissement_modif TEXT,
    proprietaire_modif  TEXT
);

CREATE TABLE IF NOT EXISTS Inspection (
    in_id                INTEGER PRIMARY KEY AUTOINCREMENT,
    in_nom_etablissement TEXT NOT NULL,
    in_adresse           TEXT NOT NULL,
    in_ville             TEXT NOT NULL,
    in_date_visite       TEXT NOT NULL,
    in_nom_prenom        TEXT NOT NULL,
    in_description       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS Utilisateur (
    ut_id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    ut_nom_complet          TEXT    NOT NULL,
    ut_adresse_courriel     TEXT    NOT NULL UNIQUE,
    ut_liste_etablissements TEXT    NOT NULL DEFAULT '[]',
    ut_mots_de_passe        TEXT    NOT NULL,
    ut_mots_de_passe_salt   TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS ImportLog (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    date_import TEXT    NOT NULL
);
