# KindVoice — Voice Assistant for Elderly People

A simple, large-print Flask web app with voice commands, persistent reminders, and configurable trusted-contact calling and messaging actions.

## Run locally

1. Install Python 3.10 or newer.
2. Install dependencies: `pip install -r requirements.txt`
3. Start the server: `python app.py`
4. Open `http://127.0.0.1:5000` in a browser.

Microphone access and speech recognition require browser support and permission. For microphone access outside localhost, serve the app over HTTPS. Browser speech-recognition implementations may process audio using browser-provider services.

Reminders are saved in a local SQLite database in Flask's `instance` folder. Spoken alerts run only while the page is open. The trusted contact is saved in browser storage. Call and SOS buttons open the device's phone or messaging app for the user to confirm; they do not automatically contact anyone or dispatch emergency services.
