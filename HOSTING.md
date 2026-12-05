Glory of Christ Church website - hosting guide

Files
  public/index.html   The whole website (React and styles are inside it)
  public/images/      Logo and photos used by the site (keep next to index.html)
  firebase.json       Firebase Hosting settings

Option 1: Firebase Hosting (free)
  1. Install Node.js, then run:  npm install -g firebase-tools
  2. Run:  firebase login
  3. In this folder run:  firebase init hosting
     - Choose your existing project (or create one)
     - Public directory: public
     - Single-page app: No
     - Do not overwrite public/index.html
  4. Run:  firebase deploy
  Firebase prints your live address when it finishes.

Option 2: Any other host (Netlify, cPanel, GitHub Pages)
  Upload the contents of the public folder, including the images folder. index.html must be at the top level.

Notes
  - The page loads React and fonts from the internet, so visitors need a connection.
  - The contact form opens the visitor's email app. It does not use Firebase yet.
  - To change service times, phone numbers or text, edit public/index.html
    (search for TIMES, PHONE and EMAIL near the top of the script).
