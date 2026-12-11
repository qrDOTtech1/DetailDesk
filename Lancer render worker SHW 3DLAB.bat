@echo off
rem Worker de rendu photo : calcule avec le moteur SHW 3DLAB les photos des cartes / porte-cles commandes sur le site.
rem Prerequis : RENDER_WORKER_KEY (meme valeur que sur Railway) definie dans l'environnement Windows.
rem Ne parle a aucune imprimante, n'ecrit rien dans le depot 3DLAB.
cd /d "%~dp0"
if "%RENDER_WORKER_KEY%"=="" (
  echo RENDER_WORKER_KEY manquante : setx RENDER_WORKER_KEY "la-meme-cle-que-sur-Railway" puis relance.
  pause
  exit /b 1
)
set PYTHONIOENCODING=utf-8
if exist "..\ATELIER-3D\.venv\Scripts\python.exe" (
  "..\ATELIER-3D\.venv\Scripts\python.exe" tools\shw_render_worker.py
) else (
  "..\DAVINBOT-V2\.venv\Scripts\python.exe" tools\shw_render_worker.py
)
pause
