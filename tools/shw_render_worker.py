#!/usr/bin/env python
"""Worker de rendu SHW 3DLAB pour DetailDesk.

Le site (Railway) ne peut pas calculer les photos « boutique » : le moteur de 3DLAB a besoin de ses polices
(Windows : Impact, Georgia, Segoe...) et de son lancer de rayons. Ce worker tourne donc sur le PC de l'atelier :

    1. il interroge le site (connexion SORTANTE, aucun port a ouvrir) : « y a-t-il un rendu a faire ? » ;
    2. il genere le maillage avec le vrai moteur (atelier/produits/cartes_nfc.py), puis la photo avec
       atelier/produits/rendu_cartes.py (memes appels que la route /api/cartes_nfc/photos de 3DLAB) ;
    3. il renvoie les 3 photos (trois-quarts, en main, de dessus) au site.

Modes :
    python tools/shw_render_worker.py                      # boucle de rendu (cle dans RENDER_WORKER_KEY)
    python tools/shw_render_worker.py --bibliotheque DIR   # pre-rend une photo par modele x objet x couleurs

A lancer avec le Python qui a les dependances de 3DLAB (embreex, trimesh, shapely...), p. ex. le .venv de
DAVINBOT-V2. Variables : DETAILDESK_URL (defaut https://detaildesk-production.up.railway.app), RENDER_WORKER_KEY, SHW3DLAB_PATH
(defaut ../ATELIER-3D). Le worker ne parle a aucune imprimante et n'ecrit rien dans le depot 3DLAB.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import sys
import time
import traceback
import urllib.error
import urllib.request
from pathlib import Path

ICI = Path(__file__).resolve().parent
VUES_SITE = ("trois_quarts", "face", "dessus")


def moteur(chemin: str):
    sys.path.insert(0, chemin)
    from atelier.produits import cartes_nfc as cn, cartes_nfc_modeles as mo, rendu_cartes as rc
    return cn, mo, rc


def params_moteur(cn, mo, d: dict) -> dict:
    """Reglages du site (nfc-catalog.ts : toEngineSettings) -> reglages complets du moteur.

    Le DESIGN vient du modele du moteur (mo.appliquer), l'IDENTITE du client ; les choix du client qui s'ecartent du
    modele (police, pictogramme, forme / format, QR) sont appliques par-dessus.
    """
    objet = d["objet"]
    identite = {k: d[k] for k in ("nom", "ligne2", "ligne3", "lien", "nfc_forme", "nfc_taille", "nfc_epaisseur",
                                  "nfc_mode") if k in d}
    identite["objet"] = objet
    q = mo.appliquer(identite, d["modele"], cn.defauts(objet))
    if d.get("police_style") != d.get("police_defaut") and d.get("police"):
        q["police"] = d["police"]
    if d.get("picto") != d.get("picto_defaut"):
        q["logo"] = d.get("logo", "aucun")
        q["logo_picto"] = d.get("logo_picto", "")
    q["qr"] = 1 if d.get("qr") else 0
    if objet == "carte":
        fmt = d.get("format")
        if fmt and fmt != "eu" and fmt in cn.FORMATS:
            _, w, h, r = cn.FORMATS[fmt]
            q.update(format=fmt, largeur=w, hauteur=h, coins=r)
    else:
        forme = d.get("forme")
        if forme and forme != d.get("forme_defaut") and forme in cn.FORMES:
            _, w, h, anneau, typ = cn.FORMES[forme]
            q.update(forme=forme, largeur=w, hauteur=h, anneau=anneau, anneau_type=typ)
    q["apercu"] = False
    return q


def couleurs_de(d: dict) -> tuple[str, str]:
    c = d.get("couleurs_filament") or {}
    return (c.get("fond", {}).get("hex", "#1d1d1f"), c.get("accent", {}).get("hex", "#ff6410"))


def photos(rc, ms, cols, vues=VUES_SITE, taille=(1000, 750), qualite=84) -> dict[str, bytes]:
    inf = ms[0].metadata["infos"]
    coupe = inf["reglages"]["epaisseur"] if inf["reglages"].get("couleurs") == "hauteur" else None
    out = {}
    for vue in vues:
        im = rc.photo(ms, couleurs=tuple(cols), vue=vue, taille=taille, coupe_z=coupe)
        b = io.BytesIO()
        im.save(b, "JPEG", quality=qualite, optimize=True)
        out[vue] = b.getvalue()
    return out


# ------------------------------------------------------------------ site
def appel(base: str, cle: str, chemin: str, corps: dict) -> dict:
    req = urllib.request.Request(
        base.rstrip("/") + chemin, data=json.dumps(corps).encode(), method="POST",
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {cle}"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read() or b"{}")


def boucle(args) -> None:
    cn, mo, rc = moteur(args.moteur)
    cle = os.environ.get("RENDER_WORKER_KEY", "")
    if not cle:
        sys.exit("RENDER_WORKER_KEY manquante (meme valeur que sur Railway).")
    print(f"[worker] moteur {args.moteur} -> {args.site} (Ctrl+C pour arreter)", flush=True)
    attente = 2.0
    while True:
        try:
            job = appel(args.site, cle, "/api/nfc/worker/next", {}).get("job")
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            print(f"[worker] site injoignable ({e}) - nouvel essai", flush=True)
            time.sleep(min(60, attente * 2)); attente = min(60, attente * 2)
            continue
        if not job:
            attente = 3.0
            time.sleep(attente)
            continue
        attente = 2.0
        h, d = job["hash"], job["params"]
        t0 = time.time()
        try:
            q = params_moteur(cn, mo, d)
            ms = cn.generer(q)
            imgs = photos(rc, ms, couleurs_de(d))
            appel(args.site, cle, "/api/nfc/worker/done",
                  {"hash": h, "images": {k: base64.b64encode(v).decode() for k, v in imgs.items()}})
            print(f"[worker] {h[:10]} {d.get('objet')}/{d.get('modele')} OK en {time.time() - t0:.1f}s", flush=True)
        except Exception as e:  # un rendu en echec ne doit pas arreter le worker
            traceback.print_exc()
            try:
                appel(args.site, cle, "/api/nfc/worker/fail", {"hash": h, "error": str(e)[:300]})
            except Exception:
                pass


# ------------------------------------------------------------------ bibliotheque
def bibliotheque(args) -> None:
    """Une photo moteur par modele x objet x (couleurs normales / inversees) x (trois-quarts, en main)."""
    sys.path.insert(0, str(ICI))
    cn, mo, rc = moteur(args.moteur)
    out = Path(args.bibliotheque)
    out.mkdir(parents=True, exist_ok=True)
    cles = [k for k in mo.MODELES]
    noms_cles = json.loads((ICI.parent / "src" / "lib" / "nfc-noms-cles.json").read_text(encoding="utf-8"))
    n = 0
    for objet in ((args.objet,) if args.objet else ("carte", "porte_cle")):
        for cle in cles:
            m = mo.MODELES[cle]
            ex = dict(m["exemple"])
            if objet == "porte_cle" and cle in noms_cles:
                ex["nom"] = noms_cles[cle]                 # meme nom court que le configurateur (nomExemple)
            cible = [out / f"{objet}-{cle}{inv}-{vue}.jpg" for inv in ("", "-inv") for vue in ("trois_quarts", "face")]
            if not args.force and all(f.exists() for f in cible):
                continue
            q = mo.appliquer({"objet": objet, **ex, "lien": "https://detaildesk.pro"}, cle, cn.defauts(objet))
            q["apercu"] = False
            t0 = time.time()
            try:
                ms = cn.generer(q)
                for inv in ("", "-inv"):
                    cols = [c[1] for c in m["couleurs"]]
                    if inv:
                        cols.reverse()
                    for vue, data in photos(rc, ms, cols, vues=("trois_quarts", "face"), taille=(960, 720), qualite=80).items():
                        (out / f"{objet}-{cle}{inv}-{vue}.jpg").write_bytes(data)
                        n += 1
                print(f"[biblio] {objet}/{cle} ok ({time.time() - t0:.1f}s)", flush=True)
            except Exception as e:
                print(f"[biblio] {objet}/{cle} ECHEC : {e}", flush=True)
    print(f"[biblio] {n} photos ecrites dans {out}", flush=True)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--site", default=os.environ.get("DETAILDESK_URL", "https://detaildesk-production.up.railway.app"))
    ap.add_argument("--moteur", default=os.environ.get("SHW3DLAB_PATH", str((ICI.parent.parent / "ATELIER-3D").resolve())))
    ap.add_argument("--bibliotheque", metavar="DIR")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--objet", choices=("carte", "porte_cle"), help="(bibliotheque) un seul objet")
    args = ap.parse_args()
    if args.bibliotheque:
        bibliotheque(args)
    else:
        boucle(args)


if __name__ == "__main__":
    main()
