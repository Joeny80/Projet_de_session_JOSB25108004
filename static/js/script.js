/* ============================================================
   INF5190 — Projet de session — Script JavaScript principal
   Hiver 2026 · JSC435667
   ============================================================ */

document.addEventListener('DOMContentLoaded', function () {
    chargerListeRestaurants();
    initialiserEvenements();
});


/* ── Initialisation des événements ────────────────────────── */

/**
 * Attache tous les gestionnaires d'événements au chargement de la
 * page. Évite tout attribut onclick/onchange dans le HTML.
 */
function initialiserEvenements() {
    var btnDates = document.getElementById('btn-chercher-dates');
    if (btnDates) {
        btnDates.addEventListener('click', rechercherParDates);
    }

    var selectResto = document.getElementById('restaurant');
    if (selectResto) {
        selectResto.addEventListener(
            'change', rechercherParRestaurant
        );
    }

    var btnConfirm = document.getElementById('btn-confirmer-modif');
    if (btnConfirm) {
        btnConfirm.addEventListener('click', confirmerModification);
    }

    var tableau = document.getElementById('tableau');
    if (tableau) {
        tableau.addEventListener('click', gererClicTableau);
    }

    var formPlainte = document.getElementById('form-plainte');
    if (formPlainte) {
        formPlainte.addEventListener('submit', function (e) {
            e.preventDefault();
            soumettrePlainte();
        });
    }
}


/* ── A5 : recherche par plage de dates ─────────────────────── */

/**
 * Envoie une requête Ajax vers /contrevenants?du=&au= et affiche
 * un tableau agrégé avec actions D3 (modifier / supprimer).
 */
function rechercherParDates() {
    var du = document.getElementById('champ-de').value;
    var au = document.getElementById('champ-au').value;

    if (!du || !au) {
        afficherMessage(
            'Veuillez sélectionner les deux dates.', 'warning'
        );
        return;
    }

    var url = '/contrevenants?du=' + du + '&au=' + au;
    var btnDates = document.getElementById('btn-chercher-dates');
    btnDates.disabled = true;
    btnDates.innerHTML =
        '<span class="spinner-border spinner-border-sm me-2"'
        + ' role="status"></span>Chargement…';

    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);

    xhr.onreadystatechange = function () {
        if (xhr.readyState !== XMLHttpRequest.DONE) { return; }
        btnDates.disabled = false;
        btnDates.innerHTML =
            '<i class="bi bi-funnel me-2"></i>Filtrer';
        if (xhr.status === 200) {
            var data = agreagate(xhr.responseText);
            afficherTableauContrevenants(data);
        } else {
            afficherMessage(
                'Erreur lors de la requête.', 'danger'
            );
        }
    };
    xhr.send();
}

/**
 * Agrège les contraventions par établissement.
 * @param {string} reponse - JSON brut de /contrevenants
 * @returns {Array} [{con_etablissement, nombre_infractions}]
 */
function agreagate(reponse) {
    var infractions = JSON.parse(reponse);
    var compteurs = {};
    infractions.forEach(function (item) {
        var nom = item['con_etablissement'];
        compteurs[nom] = (compteurs[nom] || 0) + 1;
    });
    return Object.keys(compteurs)
        .sort(function (a, b) {
            return compteurs[b] - compteurs[a];
        })
        .map(function (nom) {
            return {
                con_etablissement: nom,
                nombre_infractions: compteurs[nom]
            };
        });
}

/**
 * Affiche le tableau A5 avec les boutons D3 Modifier/Supprimer.
 * @param {Array} donnees
 */
