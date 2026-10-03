.PHONY: help install dev check test deploy-dry-run deploy deploy-all admin-init admin-password admin-email db-local db-remote
export XDG_CONFIG_HOME := $(CURDIR)/.local-config
export WRANGLER_SEND_METRICS := false

help:
	@printf '%s\n' 'install          Pasang dependensi' 'db-local         Terapkan migrasi D1 lokal' 'db-remote        Terapkan migrasi D1 produksi' 'dev              Jalankan Vite dan Worker lokal' 'admin-init       Buat admin awal, kata sandi interaktif' 'admin-password   Ganti kata sandi admin secara interaktif' 'admin-email      Ganti email admin secara interaktif' 'check            Pemeriksaan tipe dan build' 'test             Jalankan unit dan API tests' 'deploy-dry-run   Periksa paket Worker' 'deploy           Deploy Worker ke Cloudflare' 'deploy-all       Deploy Worker lalu Pages ke production'

install:
	@test -f package.json || { echo 'package.json belum ada; buat scaffold aplikasi sesuai docs/ARSITEKTUR.md'; exit 1; }
	bun install

db-local:
	./node_modules/.bin/wrangler d1 migrations apply anggaran-dashboard --local

db-remote:
	@test "$(CLOUDFLARE_ENV)" = production || { echo 'Tentukan CLOUDFLARE_ENV=production'; exit 1; }
	./node_modules/.bin/wrangler d1 migrations apply anggaran-dashboard --remote

admin-init:
	bun run scripts/admin.ts init

admin-password:
	bun run scripts/admin.ts password

admin-email:
	APP_URL="$${APP_URL:-https://my-proposal-dob.pages.dev}" bun run scripts/admin.ts email

dev:
	@test -f package.json -a -f wrangler.jsonc || { echo 'Scaffold aplikasi belum ada; baca README.md'; exit 1; }
	bun run dev

check:
	@test -f package.json || { echo 'Scaffold aplikasi belum ada; baca README.md'; exit 1; }
	bun run check

test:
	bun run test

deploy-dry-run:
	@test -f package.json -a -f wrangler.jsonc || { echo 'Scaffold aplikasi belum ada; baca README.md'; exit 1; }
	bun run build
	./node_modules/.bin/wrangler deploy --dry-run

deploy:
	@test -f package.json -a -f wrangler.jsonc || { echo 'Scaffold aplikasi belum ada; baca README.md'; exit 1; }
	@test "$(CLOUDFLARE_ENV)" = production || { echo 'Hanya CLOUDFLARE_ENV=production tersedia; staging belum dikonfigurasi'; exit 1; }
	bun run build
	./node_modules/.bin/wrangler deploy

deploy-all: deploy
	./node_modules/.bin/wrangler pages deploy ../dist --cwd pages --branch main
