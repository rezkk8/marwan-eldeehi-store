# Cloudflare deployment

This project is ready to run as a Cloudflare Worker with Workers Static Assets, D1, and R2.

## First deployment

```powershell
npx wrangler login
npx wrangler d1 create marwan-eldeehi-store
npx wrangler r2 bucket create marwan-eldeehi-product-images
```

Copy the `database_id` printed by the D1 command into `wrangler.toml`, replacing `REPLACE_AFTER_WRANGLER_D1_CREATE`.

Then apply the schema, seed the catalog, set a private session secret, and deploy:

```powershell
npx wrangler d1 migrations apply marwan-eldeehi-store --remote
npx wrangler d1 execute marwan-eldeehi-store --remote --file=cloudflare/seed.sql
npx wrangler secret put ADMIN_SESSION_SECRET
npx wrangler secret put ADMIN_PASSWORD
npx wrangler deploy
```

The optional `ADMIN_USERNAME` and required `ADMIN_PASSWORD` secrets are read only the first time the credentials row is created. If `ADMIN_USERNAME` is not set, the initial username is `admin`.

Change the credentials from the private administration panel immediately after the first login. New product images are uploaded to the R2 bucket; the original catalog images remain part of the static site assets.