function afficherTableauContrevenants(donnees) {
    var tableau = document.getElementById('tableau');
    if (donnees.length === 0) {
        tableau.innerHTML =
            '<div class="empty-state">'
            + '<i class="bi bi-search empty-icon"></i>'
            + '<p>Aucune contravention trouvée pour cette période.'
            + '</p></div>';
        return;
    }

    var html =
        '<div class="d-flex align-items-center mb-2">'
        + '<span class="badge bg-secondary me-2">'
        + donnees.length + ' établissement(s)</span>'
        + '<small class="text-muted">Triés par nombre '
        + "d'infractions décroissant</small></div>"
        + '<div class="table-responsive">'
        + '<table class="table table-striped table-bordered'
        + ' table-hover align-middle mb-0">'
        + '<thead><tr>'
        + '<th>#</th>'
        + '<th><i class="bi bi-shop me-1"></i>Établissement</th>'
        + '<th class="text-center">'
        + '<i class="bi bi-exclamation-triangle me-1"></i>'
        + 'Infractions</th>'
        + '<th class="text-center">Actions (D3)</th>'
        + '</tr></thead><tbody>';

    donnees.forEach(function (ligne, idx) {
        var nom = ligne['con_etablissement'];
        var nb = ligne['nombre_infractions'];
        var badge = nb >= 5
            ? '<span class="badge bg-danger">' + nb + '</span>'
            : nb >= 3
                ? '<span class="badge bg-warning text-dark">'
                  + nb + '</span>'
                : '<span class="badge bg-success">' + nb
                  + '</span>';
        html +=
            '<tr>'
            + '<td class="text-muted" style="width:3rem">'
            + (idx + 1) + '</td>'
            + '<td><strong>' + escHTML(nom) + '</strong></td>'
            + '<td class="text-center">' + badge + '</td>'
            + '<td class="text-center" style="width:160px">'
            + '<button class="btn btn-action-edit me-1"'
            + ' data-action="modifier" data-nom="'
            + escAttr(nom) + '">'
            + '<i class="bi bi-pencil me-1"></i>Modifier</button>'
            + '<button class="btn btn-action-del"'
            + ' data-action="supprimer" data-nom="'
            + escAttr(nom) + '">'
            + '<i class="bi bi-trash me-1"></i>Supprimer</button>'
            + '</td></tr>';
    });
    html += '</tbody></table></div>';
    tableau.innerHTML = html;
}

/**
 * Échappe les caractères HTML dangereux.
 * @param {string} s
 * @returns {string}
 */
