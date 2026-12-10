# Deploying HerbaRAJ via GitHub + Google Cloud Run (Free Tier)

HerbaRAJ is pre-configured with a multi-stage `Dockerfile`, `.dockerignore`, and a GitHub Actions workflow so you can deploy both the React frontend and the Node.js Gemini Live WebSocket backend together on Google Cloud Run.

## Recommended Method: Direct GitHub → Cloud Run (Easiest, No Secrets JSON Needed)

1. **Push this project to GitHub**
   - Create a new repository on GitHub and push all project files.
   - `.gitignore` automatically keeps any local `.env` secrets out of GitHub while keeping `firebase-applet-config.json`, `Dockerfile`, and your Herbalife PDFs included.

2. **Deploy from GitHub in Google Cloud Console**
   - Open [Google Cloud Run](https://console.cloud.google.com/run) in your Firebase/Google Cloud project (`totemic-card-c07pf`).
   - Click **Deploy container → Service** and choose **Continuously deploy from a repository (source or function)**.
   - Click **Set up with Cloud Build**, connect your GitHub repository, select branch `main`, and choose **Build Type: Dockerfile** (`/Dockerfile`).
   - Configure **Free-Tier Settings**:
     - **Region:** `us-central1` (Tier-1 always-free eligible)
     - **Authentication:** Allow unauthenticated invocations (Firebase Auth handles Coach login inside the app)
     - **Minimum instances:** `0` (scales to zero when idle)
     - **Maximum instances:** `2`
     - **Memory:** `512 MiB` · **CPU:** `1`
     - **Request timeout:** `3600` seconds (for Gemini Live voice sessions)
     - **Session affinity:** Enabled (recommended for WebSockets)
   - Under **Variables & Secrets**, add:
     - `GEMINI_API_KEY` = your Gemini API key from Google AI Studio
   - Click **Create**. Every push to `main` on GitHub will now auto-deploy!

3. **Whitelist Your Live Cloud Run Domain in Firebase Auth (Required for Login)**
   - Copy your deployed Cloud Run URL (for example, `herbaraj-xxxxx-uc.a.run.app`).
   - Open **Firebase Console → Authentication → Settings → Authorized domains**.
   - Click **Add domain** and paste your Cloud Run hostname (without `https://`).
   - Both **Email/Password** and **Google** sign-in will now work on your live URL!

## Optional Alternative: GitHub Actions Auto-Deploy

If you prefer deploying via `.github/workflows/deploy-cloud-run.yml` instead of Cloud Build:
1. In your GitHub repo go to **Settings → Secrets and variables → Actions**.
2. Add two secrets:
   - `GEMINI_API_KEY`: your Gemini API key
   - `GCP_SA_KEY`: JSON key for a GCP Service Account with `Cloud Run Admin`, `Cloud Build Editor`, `Artifact Registry Writer`, and `Service Account User` roles.
3. Push to `main` (or trigger manually under the **Actions** tab).
