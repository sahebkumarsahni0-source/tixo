#!/usr/bin/env bash
set -o errexit

pip install -r requirements.txt
python manage.py collectstatic --no-input
python manage.py makemigrations accounts videos moderation messaging livestream wallet admin_panel stories --no-input
python manage.py migrate --no-input
python manage.py seed_initial_data