function escHTML(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Échappe pour un attribut HTML.
 * @param {string} s
 * @returns {string}
 */
function escAttr(s) {
    return String(s).replace(/"/g, '&quot;');
}

/**
 * Gère les clics dans le tableau via délégation d'événements.
 * @param {Event} e
 */
function gererClicTableau(e) {
    var cible = e.target.closest('[data-action]');
    if (!cible) { return; }
    var nom = cible.dataset.nom;
    if (cible.dataset.action === 'modifier') {
        ouvrirModaleModification(nom);
    } else if (cible.dataset.action === 'supprimer') {
        demanderSuppression(nom);
    }
}


/* ── D3 : modifier un contrevenant ─────────────────────────── */

/**
 * Ouvre la modale de modification avec le nom pré-rempli.
 * @param {string} nom
 */
function ouvrirModaleModification(nom) {
    document.getElementById(
        'modif-nom-original'
    ).value = nom;
    document.getElementById('modif-nom').value = nom;
    document.getElementById(
        'modif-proprietaire'
    ).value = '';
    document.getElementById(
        'message-d3'
    ).innerHTML = '';
    var modal = new bootstrap.Modal(
        document.getElementById('modal-modifier')
    );
    modal.show();
}

/**
 * Envoie PUT /api/contrevenant/<nom> avec Basic Auth.
 */
function confirmerModification() {
    var nomOriginal = document.getElementById(
        'modif-nom-original'
    ).value;
    var nouveauNom = document.getElementById(
        'modif-nom'
    ).value;
    var nouveauProp = document.getElementById(
        'modif-proprietaire'
    ).value;
    var user = document.getElementById('auth-user').value;
    var pass = document.getElementById('auth-pass').value;

    if (!nouveauNom || !nouveauProp) {
        alert('Tous les champs sont obligatoires.');
        return;
    }

    var credentials = btoa(user + ':' + pass);
    var xhr = new XMLHttpRequest();
    xhr.open(
        'PUT',
        '/api/contrevenant/' + encodeURIComponent(nomOriginal),
        true
    );
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader(
        'Authorization', 'Basic ' + credentials
    );

    xhr.onreadystatechange = function () {
        if (xhr.readyState !== XMLHttpRequest.DONE) { return; }
        bootstrap.Modal.getInstance(
            document.getElementById('modal-modifier')
        ).hide();
        if (xhr.status === 200) {
            afficherMessage(
                '<i class="bi bi-check-circle me-1"></i>'
                + 'Contrevenant modifié avec succès.',
                'success'
            );
            rechercherParDates();
        } else if (xhr.status === 401) {
            afficherMessage(
                '<i class="bi bi-shield-x me-1"></i>'
                + 'Authentification échouée. '
                + 'Vérifiez vos identifiants.',
                'danger'
            );
        } else {
            var err = JSON.parse(xhr.responseText);
            afficherMessage(
                'Erreur : ' + (err.erreur || 'inconnue'),
                'danger'
            );
        }
    };
    xhr.send(JSON.stringify({
        nouveau_nom: nouveauNom,
        nouveau_proprietaire: nouveauProp
    }));
}


/* ── D3 : supprimer un contrevenant ────────────────────────── */

/**
 * Demande confirmation puis les identifiants, et envoie
 * DELETE /api/contrevenant/<nom> avec Basic Auth.
 * @param {string} nom
 */
function demanderSuppression(nom) {
    if (!confirm(
        'Supprimer toutes les contraventions de « '
        + nom + ' » ?\nCette action est irréversible.'
    )) { return; }

    var user = prompt('Identifiant admin (D4) :');
    var pass = prompt('Mot de passe (D4) :');
    if (user === null || pass === null) { return; }

    var credentials = btoa(user + ':' + pass);
    var xhr = new XMLHttpRequest();
    xhr.open(
        'DELETE',
        '/api/contrevenant/' + encodeURIComponent(nom),
        true
    );
    xhr.setRequestHeader(
        'Authorization', 'Basic ' + credentials
    );

    xhr.onreadystatechange = function () {
        if (xhr.readyState !== XMLHttpRequest.DONE) { return; }
        if (xhr.status === 200) {
            afficherMessage(
                '<i class="bi bi-trash me-1"></i>« '
                + escHTML(nom) + ' » supprimé.',
                'success'
            );
            rechercherParDates();
        } else if (xhr.status === 401) {
            afficherMessage(
                '<i class="bi bi-shield-x me-1"></i>'
                + 'Authentification échouée (D4).',
                'danger'
            );
        } else {
            afficherMessage('Erreur inattendue.', 'danger');
        }
    };
    xhr.send();
}

/**
 * Affiche un message Bootstrap dans la div #message-d3.
 * @param {string} texte
 * @param {string} type - success | danger | warning | info
 */
function afficherMessage(texte, type) {
    var div = document.getElementById('message-d3');
    if (!div) { return; }
    div.innerHTML =
        '<div class="alert alert-' + type
        + ' alert-dismissible fade show d-flex'
        + ' align-items-center gap-2">'
        + texte
        + '<button type="button" class="btn-close ms-auto"'
        + ' data-bs-dismiss="alert"></button></div>';
}


/* ── A6 : liste déroulante restaurants ──────────────────────── */

/**
 * Charge la liste de tous les établissements depuis /api/restaurants
 * et peuple le menu déroulant A6.
 */
function chargerListeRestaurants() {
    var select = document.getElementById('restaurant');
    if (!select) { return; }

    var xhr = new XMLHttpRequest();
    xhr.open('GET', '/api/restaurants', true);
    xhr.onreadystatechange = function () {
        if (xhr.readyState !== XMLHttpRequest.DONE) { return; }
        if (xhr.status === 200) {
            peuplerSelectRestaurants(
                JSON.parse(xhr.responseText), select
            );
        }
    };
    xhr.send();
}

/**
 * Peuple le select avec les établissements reçus.
 * @param {Array} donnees - [{con_etablissement}]
 * @param {HTMLSelectElement} select
 */
function peuplerSelectRestaurants(donnees, select) {
    donnees.forEach(function (opt) {
        var el = document.createElement('option');
        el.value = opt['con_etablissement'];
        el.textContent = opt['con_etablissement'];
        select.appendChild(el);
    });
}

/**
 * Envoie une requête Ajax vers /api/contraventions?restaurant=
 * et affiche les infractions du restaurant sélectionné.
 */
function rechercherParRestaurant() {
    var select = document.getElementById('restaurant');
    var valeur = select.value;
    var conteneur = document.getElementById('resultat');

    if (!valeur) {
        conteneur.innerHTML = '';
        return;
    }

    conteneur.innerHTML =
        '<div class="text-center py-3 text-muted">'
        + '<span class="spinner-border spinner-border-sm me-2"'
        + ' role="status"></span>Chargement…</div>';

    var xhr = new XMLHttpRequest();
    xhr.open(
        'GET',
        '/api/contraventions?restaurant='
        + encodeURIComponent(valeur),
        true
    );
    xhr.onreadystatechange = function () {
        if (xhr.readyState !== XMLHttpRequest.DONE) { return; }
        if (xhr.status === 200) {
            afficherResultatsRestaurant(xhr.responseText);
        } else {
            conteneur.innerHTML =
                '<p class="text-danger">'
                + '<i class="bi bi-exclamation-triangle me-1"></i>'
                + 'Erreur requête A6.</p>';
        }
    };
    xhr.send();
}

/**
 * Affiche le tableau détaillé des infractions d'un restaurant (A6).
 * @param {string} reponse - JSON brut de /api/contraventions
 */
function afficherResultatsRestaurant(reponse) {
    var donnees = JSON.parse(reponse);
    var conteneur = document.getElementById('resultat');

    if (donnees.length === 0) {
        conteneur.innerHTML =
            '<div class="empty-state">'
            + '<i class="bi bi-search empty-icon"></i>'
            + '<p>Aucune infraction trouvée.</p></div>';
        return;
    }

    var colonnes = [
        ['con_date_jugement', 'Date jugement'],
        ['con_etablissement', 'Établissement'],
        ['con_proprietaire', 'Propriétaire'],
        ['con_adresse', 'Adresse'],
        ['con_montant', 'Montant ($)'],
        ['con_statut', 'Statut'],
        ['con_description', 'Description'],
        ['con_categorie', 'Catégorie'],
    ];

    var html =
        '<div class="d-flex align-items-center mb-2">'
        + '<span class="badge bg-secondary me-2">'
        + donnees.length + ' infraction(s)</span></div>'
        + '<div class="table-responsive">'
        + '<table class="table table-striped table-bordered'
        + ' table-hover align-middle mb-0" style="font-size:.82rem">'
        + '<thead><tr>';
    colonnes.forEach(function (c) {
        html += '<th>' + c[1] + '</th>';
    });
    html += '</tr></thead><tbody>';

    donnees.forEach(function (ligne) {
        html += '<tr>';
        colonnes.forEach(function (c) {
            var val = ligne[c[0]];
            html += '<td>'
                + escHTML(val !== null && val !== undefined
                    ? val : '—')
                + '</td>';
        });
        html += '</tr>';
    });

    html += '</tbody></table></div>';
    conteneur.innerHTML = html;
}


/* ── D1 : soumission Ajax du formulaire de plainte ───────────── */

/**
 * Soumet le formulaire D1 via Ajax POST JSON vers /api/inspection.
 */
function soumettrePlainte() {
    var btn = document.getElementById('btn-soumettre');
    var msgDiv = document.getElementById('message-plainte');

    var donnees = {
        nom_etablissement: document.getElementById(
            'in_nom_etablissement'
        ).value.trim(),
        adresse: document.getElementById(
            'in_adresse'
        ).value.trim(),
        ville: document.getElementById(
            'in_ville'
        ).value.trim(),
        date_visite: document.getElementById(
            'in_date_visite'
        ).value,
        nom_prenom: document.getElementById(
            'in_nom_prenom'
        ).value.trim(),
        description: document.getElementById(
            'in_description'
        ).value.trim(),
    };

    btn.disabled = true;
    btn.innerHTML =
        '<span class="spinner-border spinner-border-sm me-2"'
        + ' role="status"></span>Envoi…';

    var xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/inspection', true);
    xhr.setRequestHeader('Content-Type', 'application/json');

    xhr.onreadystatechange = function () {
        if (xhr.readyState !== XMLHttpRequest.DONE) { return; }
        btn.disabled = false;
        btn.innerHTML =
            '<i class="bi bi-send me-2"></i>Soumettre la plainte';

        if (xhr.status === 201) {
            msgDiv.innerHTML =
                '<div class="alert alert-success">'
                + '<i class="bi bi-check-circle me-1"></i>'
                + 'Plainte soumise avec succès ! '
                + "Vous allez être redirigé…</div>";
            setTimeout(function () {
                window.location.href = '/';
            }, 1800);
        } else {
            var err = {};
            try { err = JSON.parse(xhr.responseText); }
            catch (ex) { }
            msgDiv.innerHTML =
                '<div class="alert alert-danger">'
                + '<i class="bi bi-exclamation-triangle me-1"></i>'
                + 'Erreur : '
                + (err.erreur || 'Requête invalide.')
                + '</div>';
        }
    };
    xhr.send(JSON.stringify(donnees));
}
