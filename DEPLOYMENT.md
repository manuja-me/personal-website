# GitHub Pages Deployment Guide

This project is configured for automatic deployment to GitHub Pages using GitHub Actions.

## Setup Steps

### 1. Repository Setup

```bash
# Initialize git repository (if not already done)
git init
git add .
git commit -m "Initial commit"

# Add remote repository (replace with your GitHub repo URL)
git remote add origin https://github.com/yourusername/your-repo-name.git
git branch -M main
git push -u origin main
```

### 2. GitHub Pages Configuration

1. Go to your GitHub repository
2. Navigate to **Settings** → **Pages**
3. Under "Source", select **GitHub Actions**
4. The workflow will automatically trigger on the next push

### 3. Custom Domain Setup (Optional)

1. In your repo settings under **Pages**
2. Add your custom domain in the "Custom domain" field
3. Enable "Enforce HTTPS"
4. Update your domain's DNS settings:
   - Add a CNAME record pointing to: `yourusername.github.io`
   - Or add A records pointing to GitHub's IPs:
     - 185.199.108.153
     - 185.199.109.153
     - 185.199.110.153
     - 185.199.111.153

### 4. Update Astro Config (Optional)

If deploying without a custom domain under a GitHub user subpath, update `base` in `astro.config.mjs`:

```javascript
base: '/your-repo-name/',
```

With custom domain `manuja.dev`, the root path `base: '/'` is used by default.

### 5. Contact Form Endpoint (Optional)

To enable direct form submissions in production instead of the prefilled `mailto:` fallback:

1. Create a form endpoint with [Formspree](https://formspree.io/) (for example, `https://formspree.io/f/your-form-id`) or another HTTPS form provider that accepts `POST` `FormData` requests with `Accept: application/json`.
2. In your GitHub repository, go to **Settings** → **Secrets and variables** → **Actions** → **Variables**.
3. Add a new repository variable named `PUBLIC_CONTACT_FORM_ENDPOINT` set to your full `https://` endpoint URL.
4. Re-run the CI workflow or push to `main`. The build injects the endpoint into `#contact-form`, and `scripts/postbuild.js` automatically allowlists its origin in the `connect-src` and `form-action` CSP directives.

When `PUBLIC_CONTACT_FORM_ENDPOINT` is unset, `#contact-form` falls back to a prefilled `mailto:` link with the visitor's topic and message, and no-JS submissions stay on `#contact` via `GET`.

## Deployment

- Every push to the `main` branch triggers automatic deployment
- Check the **Actions** tab to monitor deployment status
- Your site will be available at: `https://yourusername.github.io/your-repo-name/`
- Or at your custom domain if configured

## Local Development

```bash
npm install
npm run dev
```

## Manual Build (for testing)

```bash
npm run build
npm run preview
```
