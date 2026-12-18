"""Private backend for the Node LAN preview. Keep HTTP guest data separate from real accounts."""
import os
import sys
import threading
from pathlib import Path

from flask import request
from werkzeug.serving import make_server
from app_package import create_app

os.environ.update(INSTANCE_PATH=str(Path(__file__).resolve().parent / 'instance' / 'lan'),
                  DATABASE_URL='', STATIC_DATABASE_URL='', SECRET_KEY='')
app = create_app()
app.config.update(SESSION_COOKIE_SECURE=False, SESSION_COOKIE_NAME='atlas_lan', SESSION_COOKIE_SAMESITE='Strict')


@app.after_request
def preview_session(response):
    if request.endpoint == 'auth.me' and response.is_json:
        response.set_data(app.json.dumps({**response.get_json(), 'guestOnly': True}))
    return response


@app.before_request
def guests_only():
    if request.endpoint == 'tutor.tutor_reply' and request.method == 'POST':
        model = request.get_json().get('model')
        if model in (None, 'gemini') and not (os.getenv('GEMINI_API_KEY') or os.getenv('OPENAI_API_KEY')):
            return {'error': 'Tutor needs a model key on the computer running this preview.'}, 503
    if request.endpoint in ('auth.session_login', 'main.twilio_webhook'):
        return {'error': 'Sign-in requires HTTPS. Use the hosted app for account access.'}, 403


if __name__ == '__main__':
    server = make_server('127.0.0.1', 0, app, threaded=True)
    print(f'ATLAS_PORT={server.server_port}')
    # Stop the API even if the parent was terminated by Task Manager.
    threading.Thread(target=lambda: (sys.stdin.read(), server.shutdown()), daemon=True).start()
    server.serve_forever()
